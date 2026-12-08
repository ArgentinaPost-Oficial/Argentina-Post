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
  let signups = 0, inserts = 0, saved, profile;
  const requested = [];
  await page.route("**/*", async route => {
    const req = route.request(), url = new URL(req.url());
    if (req.url() === source) return route.fulfill({contentType:"text/html", body:html});

    const reply = (status, data) => route.fulfill({status, json:data});
    if (url.pathname === "/auth/v1/signup") {
      signups++;
      return reply(200,{access_token:"test-access-token",refresh_token:"test-refresh-token",token_type:"bearer",
        expires_in:3600,user:{id:author, aud:"authenticated", role:"authenticated",is_anonymous:true}});
    }
    if(url.pathname.endsWith("/rpc/post_creator_id")) return reply(200,author);
    if(url.pathname.endsWith("/rpc/post_creator_ready")) return reply(200,!!profile);
    if(url.pathname.endsWith("/rpc/post_save_profile")){
      const values=req.postDataJSON();
      profile={id:author,name:values.display_name,bio:values.description,avatar:values.picture,is_admin:false};
      assert.match(values.recovery_key,/^[a-f0-9]{64}$/);
      return reply(200,profile);
    }
    if(url.pathname.endsWith("/post_profiles"))return reply(200,[profile]);
    assert.equal(url.pathname, "/rest/v1/post_publications");
    assert.equal(req.headers().authorization,"Bearer test-access-token");
    if (req.method() === "POST") {
      inserts++;
      saved = {...req.postDataJSON(), author_id:author, published_at:"2026-12-07T12:00:00Z", revision:1};
      return reply(201,[{id:saved.id,revision:1}]);
    }
    if (req.method() === "PATCH") {
      assert.equal(url.searchParams.get("id"),"eq."+saved.id);
      requested.push(url.searchParams.get("revision"));
      if (url.searchParams.get("revision") !== "eq."+saved.revision) return reply(200,[]);
      saved = {...saved,...req.postDataJSON(),revision:saved.revision+1};
      return reply(200,[{id:saved.id,revision:saved.revision}]);
    }
    if(req.method()==="DELETE"){const id=saved.id; saved=null;return reply(200,[{id}]);}
    if(req.method()==="GET" && url.searchParams.get("select")==="*" && url.searchParams.has("author_id"))
      return reply(200,saved);
    return reply(200,saved ? [saved] : []);
  });
  await page.goto(source);
  await page.getByLabel("Nombre del creador").fill("Luz");
  await page.getByRole("button",{name:"Crear cuenta",exact:true}).click();
  const nav = page.getByRole("navigation",{name:"Secciones del editor"});
  const library = () => nav.getByRole("button",{name:"Publicaciones",exact:true}).click();
  await library();
  await page.getByRole("heading",{name:"Mis publicaciones"}).waitFor();
  await page.getByRole("button",{name:"Nueva nota"}).click();
  const old = {format:"argentina-post/borrador-local/1",name:"Luz",draft:{title:"Mi nota",summary:"",
    category:"educacion",topic:"Escuela",body:{type:"doc",content:[{type:"paragraph",content:[{type:"text",text:"Un párrafo de prueba."}]}]}}};
  const open = data => page.locator("input[accept='.json']").setInputFiles({name:"nota.argpost.json", mimeType:"application/json",buffer:Buffer.from(JSON.stringify(data))});
  await open(old);
  await page.getByRole("button",{name:"Publicar artículo",exact:true}).click();
  assert.equal(saved,undefined);
  assert.equal(await page.getByRole("dialog").getByText("Un párrafo de prueba.",{exact:true}).count(),2);
  const confirm = () => page.getByRole("dialog").getByRole("button",{name:/^Confirmar /}).click();
  await confirm();
  await page.getByText(/Artículo publicado. Ya podés abrirlo/).waitFor();
  const download = page.waitForEvent("download");
  await page.getByRole("button",{name:"Guardar borrador"}).click();
  const first = JSON.parse(await readFile(await (await download).path(),"utf8"));
  assert.deepEqual(first.publication,{id:saved.id,revision:1});
  assert(!JSON.stringify(first).includes("test-access-token"));
  await page.reload();
  await page.getByRole("button",{name:"Ver",exact:true}).click();
  await page.getByRole("dialog").getByRole("heading",{name:"Mi nota"}).waitFor();
  assert.equal(await page.getByRole("link",{name:/Abrir en el portal/}).getAttribute("href"),"https://argentina-post.reddark4358.workers.dev/articulo/"+saved.id);
  await page.getByRole("button",{name:"Cerrar lectura"}).click();
  await page.getByRole("button",{name:"Editar",exact:true}).click();
  await page.getByLabel("Título",{exact:true}).fill("Corrección");
  await page.getByRole("button",{name:"Relanzar",exact:true}).click();
  await confirm();
  await page.getByText(/Publicación actualizada. Conserva el mismo enlace/).waitFor();
  page.on("dialog", dialog => dialog.accept());
  await open(first);
  await page.getByRole("button",{name:"Relanzar",exact:true}).click();
  await confirm();
  await page.getByRole("alert").filter({hasText:"La copia publicada cambió"}).waitFor();
  assert.equal(signups,1);
  assert.equal(saved.title,"Corrección");
  assert.deepEqual(requested,["eq.1","eq.1"]);
  await page.getByRole("button",{name:"Volver al borrador"}).click();
  await library();
  await page.getByRole("button",{name:"Editar",exact:true}).click();
  await page.getByText("Versión publicada abierta para editar.").waitFor();
  assert.equal(await page.getByLabel("Título",{exact:true}).inputValue(),"Corrección");
  assert.equal(inserts,1);
  const stableId = saved.id;
  await library();
  await page.getByRole("button",{name:"Borrar",exact:true}).click();
  await page.getByRole("dialog").getByText(/se eliminará del portal público/).waitFor();
  await page.getByRole("button",{name:"Cancelar",exact:true}).click();
  assert.equal(saved.id, stableId);
  const card = page.locator(".local-story");
  assert.match(await card.innerText(), /Educación · Escuela/);
  assert.match(await card.innerText(), /Un párrafo de prueba/);
  await page.getByRole("button",{name:"Editar",exact:true}).click();
  await page.getByLabel("Título",{exact:true}).fill("Trabajo sin guardar");
  await library();
  await page.getByRole("button",{name:"Ver",exact:true}).click();
  await page.getByRole("dialog").getByRole("heading",{name:"Corrección"}).waitFor();
  await page.getByRole("button",{name:"Cerrar lectura"}).click();
  await nav.getByRole("button",{name:"Redacción"}).click();
  assert.equal(await page.getByLabel("Título",{exact:true}).inputValue(),"Trabajo sin guardar");
  await library();
  for(const width of [1366,390]){
    await page.setViewportSize({width,height:800});
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    if(process.env.EDITOR_SCREENSHOTS) await page.screenshot({path:process.env.EDITOR_SCREENSHOTS+"/editor-"+width+".png"});
  }
  await page.getByRole("button",{name:"Borrar",exact:true}).click();
  await page.getByRole("button",{name:"Borrar del portal"}).click();
  await page.getByText("Publicación eliminada.",{exact:true}).waitFor();
  assert.equal(saved,null);
  console.log("OK: biblioteca, lectura, borrador, publicación, relanzamiento sin duplicados, conflicto y confirmación de borrado.");
} finally { await browser.close(); }
