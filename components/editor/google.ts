export type GoogleConfig = { client: string; key: string; app: string };
declare global {
  interface Window {
    google: any;
    gapi: any;
  }
}
const pending = new Map<string, Promise<void>>();
function script(url: string) {
  if (pending.has(url)) return pending.get(url)!;
  const promise = new Promise<void>((resolve, reject) => {
    const el = document.createElement("script");
    el.async = true;
    el.src = url;
    el.onload = () => resolve();
    el.onerror = () => {
      pending.delete(url);
      el.remove();
      reject(Error("No pudimos conectar con Google."));
    };
    document.head.appendChild(el);
  });
  pending.set(url, promise);
  return promise;
}
export async function selectGoogle(
  cfg: GoogleConfig,
): Promise<{ fileId: string; token: string } | null> {
  await Promise.all([
    script("https://accounts.google.com/gsi/client"),
    script("https://apis.google.com/js/api.js"),
  ]);
  await new Promise<void>((ok, fail) =>
    window.gapi.load("picker", {
      callback: ok,
      onerror: () => fail(Error("No se pudo abrir el selector de Drive.")),
    }),
  );
  const token = await new Promise<string>((ok, fail) => {
    window.google.accounts.oauth2
      .initTokenClient({
        client_id: cfg.client,
        scope: "https://www.googleapis.com/auth/drive.file",
        callback: (v: any) =>
          v.access_token
            ? ok(v.access_token)
            : fail(Error("Google no autorizó la importación.")),
        error_callback: () =>
          fail(Error("La autorización de Google se canceló.")),
      })
      .requestAccessToken();
  });
  return new Promise((resolve) => {
    const p = window.google.picker;
    const view = new p.DocsView().setMimeTypes(
      "application/vnd.google-apps.document",
    );
    new p.PickerBuilder()
      .setAppId(cfg.app)
      .setDeveloperKey(cfg.key)
      .setOAuthToken(token)
      .setOrigin(location.origin)
      .setLocale("es")
      .addView(view)
      .setCallback((v: any) => {
        if (v.action === p.Action.CANCEL) resolve(null);
        if (v.action === p.Action.PICKED)
          resolve({ fileId: v.docs[0].id, token });
      })
      .build()
      .setVisible(true);
  });
}
