export class ApiError extends Error {
  constructor(
    public status: number,
    msg: string,
  ) {
    super(msg);
  }
}
export async function api<T = any>(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  const form = body instanceof FormData;
  const extra: Record<string, string> = {};
  if (path.startsWith("likes/")) {
    try {
      const key = "ap-voto-navegador";
      const token = localStorage.getItem(key) || crypto.randomUUID();
      localStorage.setItem(key, token);
      extra["x-post-lector"] = token;
    } catch {}
  }
  const r = await fetch("/api/" + path, {
    method,
    headers: {
      "x-post-action": "1",
      ...extra,
      ...(!form && method !== "GET"
        ? { "content-type": "application/json" }
        : {}),
    },
    body:
      method === "GET" ? undefined : form ? body : JSON.stringify(body || {}),
    cache: "no-store",
    credentials: "same-origin",
  });
  const v = await r.json().catch(() => ({}));
  if (!r.ok)
    throw new ApiError(
      r.status,
      v.error || "La operación falló. Volvé a intentar.",
    );
  return v;
}
export async function upload(file: File) {
  const f = new FormData();
  f.append("file", file);
  return api("medios", "POST", f);
}
export async function waitJob(id: string) {
  for (let i = 0; i < 540; i++) {
    const j = await api("trabajos/" + id);
    if (j.state === "done") return j.result;
    if (j.state === "failed") throw Error(j.error);
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw Error("El procesamiento continúa. Volvé a intentar en unos minutos.");
}
export function internalPath(
  s: string | null | undefined,
  fallback = "/mi-post",
) {
  return s?.startsWith("/") && !s.startsWith("//") && !s.includes("\\")
    ? s
    : fallback;
}
