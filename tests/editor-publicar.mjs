import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { unzipSync, strFromU8 } from "fflate";
import { chromium } from "playwright-core";

const html = strFromU8(unzipSync(await readFile("public/descargas/editor-local.zip"))["Argentina Post - Editor.html"]);
const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium"});
try {
  const page = await browser.newPage();
  const source = "http://127.0.0.1/editor-portatil";
  const author = "a1d08970-073c-47b5-ae14-89b896239305";
  let onlineCalls = 0, signups = 0, saved;
  const requested = [];
  await page.route("**/*", async route => {
    const req = route.request(), url = new URL(req.url());
    if (req.url() === source) return route.fulfill({contentType:"text/html", body:html});
    onlineCalls++;
    const reply = (status, data) => route.fulfill({status, json:data});
    if (url.pathname === "/auth/v1/signup") {
      signups++;
      return reply(200,{access_token:"test-access-token",refresh_token:"test-refresh-token",token_type:"bearer",
        expires_in:3600,user:{id:author, aud:"authenticated", role:"authenticated",is_anonymous:true}});
    }
    assert.equal(url.pathname, "/rest/v1/post_publications");
    assert.equal(req.headers().authorization,"Bearer test-access-token");
    if (req.method() === "POST") {
      saved = {...req.postDataJSON(), author_id:author, revision:1};
      return reply(201,[{id:saved.id,revision:1}]);
    }
    if (req.method() === "PATCH") {
      assert.equal(url.searchParams.get("id"),"eq."+saved.id);
      requested.push(url.searchParams.get("revision"));
      if (url.searchParams.get("revision") !== "eq."+saved.revision) return reply(200,[]);
      saved = {...saved,...req.postDataJSON(),revision:saved.revision+1};
      return reply(200,[{id:saved.id,revision:saved.revision}]);
    }
    return reply(200,[saved]);
  });
  await page.goto(source);
  const old = {format:"argentina-post/borrador-local/1",name:"Luz",draft:{title:"Mi nota",summary:"",
    category:"educacion",topic:"Escuela",body:{type:"doc",content:[{type:"paragraph",content:[{type:"text",text:"Un párrafo de prueba."}]}]}}};
  const open = data => page.locator("input[type=file]").setInputFiles({name:"nota.argpost.json", mimeType:"application/json",buffer:Buffer.from(JSON.stringify(data))});
  await open(old);
  await page.getByRole("button",{name:"Publicar",exact:true}).click();
  assert.equal(onlineCalls,0);
  assert.equal(await page.getByRole("dialog").getByText("Un párrafo de prueba.",{exact:true}).count(),2);
  const confirm = () => page.getByRole("button",{name:"Confirmar publicación"}).click();
  await confirm();
  await page.getByText(/Publicación confirmada en Supabase. Revisión 1/).waitFor();
  const download = page.waitForEvent("download");
  await page.getByRole("button",{name:"Guardar borrador"}).click();
  const first = JSON.parse(await readFile(await (await download).path(),"utf8"));
  assert.deepEqual(first.publication,{id:saved.id,revision:1});
  assert(!JSON.stringify(first).includes("test-access-token"));
  await page.reload();
  await open(first);
  await page.getByLabel("Título",{exact:true}).fill("Corrección");
  await page.getByRole("button",{name:"Revisar corrección"}).click();
  await confirm();
  await page.getByText(/Publicación confirmada en Supabase. Revisión 2/).waitFor();
  page.on("dialog", dialog => dialog.accept());
  await open(first);
  await page.getByRole("button",{name:"Revisar corrección"}).click();
  await confirm();
  await page.getByRole("alert").filter({hasText:"La copia publicada cambió"}).waitFor();
  assert.equal(signups,1);
  assert.equal(saved.title,"Corrección");
  assert.deepEqual(requested,["eq.1","eq.1"]);
  console.log("OK: borrador anterior, vista previa offline, primera publicación, sesión persistente, corrección y conflicto.");
} finally { await browser.close(); }
