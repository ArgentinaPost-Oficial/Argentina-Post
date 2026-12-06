import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { unzipSync } from "fflate";
import { rows, tx } from "./db";
import { check, fail } from "./errors";
import * as storage from "./storage";
export const MiB = 1024 * 1024;
export async function readLimited(input: Request | Response, max: number) {
  check(
    Number(input.headers.get("content-length") || 0) <= max,
    413,
    "El archivo supera el tamaño permitido.",
  );
  const reader = input.body?.getReader();
  check(reader, 400, "La solicitud está vacía.");
  let length = 0;
  const chunks: Uint8Array[] = [];
  try {
    while (true) {
      const r = await reader.read();
      if (r.done) break;
      length += r.value.length;
      if (length > max) {
        await reader.cancel();
        fail(413, "El archivo supera el tamaño permitido.");
      }
      chunks.push(r.value);
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks, length);
}
export async function readFilePart(req: Request, max: number) {
  const bytes = await readLimited(req, max + 128 * 1024);
  const form = await new Response(new Uint8Array(bytes), {
    headers: { "content-type": req.headers.get("content-type") || "" },
  }).formData();
  const f = form.get("file");
  check(
    f instanceof File && f.size && f.size <= max,
    422,
    "Elegí un archivo dentro del límite indicado.",
  );
  return {
    name: f.name,
    bytes: Buffer.from(await f.arrayBuffer()),
    type: f.type,
  };
}
export async function saveImage(owner: string, bytes: Buffer) {
  check(bytes.length <= 12 * MiB, 413, "El límite por imagen es de 12 MB.");
  let output: Buffer;
  try {
    const img = sharp(bytes, { limitInputPixels: 40_000_000 });
    const meta = await img.metadata();
    check(
      ["jpeg", "png", "webp", "gif", "avif", "heif", "tiff"].includes(
        meta.format || "",
      ),
      422,
      "Formato de imagen incompatible.",
    );
    output = await img
      .rotate()
      .resize({
        width: 2200,
        height: 2200,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 86 })
      .toBuffer();
  } catch {
    fail(422, "Usá una imagen JPG, PNG, GIF, AVIF o WebP válida.");
  }
  const id = randomUUID(),
    key = "images/" + id + ".webp";
  await storage.put(key, output, "image/webp");
  try {
    await rows(
      "INSERT INTO assets(id,owner,kind,status,storage_key,mime,size) VALUES ($1,$2,'image','ready',$3,'image/webp',$4)",
      [id, owner, key, output.length],
    );
  } catch (e) {
    await storage.drop(key);
    throw e;
  }
  return { id, src: "/api/medios/" + id, kind: "image", status: "ready" };
}
export async function queueVideo(owner: string, bytes: Buffer) {
  const id = randomUUID(),
    raw = "incoming/" + id;
  await storage.put(raw, bytes, "application/octet-stream");
  try {
    const res = await tx(async (c) => {
      await c.query(
        "INSERT INTO assets(id,owner,kind,status,storage_key,mime) VALUES ($1,$2,'video','queued',$3,'video/mp4')",
        [id, owner, "videos/" + id + ".mp4"],
      );
      return (
        await c.query(
          "INSERT INTO jobs(owner,kind,target) VALUES ($1,'video',$2) RETURNING id",
          [owner, id],
        )
      ).rows[0];
    });
    return {
      id,
      job: res.id,
      src: "/api/medios/" + id,
      kind: "video",
      status: "queued",
    };
  } catch (e) {
    await storage.drop(raw);
    throw e;
  }
}
export async function queueDoc(owner: string, bytes: Buffer) {
  let doc = false,
    count = 0,
    size = 0;
  try {
    unzipSync(bytes, {
      filter: (file) => {
        count++;
        size += file.originalSize;
        if (count > 4000 || size > 55 * MiB) throw Error();
        if (file.name === "word/document.xml") doc = true;
        return false;
      },
    });
  } catch {
    fail(422, "El DOCX está dañado o es demasiado grande al descomprimirlo.");
  }
  check(doc, 422, "El archivo debe ser un documento de Word (.docx).");
  const key = "imports/" + randomUUID();
  await storage.put(key, bytes, "application/octet-stream");
  try {
    const item = (
      await rows(
        "INSERT INTO jobs(owner,kind,target) VALUES ($1,'docx',$2) RETURNING id",
        [owner, key],
      )
    )[0];
    return { job: item.id };
  } catch (e) {
    await storage.drop(key);
    throw e;
  }
}
export async function mediaResponse(req: Request, id: string, owner?: string) {
  const a = (
    await rows(
      "SELECT x.* FROM assets x WHERE x.id=$1 AND x.status='ready' AND (x.owner=$2 OR EXISTS(SELECT 1 FROM accounts p WHERE p.photo=x.id) OR EXISTS(SELECT 1 FROM revision_media rm JOIN articles p ON p.live=rm.revision WHERE rm.asset=x.id AND NOT p.hidden))",
      [id, owner || null],
    )
  )[0];
  check(a, 404, "Archivo no disponible.");
  const size = Number(a.size);
  let range: undefined | { start: number; end: number };
  const hdr = req.headers.get("range");
  if (hdr) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(hdr);
    if (!match || (!match[1] && !match[2]))
      return new Response(null, {
        status: 416,
        headers: { "Content-Range": "bytes */" + size },
      });
    const start = match[1]
      ? Number(match[1])
      : Math.max(0, size - Number(match[2]));
    const end =
      match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
    if (start > end || start >= size)
      return new Response(null, {
        status: 416,
        headers: { "Content-Range": "bytes */" + size },
      });
    range = { start, end };
  }
  const h = new Headers({
    "Content-Type": a.mime,
    "Content-Length": String(range ? range.end - range.start + 1 : size),
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  });
  if (range)
    h.set(
      "Content-Range",
      "bytes " + range.start + "-" + range.end + "/" + size,
    );
  return new Response(await storage.stream(a.storage_key, range), {
    status: range ? 206 : 200,
    headers: h,
  });
}
