import { voter } from "@/lib/votes";
import { NextRequest, NextResponse } from "next/server";
import { publicGoogleDoc } from "@/lib/google-public";
import { authApi } from "@/lib/auth-api";
import { rows, tx } from "@/lib/db";
import { HttpError, check, fail } from "@/lib/errors";
import { checkMutation, me, member, limit } from "@/lib/session";
import {
  like,
  follow,
  newDraft,
  ownDraft,
  saveDraft,
} from "@/lib/publications";
import { recommended } from "@/lib/feed";
import { uuidPattern } from "@/lib/catalog";
import {
  mediaResponse,
  readLimited,
  readFilePart,
  saveImage,
  queueVideo,
  queueDoc,
  MiB,
} from "@/lib/uploads";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ path: string[] }> };
async function body(req: Request) {
  try {
    return JSON.parse((await readLimited(req, 2 * MiB)).toString("utf8"));
  } catch (e) {
    if (e instanceof HttpError) throw e;
    fail(400, "No pudimos leer la solicitud.");
  }
}
async function dispatch(req: NextRequest, { params }: Context) {
  const { path } = await params;
  const [group, id, action] = path;
  const method = req.method;
  if (method !== "GET") checkMutation(req);
  if (group === "salud" && method === "GET") {
    await rows("SELECT 1");
    return { ok: true };
  }
  if (group === "sesion" && method === "GET") return { user: await me() };
  if (group === "auth" && method === "POST")
    return authApi(path.slice(1).join("/"), req, await body(req));
  if (group === "recomendada" && method === "GET")
    return {
      card: await recommended(
        (req.nextUrl.searchParams.get("omitir") || "").split(","),
        req.nextUrl.searchParams.get("conservar") || "",
      ),
    };
  if (group === "medios" && method === "GET" && uuidPattern.test(id))
    return mediaResponse(req, id, (await me())?.id);
  if (group === "likes" && ["PUT", "DELETE"].includes(method))
    return like(await voter(req), id, method === "PUT");
  const user = await member();
  if (group === "articulos") {
    if (!id && method === "POST") {
      await limit("borradores/" + user.id, 100, 3600);
      return newDraft(user.id);
    }
    if (id && method === "GET") return ownDraft(user.id, id);
    if (id && method === "PUT" && !action) {
      const b = await body(req);
      return saveDraft(user.id, id, b.seq, b.draft, false);
    }
    if (id && method === "POST" && action === "publicar") {
      await limit("publicar/" + user.id, 60, 3600);
      const b = await body(req);
      return saveDraft(user.id, id, b.seq, b.draft, true);
    }
    if (id && method === "DELETE" && !action) {
      check(uuidPattern.test(id), 404, "Nota inexistente.");
      check(
        (
          await rows(
            "DELETE FROM articles WHERE id=$1 AND owner=$2 RETURNING id",
            [id, user.id],
          )
        ).length,
        404,
        "Nota inexistente.",
      );
      return { ok: true };
    }
  }
  if (group === "seguir" && ["PUT", "DELETE"].includes(method))
    return follow(user.id, id, method === "PUT");
  if (group === "novedades" && method === "POST") {
    const b = await body(req);
    const through = new Date(b.through);
    check(Number.isFinite(through.valueOf()), 422, "Fecha inválida.");
    await rows(
      "UPDATE accounts SET seen_at=GREATEST(seen_at,LEAST(now(),$2::timestamptz)) WHERE id=$1",
      [user.id, through],
    );
    return { ok: true };
  }
  if (group === "medios" && method === "POST") {
    await limit("archivos/" + user.id, 100, 3600);
    const f = await readFilePart(req, 70 * MiB);
    return f.type.startsWith("video/") || /\.(mp4|mov|webm)$/i.test(f.name)
      ? queueVideo(user.id, f.bytes)
      : saveImage(user.id, f.bytes);
  }
  if (group === "importar" && method === "POST") {
    await limit("importaciones/" + user.id, 25, 3600);
    if (id === "word") {
      const file = await readFilePart(req, 15 * MiB);
      return queueDoc(user.id, file.bytes);
    }
    if (id === "enlace") {
      const b = await body(req);
      return queueDoc(user.id, await publicGoogleDoc(b.link));
    }
    if (id === "google") {
      const b = await body(req);
      check(
        typeof b.token === "string" && /^[\w-]{6,180}$/.test(b.fileId),
        422,
        "Elegí el documento desde Google Drive.",
      );
      const url = new URL(
        "https://www.googleapis.com/drive/v3/files/" + b.fileId + "/export",
      );
      url.searchParams.set(
        "mimeType",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      );
      const exported = await fetch(url, {
        headers: { Authorization: "Bearer " + b.token },
        cache: "no-store",
        signal: AbortSignal.timeout(30000),
      });
      check(
        exported.ok,
        422,
        "Google no pudo exportar este documento. También podés descargarlo como .docx y subirlo.",
      );
      return queueDoc(user.id, await readLimited(exported, 15 * MiB));
    }
  }
  if (group === "trabajos" && method === "GET" && uuidPattern.test(id)) {
    const j = (
      await rows(
        "SELECT state,result,error FROM jobs WHERE id=$1 AND owner=$2",
        [id, user.id],
      )
    )[0];
    check(j, 404, "Trabajo inexistente.");
    return j;
  }
  if (group === "reportes" && method === "POST") {
    const b = await body(req);
    check(
      uuidPattern.test(b.article) &&
        ["Spam", "Suplantación", "Derechos de autor", "Otro motivo"].includes(
          b.reason,
        ),
      422,
      "Seleccioná un motivo.",
    );
    await limit("reportes/" + user.id, 20, 3600);
    check(
      (
        await rows(
          "SELECT id FROM articles WHERE id=$1 AND live IS NOT NULL AND NOT hidden",
          [b.article],
        )
      ).length,
      404,
      "Nota inexistente.",
    );
    await rows(
      "INSERT INTO reports(article,reporter,reason) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING",
      [b.article, user.id, b.reason],
    );
    return { ok: true };
  }
  if (group === "moderacion" && method === "POST") {
    check(user.moderator, 403, "Permiso insuficiente.");
    const b = await body(req);
    check(
      uuidPattern.test(id) &&
        ["ocultar", "restaurar", "resolver"].includes(b.action),
      422,
      "Acción inválida.",
    );
    await tx(async (c) => {
      if (b.action !== "resolver")
        await c.query("UPDATE articles SET hidden=$2 WHERE id=$1", [
          id,
          b.action === "ocultar",
        ]);
      await c.query("UPDATE reports SET state='resolved' WHERE article=$1", [
        id,
      ]);
    });
    return { ok: true };
  }
  fail(404, "No encontramos la ruta solicitada.");
}
async function handle(req: NextRequest, ctx: Context) {
  try {
    const v = await dispatch(req, ctx);
    return v instanceof Response
      ? v
      : NextResponse.json(v, {
          headers: { "Cache-Control": "private, no-store" },
        });
  } catch (e) {
    if (e instanceof HttpError)
      return NextResponse.json({ error: e.message }, { status: e.status });
    console.error(
      "Error de la API de Argentina Post",
      (e as Error).name,
      (e as { code?: string }).code || "",
    );
    return NextResponse.json(
      { error: "No pudimos completar la operación. Volvé a intentar." },
      { status: 500 },
    );
  }
}
export { handle as GET, handle as POST, handle as PUT, handle as DELETE };
