import assert from "node:assert/strict";
import { chromium } from "playwright-core";

// Ejecutar contra una instalación de prueba. El recorrido crea dos cuentas y elimina su nota.
if (!process.env.POST_TEST_URL)
  throw Error(
    "Indicá la dirección de la instalación de prueba en POST_TEST_URL.",
  );
const base = new URL(process.env.POST_TEST_URL).origin;
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "chromium",
  headless: true,
  args: ["--no-sandbox"],
});
try {
  const author = await browser.newContext({
    viewport: { width: 390, height: 844 },
  });
  const guest = await browser.newContext({
    viewport: { width: 1280, height: 800 },
  });
  const page = await author.newPage(),
    reader = await guest.newPage();
  const title = "Una nota de prueba " + Date.now();
  await page.goto(base + "/escribir");
  await page.getByLabel("Nombre visible").fill("Autora de prueba");
  await page.getByRole("button", { name: "Crear cuenta POST" }).click();
  await page.waitForURL("**/escribir/*");
  await page.getByRole("heading", { name: "Nueva publicación" }).waitFor();
  const editorURL = page.url(),
    id = editorURL.split("/").at(-1);
  await page.locator(".editor-recovery code").waitFor();
  await page.getByRole("button", { name: "Ya lo guardé" }).click();
  await page.getByLabel("Título de la publicación").fill(title);
  await page
    .getByRole("textbox", { name: "Cuerpo del artículo" })
    .fill("Una nota escrita desde el celular.");
  await page
    .getByLabel("Categoría", { exact: true })
    .selectOption("literatura");
  await page.getByLabel("Ámbito", { exact: true }).selectOption("Libros");
  await page.getByText("Borrador guardado", { exact: true }).waitFor();
  await page.reload();
  assert.equal(
    await page.getByLabel("Título de la publicación").inputValue(),
    title,
  );
  await page.getByRole("button", { name: "Vista previa" }).click();
  await page.locator(".preview-paper h1").getByText(title).waitFor();
  await page.getByRole("button", { name: "Publicar", exact: true }).click();
  await page.waitForURL("**/articulo/*");
  const url = page.url();
  await reader.goto(url);
  const heart = reader.locator(".heart.large");
  await heart.click();
  await reader.getByRole("button", { name: "Quitar like, 1 likes" }).waitFor();
  assert.equal(reader.url(), url);
  await reader.reload();
  assert.equal(await heart.getAttribute("aria-pressed"), "true");
  const profile = await reader.locator("a.person").getAttribute("href");
  for (const path of [
    "/?q=" + encodeURIComponent(title),
    "/seccion/literatura",
    profile,
  ]) {
    await reader.goto(base + path);
    const card = reader
      .locator("article.story")
      .filter({
        has: reader.getByRole("heading", { name: title, exact: true }),
      });
    assert.equal(
      await card.locator(".heart").getAttribute("aria-pressed"),
      "true",
    );
  }
  await reader.goto(url);
  await heart.click();
  await reader.getByRole("button", { name: "Dar like, 0 likes" }).waitFor();
  await heart.click();
  await reader.getByRole("button", { name: "Quitar like, 1 likes" }).waitFor();
  const api = "/api/likes/" + id,
    headers = { "x-post-action": "1" };
  const repeat = await guest.request.put(base + api, { headers });
  assert.equal((await repeat.json()).count, 1);
  await reader.getByRole("button", { name: "Seguir al autor" }).click();
  await reader.waitForURL("**/cuenta?**");
  await reader.getByLabel("Nombre visible").fill("Lector de prueba");
  await reader.getByRole("button", { name: "Crear cuenta POST" }).click();
  await reader.getByRole("button", { name: "Volver al autor" }).click();
  await reader.waitForURL(url);
  assert.equal(await heart.getAttribute("aria-pressed"), "true");
  assert.equal(
    (await (await guest.request.put(base + api, { headers })).json()).count,
    1,
  );
  await reader.getByRole("button", { name: "Seguir al autor" }).click();
  await reader.getByRole("button", { name: "Siguiendo" }).waitFor();
  await page.goto(editorURL);
  await page.getByLabel("Título de la publicación").fill(title + " corregida");
  await page.getByRole("button", { name: "Publicar cambios" }).click();
  await page.waitForURL(url);
  await reader.reload();
  assert.equal(await reader.locator("h1").innerText(), title + " corregida");
  assert.equal(await heart.getAttribute("aria-pressed"), "true");
  assert.equal(
    (
      await author.request.delete(base + "/api/articulos/" + id, { headers })
    ).status(),
    200,
  );
  console.log(
    "Alta directa al editor, recuperación, borrador móvil, publicación, voto anónimo, suscripción y reedición verificados.",
  );
} finally {
  await browser.close();
}
