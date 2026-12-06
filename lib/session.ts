import { randomBytes, createHash } from "node:crypto";
import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { rows, tx } from "./db";
import { check } from "./errors";
export type User = {
  id: string;
  name: string;
  bio: string;
  avatar: number;
  photo: string | null;
  moderator: boolean;
  has_key: boolean;
};
export const hash = (v: string) => createHash("sha256").update(v).digest("hex");
const secret = () => randomBytes(32).toString("base64url");
export const recovery = () =>
  randomBytes(18)
    .toString("hex")
    .toUpperCase()
    .match(/.{1,6}/g)!
    .join("-");
export const cleanCode = (v: string) => v.toUpperCase().replace(/[\s-]/g, "");
export async function me(): Promise<User | null> {
  const code = (await cookies()).get("ap_sesion")?.value;
  if (!code) return null;
  return (
    (
      await rows<User>(
        "SELECT a.id,a.name,a.bio,a.avatar,a.photo,a.moderator, EXISTS(SELECT 1 FROM credentials k WHERE k.owner=a.id) has_key FROM sessions s JOIN accounts a ON s.owner=a.id WHERE s.hash=$1 AND s.expires>now()",
        [hash(code)],
      )
    )[0] || null
  );
}
export async function member() {
  const user = await me();
  check(user, 401, "Ingresá con tu cuenta POST para continuar.");
  return user;
}
export function currentOrigin(req: NextRequest) {
  if (process.env.APP_ORIGIN) return new URL(process.env.APP_ORIGIN).origin;
  const raw = req.headers.get("origin");
  const hosts = [
    req.headers.get("host"),
    req.headers.get("x-forwarded-host")?.split(",")[0].trim(),
  ];
  if (raw) {
    try {
      const u = new URL(raw);
      if (hosts.includes(u.host)) return u.origin;
    } catch {}
  }
  const host = hosts[1] || hosts[0] || req.nextUrl.host;
  return (
    (req.headers.get("x-forwarded-proto")?.split(",")[0] ||
      req.nextUrl.protocol.replace(":", "")) +
    "://" +
    host
  );
}
export function checkMutation(req: NextRequest) {
  check(
    req.headers.get("x-post-action") === "1",
    403,
    "Actualizá la página e intentá de nuevo.",
  );
  const origin = req.headers.get("origin");
  if (origin)
    check(
      origin === currentOrigin(req),
      403,
      "El origen de la solicitud es inválido.",
    );
}
export function cookieOptions(req: NextRequest) {
  const secure = currentOrigin(req).startsWith("https:");
  return {
    httpOnly: true,
    path: "/",
    secure,
    sameSite: secure ? ("none" as const) : ("lax" as const),
    partitioned: secure,
  };
}
export async function startSession(id: string, req: NextRequest) {
  const token = secret();
  const jar = await cookies();
  const visitor = jar.get("ap_lector")?.value;
  await tx(async (client) => {
    await client.query(
      "INSERT INTO sessions(hash,owner,expires) VALUES ($1,$2,now()+interval '45 days')",
      [hash(token), id],
    );
    if (visitor)
      await client.query(
        "WITH moved AS (DELETE FROM visitor_likes WHERE owner=$1 RETURNING article) INSERT INTO likes(owner,article) SELECT $2,article FROM moved ON CONFLICT DO NOTHING",
        [hash(visitor), id],
      );
  });
  jar.set("ap_sesion", token, {
    ...cookieOptions(req),
    maxAge: 45 * 86400,
  });
}
export async function logout(req: NextRequest) {
  const jar = await cookies();
  const token = jar.get("ap_sesion")?.value;
  if (token) await rows("DELETE FROM sessions WHERE hash=$1", [hash(token)]);
  jar.set("ap_sesion", "", { ...cookieOptions(req), maxAge: 0 });
}
export async function limit(key: string, max: number, seconds: number) {
  const slot = Math.floor(Date.now() / (1000 * seconds));
  const result = await rows(
    "INSERT INTO rate_buckets(id,hits,expires) VALUES ($1,1,now()+make_interval(secs=>$2)) ON CONFLICT(id) DO UPDATE SET hits=rate_buckets.hits+1 RETURNING hits",
    [hash(key + "/" + slot), seconds * 2],
  );
  check(
    result[0].hits <= max,
    429,
    "Hay muchas solicitudes. Esperá unos minutos antes de volver a intentar.",
  );
}
export const networkKey = (req: NextRequest) =>
  (
    req.headers.get("x-real-ip") ||
    req.headers.get("x-forwarded-for")?.split(",").at(-1) ||
    "local"
  ).trim();
