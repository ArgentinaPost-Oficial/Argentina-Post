import { rows, tx } from "./db";
import {
  assetId,
  blank,
  excerpt,
  figures,
  readingTime,
  validateDraft,
  type Draft,
} from "./document";
import { uuidPattern, slugify } from "./catalog";
import { check, fail } from "./errors";
export async function newDraft(owner: string) {
  return (
    await rows(
      "INSERT INTO articles(owner,draft) VALUES ($1,$2) RETURNING id,seq,draft",
      [owner, blank],
    )
  )[0];
}
export async function ownDraft(owner: string, id: string) {
  check(uuidPattern.test(id), 404, "No encontramos ese borrador.");
  const a = (
    await rows(
      "SELECT id,draft,seq,slug,live IS NOT NULL published,hidden FROM articles WHERE id=$1 AND owner=$2",
      [id, owner],
    )
  )[0];
  check(a, 404, "No encontramos ese borrador en tu cuenta.");
  return a;
}
export async function saveDraft(
  owner: string,
  id: string,
  seq: number,
  raw: Draft,
  publish: boolean,
) {
  check(uuidPattern.test(id), 404, "No encontramos ese borrador.");
  let d: Draft;
  try {
    d = validateDraft(raw, publish);
  } catch (e) {
    fail(422, (e as Error).message);
  }
  return tx(async (c) => {
    const a = (
      await c.query(
        "SELECT seq,slug,hidden FROM articles WHERE id=$1 AND owner=$2 FOR UPDATE",
        [id, owner],
      )
    ).rows[0];
    check(a, 404, "No encontramos ese borrador en tu cuenta.");
    check(
      a.seq === seq,
      409,
      "Hay una versión más reciente. Copiá tus cambios o recargá la última versión antes de seguir.",
    );
    const blocks = figures(d.body);
    const refs = [
      ...new Set(
        [d.cover, ...blocks.map((n) => n.attrs!.src)]
          .map(assetId)
          .filter(Boolean),
      ),
    ];
    if (refs.length) {
      const valid = (
        await c.query(
          "SELECT id,kind,status FROM assets WHERE owner=$1 AND id=ANY($2::uuid[])",
          [owner, refs],
        )
      ).rows;
      check(
        valid.length === refs.length,
        422,
        "Algún archivo no pertenece a tu cuenta.",
      );
      if (publish)
        check(
          valid.every((x) => x.status === "ready"),
          422,
          "Esperá a que se procesen los archivos.",
        );
      check(
        valid.every((x) => x.id !== assetId(d.cover) || x.kind === "image") &&
          blocks.every(
            (b) =>
              !assetId(b.attrs?.src) ||
              valid.some(
                (x) =>
                  x.id === assetId(b.attrs?.src) && x.kind === b.attrs?.kind,
              ),
          ),
        422,
        "El tipo de un archivo no coincide.",
      );
    }
    let slug = a.slug;
    if (publish) {
      check(!a.hidden, 403, "La publicación está en revisión.");
      slug ||= (slugify(d.title) || "nota") + "-" + id.slice(0, 12);
      const cover =
        d.cover ||
        blocks.find((n) => n.attrs?.kind === "image")?.attrs?.src ||
        "";
      const payload = {
        ...d,
        cover,
        summary: excerpt(d),
        minutes: readingTime(d.body),
      };
      const rev = (
        await c.query(
          "INSERT INTO revisions(article,payload,category,topic) VALUES ($1,$2,$3,$4) RETURNING id",
          [id, payload, d.category, d.topic],
        )
      ).rows[0].id;
      if (refs.length)
        await c.query(
          "INSERT INTO revision_media SELECT $1,unnest($2::uuid[])",
          [rev, refs],
        );
      await c.query(
        "UPDATE articles SET live=$2,slug=$3,first_published=COALESCE(first_published,clock_timestamp()) WHERE id=$1",
        [id, rev, slug],
      );
    }
    await c.query(
      "UPDATE articles SET draft=$2,seq=seq+1,updated=now() WHERE id=$1",
      [id, d],
    );
    return { id, seq: seq + 1, slug, published: publish };
  });
}
export async function like(
  { owner, table }: { owner: string; table: "likes" | "visitor_likes" },
  id: string,
  on: boolean,
) {
  check(uuidPattern.test(id), 404, "Artículo inexistente.");
  return tx(async (c) => {
    const live = (
      await c.query(
        "SELECT id FROM articles WHERE id=$1 AND live IS NOT NULL AND NOT hidden FOR UPDATE",
        [id],
      )
    ).rows[0];
    check(live, 404, "Artículo inexistente.");
    if (on)
      await c.query(
        "INSERT INTO " +
          table +
          " (owner,article) VALUES ($1,$2) ON CONFLICT DO NOTHING",
        [owner, id],
      );
    else
      await c.query("DELETE FROM " + table + " WHERE owner=$1 AND article=$2", [
        owner,
        id,
      ]);
    return {
      active: on,
      count: (
        await c.query(
          "SELECT count(*)::int n FROM publication_likes WHERE article=$1",
          [id],
        )
      ).rows[0].n,
    };
  });
}
export async function follow(reader: string, author: string, on: boolean) {
  check(
    uuidPattern.test(author) && author !== reader,
    422,
    "Elegí otro autor para seguir.",
  );
  check(
    (await rows("SELECT 1 FROM accounts WHERE id=$1", [author])).length,
    404,
    "Autor inexistente.",
  );
  if (on)
    await rows(
      "INSERT INTO follows(reader,author) VALUES ($1,$2) ON CONFLICT DO NOTHING",
      [reader, author],
    );
  else
    await rows("DELETE FROM follows WHERE reader=$1 AND author=$2", [
      reader,
      author,
    ]);
  return { active: on };
}
