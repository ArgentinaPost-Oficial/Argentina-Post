import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
} from "@simplewebauthn/server";
import { rows, tx } from "./db";
import { check, fail } from "./errors";
import {
  me,
  member,
  hash,
  recovery,
  cleanCode,
  limit,
  networkKey,
  currentOrigin,
  cookieOptions,
  startSession,
  logout,
} from "./session";
import { uuidPattern } from "./catalog";
export function profileData(data: any) {
  const name = String(data.name || "").trim(),
    bio = String(data.bio || "").trim(),
    avatar = Number(data.avatar || 0);
  check(
    name &&
      name.length <= 100 &&
      bio.length <= 600 &&
      Number.isInteger(avatar) &&
      avatar >= 0 &&
      avatar <= 5,
    422,
    "Ingresá un nombre de hasta 100 caracteres y una descripción de hasta 600.",
  );
  return { name, bio, avatar };
}
export async function authApi(path: string, req: NextRequest, b: any) {
  if (path === "salir") {
    await logout(req);
    return { ok: true };
  }
  if (path === "crear") {
    await limit("alta/" + networkKey(req), 35, 3600);
    const { name, bio, avatar } = profileData(b),
      code = recovery();
    const account = (
      await rows(
        "INSERT INTO accounts(name,bio,avatar,recovery_hash) VALUES ($1,$2,$3,$4) RETURNING id",
        [name, bio, avatar, hash(cleanCode(code))],
      )
    )[0];
    await startSession(account.id, req);
    return { user: await me(), code };
  }
  if (path === "recuperar") {
    await limit("recuperar/" + networkKey(req), 16, 600);
    const code = recovery(),
      old = cleanCode(String(b.code || ""));
    check(old.length === 36, 422, "Revisá tu código de acceso.");
    const owner = await tx(async (c) => {
      const account = (
        await c.query(
          "UPDATE accounts SET recovery_hash=$2 WHERE recovery_hash=$1 RETURNING id",
          [hash(old), hash(cleanCode(code))],
        )
      ).rows[0];
      check(account, 401, "El código de acceso no es válido.");
      await c.query("DELETE FROM sessions WHERE owner=$1", [account.id]);
      return account.id;
    });
    await startSession(owner, req);
    return { user: await me(), code };
  }
  if (path === "perfil") {
    const u = await member();
    const { name, bio, avatar } = profileData(b);
    const photo = b.photo || null;
    if (photo)
      check(
        uuidPattern.test(photo) &&
          (
            await rows(
              "SELECT 1 FROM assets WHERE id=$1 AND owner=$2 AND kind='image' AND status='ready'",
              [photo, u.id],
            )
          ).length,
        422,
        "Elegí una foto de tu cuenta.",
      );
    await rows(
      "UPDATE accounts SET name=$2,bio=$3,avatar=$4,photo=$5 WHERE id=$1",
      [u.id, name, bio, avatar, photo],
    );
    return { user: await me() };
  }
  const register = path.startsWith("llave/registrar/"),
    login = path.startsWith("llave/ingresar/");
  check(register || login, 404, "Ruta inexistente.");
  await limit("llaves/" + networkKey(req), 100, 600);
  const origin = currentOrigin(req),
    rpID = new URL(origin).hostname;
  const user = register ? await member() : null;
  const jar = await cookies();
  if (path.endsWith("/opciones")) {
    const options = register
      ? await generateRegistrationOptions({
          rpName: "Argentina Post",
          rpID,
          userName: user!.name + " · " + user!.id.slice(0, 6),
          userDisplayName: user!.name,
          userID: new TextEncoder().encode(user!.id),
          authenticatorSelection: {
            residentKey: "required",
            userVerification: "required",
          },
          excludeCredentials: await rows(
            "SELECT id FROM credentials WHERE owner=$1",
            [user!.id],
          ),
        })
      : await generateAuthenticationOptions({
          rpID,
          userVerification: "required",
        });
    const key = randomBytes(24).toString("hex");
    await rows(
      "INSERT INTO challenges VALUES ($1,$2,$3,$4,now()+interval '5 minutes')",
      [hash(key), user?.id || null, options.challenge, origin],
    );
    jar.set("ap_desafio", key, {
      ...cookieOptions(req),
      maxAge: 300,
    });
    return options;
  }
  check(path.endsWith("/verificar"), 404, "Ruta inexistente.");
  const challenge = (
    await rows(
      "DELETE FROM challenges WHERE id=$1 AND expires>now() RETURNING *",
      [hash(jar.get("ap_desafio")?.value || "")],
    )
  )[0];
  jar.set("ap_desafio", "", { ...cookieOptions(req), maxAge: 0 });
  check(
    challenge &&
      challenge.origin === origin &&
      challenge.owner === (user?.id || null),
    401,
    "La solicitud venció. Volvé a intentar.",
  );
  const expected = {
    expectedChallenge: challenge.challenge,
    expectedOrigin: origin,
    expectedRPID: rpID,
    requireUserVerification: true,
  };
  if (register) {
    try {
      const result = await verifyRegistrationResponse({
        ...expected,
        response: b,
      });
      check(
        result.verified && result.registrationInfo,
        401,
        "No se pudo verificar la clave.",
      );
      const cred = result.registrationInfo.credential;
      await rows("INSERT INTO credentials VALUES ($1,$2,$3,$4,$5)", [
        cred.id,
        user!.id,
        Buffer.from(cred.publicKey),
        cred.counter,
        JSON.stringify(b.response?.transports || []),
      ]);
      return { ok: true };
    } catch {
      fail(401, "El dispositivo no pudo registrar esa clave.");
    }
  }
  const k = (
    await rows("SELECT * FROM credentials WHERE id=$1", [String(b.id || "")])
  )[0];
  check(k, 401, "La clave no corresponde a una cuenta POST.");
  try {
    const result = await verifyAuthenticationResponse({
      ...expected,
      response: b,
      credential: {
        id: k.id,
        publicKey: new Uint8Array(k.public_key),
        counter: Number(k.counter),
        transports: k.transports,
      },
    });
    check(result.verified, 401, "No se pudo verificar la clave.");
    await rows(
      "UPDATE credentials SET counter=GREATEST(counter,$2) WHERE id=$1",
      [k.id, result.authenticationInfo.newCounter],
    );
  } catch {
    fail(401, "No se pudo verificar la clave del dispositivo.");
  }
  await startSession(k.owner, req);
  return { user: await me() };
}
