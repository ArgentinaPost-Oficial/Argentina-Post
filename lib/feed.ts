import { rows } from "./db";
import type { Draft } from "./document";
import { uuidPattern } from "./catalog";
export type Card = {
  id: string;
  slug: string;
  owner: string;
  author: string;
  title: string;
  summary: string;
  category: string;
  topic: string;
  cover: string;
  likes: number;
  minutes: number;
  date: string;
  demo: boolean;
};
export const cardFields =
  "a.id,a.slug,a.owner,u.name author,a.demo,r.payload->>'title' title,r.payload->>'summary' summary,r.category,r.topic,r.payload->>'cover' cover,COALESCE((r.payload->>'minutes')::int,1) minutes,a.first_published AS date,(SELECT count(*)::int FROM publication_likes l WHERE l.article=a.id) likes";
const publicFrom =
  " FROM articles a JOIN revisions r ON r.id=a.live JOIN accounts u ON u.id=a.owner WHERE NOT a.hidden";
export async function feed(
  options: {
    category?: string;
    author?: string;
    search?: string;
    page?: number;
  } = {},
) {
  const args: unknown[] = [];
  let clause = publicFrom;
  if (options.category) {
    args.push(options.category);
    clause += " AND r.category=$" + args.length;
  }
  if (options.author) {
    args.push(options.author);
    clause += " AND a.owner=$" + args.length;
  }
  if (options.search) {
    args.push("%" + options.search.replace(/[\\%_]/g, (x) => "\\" + x) + "%");
    const p = "$" + args.length;
    clause +=
      " AND (r.payload->>'title' ILIKE " +
      p +
      " OR r.payload->>'summary' ILIKE " +
      p +
      " OR u.name ILIKE " +
      p +
      ")";
  }
  const total = (await rows("SELECT count(*)::int total" + clause, args))[0]
    .total;
  const page = Math.max(
    1,
    Math.min(Math.ceil(total / 12) || 1, Math.trunc(options.page || 1)),
  );
  args.push((page - 1) * 12);
  const cards = await rows<Card>(
    "SELECT " +
      cardFields +
      clause +
      " ORDER BY likes DESC,md5(a.id::text||((now() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date)::text),a.id LIMIT 12 OFFSET $" +
      args.length,
    args,
  );
  return { cards, total, page };
}
export async function getArticle(slug: string) {
  return (
    (
      await rows<
        Card & { payload: Draft; modified: string; corrected: boolean }
      >(
        "SELECT " +
          cardFields +
          ",r.payload,r.created modified,EXISTS(SELECT 1 FROM revisions old WHERE old.article=a.id AND old.id<>a.live) corrected" +
          publicFrom +
          " AND a.slug=$1",
        [slug],
      )
    )[0] || null
  );
}
export async function recommended(exclude: string[] = [], keep = "") {
  const ids = exclude.filter((id) => uuidPattern.test(id)).slice(0, 6);
  const q =
    "WITH totals AS (SELECT a.owner,count(l.article) n FROM articles a LEFT JOIN publication_likes l ON l.article=a.id WHERE a.live IS NOT NULL AND NOT a.hidden GROUP BY a.owner), ranked AS (SELECT owner,rank() OVER(ORDER BY n) pos,count(*) OVER() total FROM totals), candidates AS (SELECT a.id,a.owner FROM articles a JOIN ranked k ON k.owner=a.owner WHERE k.pos<=ceil(k.total*0.25) AND a.live IS NOT NULL AND NOT a.hidden), chosen AS (SELECT owner FROM (SELECT DISTINCT owner FROM candidates) t ORDER BY (owner=(SELECT owner FROM candidates WHERE id=$2)) DESC NULLS LAST,random() LIMIT 1) SELECT " +
    cardFields +
    publicFrom +
    " AND a.owner=(SELECT owner FROM chosen) ORDER BY (a.id=$2) DESC NULLS LAST,(NOT(a.id=ANY($1::uuid[]))) DESC,random() LIMIT 1";
  return (
    (await rows<Card>(q, [ids, uuidPattern.test(keep) ? keep : null]))[0] ||
    null
  );
}
export async function notices(user: string) {
  return rows(
    "SELECT a.slug,r.payload->>'title' title,u.name author,a.first_published date,a.first_published>acct.seen_at unread FROM follows f JOIN accounts acct ON acct.id=f.reader JOIN articles a ON a.owner=f.author JOIN revisions r ON r.id=a.live JOIN accounts u ON u.id=f.author WHERE f.reader=$1 AND NOT a.hidden AND a.first_published>=f.since ORDER BY a.first_published DESC LIMIT 80",
    [user],
  );
}
export async function unreadCount(user: string) {
  return (
    await rows(
      "SELECT count(*)::int n FROM follows f JOIN accounts u ON u.id=f.reader JOIN articles a ON a.owner=f.author WHERE f.reader=$1 AND a.live IS NOT NULL AND NOT a.hidden AND a.first_published>=f.since AND a.first_published>u.seen_at",
      [user],
    )
  )[0].n;
}
