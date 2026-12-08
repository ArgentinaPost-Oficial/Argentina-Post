import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { once } from "node:events";
import { chromium } from "playwright-core";
import { unzipSync } from "fflate";

const assets = unzipSync(await readFile("public/descargas/lector-pages.zip"));
const bytes = (key) => Buffer.from(assets[key]);
const sha = (data) => createHash("sha256").update(data).digest("hex");
const original = bytes("editor/index.html").toString();
const updated = original.replace("<title>", "<title>Edición nueva · ");
let second = false;
const server = createServer((req, res) => {
  const name =
    req.url === "/"
      ? "index.html"
      : req.url === "/editor/"
        ? "editor/index.html"
        : req.url.split("?")[0].slice(1);
  if (!assets[name]) {
    res.writeHead(404).end();
    return;
  }
  res.setHeader(
    "Content-Type",
    {
      html: "text/html",
      js: "text/javascript",
      webmanifest: "application/manifest+json",
      png: "image/png",
      css: "text/css",
    }[name.split(".").pop()] || "text/plain",
  );
  let data = bytes(name);
  if (second && name === "editor/index.html") data = Buffer.from(updated);
  if (second && name === "editor/sw.js")
    data = Buffer.from(
      data
        .toString()
        .replace(sha(original), sha(updated))
        .replace(
          /(const cacheName = "argentina-post-editor-)[^"]+/,
          "$1segunda-version",
        ),
    );
  res.end(data);
});
server.listen(0, "127.0.0.1");
await once(server, "listening");
const origin = "http://127.0.0.1:" + server.address().port;
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
});
try {
  const context = await browser.newContext();
  const page = await context.newPage();
  await context.route("https://*.supabase.co/**", (r) =>
    r.fulfill({ json: [] }),
  );
  await page.goto(origin);
  assert.equal(
    await page.getByRole("link", { name: "Abrir editor" }).getAttribute("href"),
    "/editor/",
  );
  await page.evaluate(() =>
    localStorage.setItem(
      "argentina-post.profile.v1",
      JSON.stringify({
        id: "autor-prueba",
        name: "Luz",
        bio: "",
        avatar: "",
        is_admin: false,
      }),
    ),
  );
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "onLine", {
      get: () => false,
      configurable: true,
    }),
  );
  await page.getByRole("link", { name: "Abrir editor" }).click();
  await page.getByText("Disponible sin conexión", { exact: true }).waitFor();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.reload();
  await page.getByRole("button", { name: "Redacción", exact: true }).click();
  const jpeg = await page.evaluate(() =>
    document.createElement("canvas").toDataURL("image/jpeg"),
  );
  const id = "d59929e8-b309-4702-9e4c-947e2f120622";
  const draft = {
    format: "argentina-post/borrador-local/1",
    name: "Luz",
    publication: { id, revision: 2 },
    draft: {
      title: "Prueba offline",
      category: "educacion",
      topic: "Escuela",
      summary: "",
      cover: "",
      body: {
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [{ type: "text", text: "Texto sin conexión" }],
          },
          {
            type: "media",
            attrs: { kind: "image", src: jpeg, alt: "Foto del borrador" },
          },
        ],
      },
    },
  };
  await page
    .locator("input[accept='.json']")
    .setInputFiles({
      name: "mi-nota.argpost.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(draft)),
    });
  await page.getByLabel("Título", { exact: true }).fill("Revisión offline");
  await page
    .getByText("Guardado en este dispositivo", { exact: true })
    .waitFor();
  await page.reload();
  await page.getByRole("button", { name: "Relanzar", exact: true }).waitFor();
  assert.equal(
    await page.getByLabel("Título", { exact: true }).inputValue(),
    "Revisión offline",
  );
  assert.equal(
    await page.locator(".editable-figure img").getAttribute("src"),
    jpeg,
  );
  await context.setOffline(false);
  second = true;
  await page.evaluate(async () =>
    (await navigator.serviceWorker.ready).update(),
  );
  await page.getByRole("button", { name: "Guardar y actualizar" }).click();
  await page.waitForFunction(() => document.title.startsWith("Edición nueva"));
  await page.getByRole("button", { name: "Relanzar", exact: true }).waitFor();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exportar borrador" }).click();
  const restored = JSON.parse(
    await readFile(await (await download).path(), "utf8"),
  );
  assert.deepEqual(restored.publication, draft.publication);
  assert.equal(restored.draft.title, "Revisión offline");
  assert.equal(
    restored.draft.body.content[0].content[0].text,
    "Texto sin conexión",
  );
  assert.equal(
    restored.draft.body.content.find((n) => n.type === "media").attrs.src,
    jpeg,
  );
  console.log(
    "OK: portal, migración JSON, guardado con foto, reapertura offline y actualización con la misma publicación",
  );
} finally {
  await browser.close();
  server.closeAllConnections();
  server.close();
}
