import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import mammoth from "mammoth";
import sanitize from "sanitize-html";
import { rows, tx } from "./db";
import * as storage from "./storage";
import { saveImage } from "./uploads";
const run = promisify(execFile);
async function convertDoc(owner: string, key: string) {
  const buffer = await storage.get(key);
  let images = 0;
  const v = await mammoth.convertToHtml({ buffer }, {
    externalFileAccess: false,
    convertImage: mammoth.images.imgElement(async (image) => {
      if (++images > 60) throw Error("El documento supera las 60 imágenes.");
      const saved = await saveImage(owner, await image.readAsBuffer());
      return { src: saved.src };
    }),
  } as Parameters<typeof mammoth.convertToHtml>[1]);
  const html = sanitize(v.value, {
    allowedTags: [
      "p",
      "h1",
      "h2",
      "h3",
      "h4",
      "ol",
      "ul",
      "li",
      "blockquote",
      "strong",
      "b",
      "em",
      "i",
      "u",
      "s",
      "a",
      "img",
      "table",
      "tbody",
      "tr",
      "td",
      "th",
      "br",
      "sup",
      "sub",
    ],
    allowedAttributes: {
      a: ["href"],
      img: ["src", "alt"],
      td: ["colspan", "rowspan"],
      th: ["colspan", "rowspan"],
    },
    allowedSchemes: ["http", "https", "mailto"],
    allowProtocolRelative: false,
    exclusiveFilter: (f) =>
      f.tag === "img" &&
      !/^\/api\/medios\/[a-f0-9-]{36}$/.test(f.attribs.src || ""),
  });
  if (!html.trim()) throw Error("El documento está vacío.");
  return { html, warnings: v.messages.length };
}
async function convertVideo(id: string) {
  const dir = await mkdtemp(join(tmpdir(), "argpost-"));
  try {
    const input = join(dir, "entrada"),
      out = join(dir, "salida.mp4");
    await writeFile(input, await storage.get("incoming/" + id));
    const base = [
      "-v",
      "error",
      "-protocol_whitelist",
      "file,pipe",
      "-format_whitelist",
      "mov,matroska,webm,avi,mpegts,mpeg",
    ];
    const probe = await run(
      "ffprobe",
      [
        ...base,
        "-show_entries",
        "format=duration:stream=codec_type,width,height",
        "-of",
        "json",
        input,
      ],
      { timeout: 15000 },
    );
    const info = JSON.parse(probe.stdout);
    const video = info.streams?.find(
      (s: { codec_type: string }) => s.codec_type === "video",
    );
    if (
      !video ||
      video.width * video.height > 33554432 ||
      !Number(info.format.duration) ||
      Number(info.format.duration) > 300
    )
      throw Error("Usá un video de hasta cinco minutos.");
    await run(
      "ffmpeg",
      [
        ...base,
        "-nostdin",
        "-i",
        input,
        "-map",
        "0:v:0",
        "-map",
        "0:a:0?",
        "-vf",
        "scale=w='min(1280,iw)':h='min(1280,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2",
        "-threads",
        "2",
        "-c:v",
        "libx264",
        "-pix_fmt",
        "yuv420p",
        "-preset",
        "veryfast",
        "-crf",
        "25",
        "-c:a",
        "aac",
        "-movflags",
        "+faststart",
        "-map_metadata",
        "-1",
        out,
      ],
      { timeout: 280000, maxBuffer: 512000 },
    );
    const bytes = await readFile(out);
    await storage.put("videos/" + id + ".mp4", bytes, "video/mp4");
    return { size: bytes.length, src: "/api/medios/" + id, kind: "video" };
  } finally {
    await rm(dir, { force: true, recursive: true });
  }
}
export async function processOne() {
  const j = (
    await rows(
      "UPDATE jobs SET state='running',attempts=attempts+1,available=now()+interval '7 minutes' WHERE id=(SELECT id FROM jobs WHERE state IN ('queued','running') AND available<=now() ORDER BY created FOR UPDATE SKIP LOCKED LIMIT 1) RETURNING *",
    )
  )[0];
  if (!j) return false;
  try {
    const result =
      j.kind === "video"
        ? await convertVideo(j.target)
        : await convertDoc(j.owner, j.target);
    await tx(async (c) => {
      if (j.kind === "video")
        await c.query("UPDATE assets SET status='ready',size=$2 WHERE id=$1", [
          j.target,
          (result as { size: number }).size,
        ]);
      await c.query("UPDATE jobs SET state='done',result=$2 WHERE id=$1", [
        j.id,
        result,
      ]);
    });
    await storage
      .drop(j.kind === "video" ? "incoming/" + j.target : j.target)
      .catch(() => {});
  } catch {
    const terminal = j.attempts >= 2;
    await tx(async (c) => {
      await c.query(
        "UPDATE jobs SET state=$2,error=$3,available=now()+interval '2 seconds' WHERE id=$1",
        [
          j.id,
          terminal ? "failed" : "queued",
          j.kind === "video"
            ? "No pudimos preparar el video. Probá un MP4 o WebM válido de hasta cinco minutos."
            : "No pudimos convertir el DOCX. Revisá el archivo y sus imágenes.",
        ],
      );
      if (terminal && j.kind === "video")
        await c.query("UPDATE assets SET status='failed' WHERE id=$1", [
          j.target,
        ]);
    });
    if (terminal)
      await storage
        .drop(j.kind === "video" ? "incoming/" + j.target : j.target)
        .catch(() => {});
  }
  return true;
}
