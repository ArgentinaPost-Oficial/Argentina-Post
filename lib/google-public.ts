import { check, fail } from "./errors";
import { MiB, readLimited } from "./uploads";
export async function publicGoogleDoc(value: unknown) {
  let link: URL;
  try {
    link = new URL(String(value));
  } catch {
    fail(422, "Pegá el enlace de un documento de Google Docs.");
  }
  const id = /^\/document\/(?:u\/\d+\/)?d\/([a-zA-Z0-9_-]{8,180})(?:\/|$)/.exec(
    link.pathname,
  )?.[1];
  check(
    link.protocol === "https:" && link.hostname === "docs.google.com" && id,
    422,
    "Usá un enlace de docs.google.com/document/d/…",
  );
  let url = new URL(
    "https://docs.google.com/document/d/" + id + "/export?format=docx",
  );
  for (let i = 0; i < 5; i++) {
    const r = await fetch(url, {
      cache: "no-store",
      redirect: "manual",
      signal: AbortSignal.timeout(25000),
    });
    if ([301, 302, 303, 307, 308].includes(r.status)) {
      const loc = r.headers.get("location");
      check(loc, 422, "Google no pudo exportar el documento.");
      url = new URL(loc, url);
      check(
        url.protocol === "https:" &&
          (["docs.google.com", "drive.google.com"].includes(url.hostname) ||
            url.hostname.endsWith(".googleusercontent.com")),
        422,
        "Este documento requiere autorización. Usá el selector de Drive o subí un .docx.",
      );
      continue;
    }
    check(
      r.ok && !r.headers.get("content-type")?.includes("text/html"),
      422,
      "Google no permitió leer este documento. Usá el selector de Drive o subí un .docx.",
    );
    return readLimited(r, 15 * MiB);
  }
  fail(422, "Google no pudo completar la exportación.");
}
