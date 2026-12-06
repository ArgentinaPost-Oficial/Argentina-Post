import { cookies } from "next/headers";
import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import { rows } from "./db";
import { hash, cookieOptions, limit, me, networkKey } from "./session";
import { uuidPattern } from "./catalog";

export async function guestHash() {
  const raw = (await cookies()).get("ap_lector")?.value;
  return raw && uuidPattern.test(raw) ? hash(raw) : null;
}
export async function voter(req: NextRequest) {
  const user = await me();
  if (user) {
    await limit("likes/" + user.id, 180, 60);
    return { table: "likes" as const, owner: user.id };
  }
  let owner = await guestHash();
  if (!owner) {
    await limit("nuevo-lector/" + networkKey(req), 180, 60);
    const requested = req.headers.get("x-post-lector");
    const token =
      requested && uuidPattern.test(requested) ? requested : randomUUID();
    (await cookies()).set("ap_lector", token, {
      ...cookieOptions(req),
      maxAge: 365 * 86400,
    });
    owner = hash(token);
  }
  await limit("voto-lector/" + owner, 180, 60);
  return { table: "visitor_likes" as const, owner };
}
export async function likedArticles(
  account: string | undefined,
  articles: string[],
): Promise<string[]> {
  const key = account || (await guestHash());
  if (!key || !articles.length) return [];
  const table = account ? "likes" : "visitor_likes";
  const votes = await rows(
    "SELECT article FROM " +
      table +
      " WHERE owner=$1 AND article=ANY($2::uuid[])",
    [key, articles],
  );
  return votes.map((v) => v.article);
}
