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
  let privateKey;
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
      if (values.recovery_key !== null) {assert.match(values.recovery_key,/^[a-f0-9]{64}$/);privateKey=values.recovery_key;}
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
  await page.getByRole("heading",{name:"Luz",exact:true}).waitFor();
  await page.getByText("Código de recuperación (privado)",{exact:true}).waitFor();
  await page.getByRole("button",{name:"Ocultar",exact:true}).click();
  await page.getByText("Ver datos",{exact:true}).click();
  await page.getByRole("button",{name:"Ver código privado"}).click();
  await page.getByText("Código de recuperación (privado)",{exact:true}).waitFor();
  await page.getByRole("button",{name:"Ocultar",exact:true}).click();
  await page.getByText("Ver datos",{exact:true}).click();
  await page.getByRole("button",{name:"Editar perfil"}).click();
  await page.getByLabel("Descripción opcional").fill("Escribo sobre educación, cultura y la vida en los barrios.");
  await page.getByRole("button",{name:"Guardar perfil"}).click();
  await page.getByText("Perfil actualizado.",{exact:true}).waitFor();
  for(const width of [1366,390]){
    await page.setViewportSize({width,height:800});
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    if(process.env.EDITOR_SCREENSHOTS) await page.screenshot({path:process.env.EDITOR_SCREENSHOTS+"/perfil-editor-"+width+".png"});
  }
  await page.setViewportSize({width:1366,height:800});
  const library = () => nav.getByRole("button",{name:"Publicaciones",exact:true}).click();
  await library();
  await page.getByRole("heading",{name:"Mis publicaciones"}).waitFor();
  await page.getByRole("button",{name:"Nueva nota"}).click();
  const old = {format:"argentina-post/borrador-local/1",name:"Luz",draft:{title:"Mi nota",summary:"",
    category:"educacion",topic:"Escuela",body:{type:"doc",content:[{type:"paragraph",content:[{type:"text",text:"Un párrafo de prueba."}]}]}}};
  const open = data => page.locator("input[accept='.json']").setInputFiles({name:"nota.argpost.json", mimeType:"application/json",buffer:Buffer.from(JSON.stringify(data))});
  await open(old);
  await page.emulateMedia({colorScheme:"light"});
  await page.getByRole("button",{name:"Modo oscuro",exact:true}).click();
  assert.equal(await page.locator("html").getAttribute("data-editor-theme"),"dark");
  const body=page.locator(".write-body");
  await body.click();await page.keyboard.press("Control+a");
  await page.getByLabel("Fuente",{exact:true}).selectOption("Lora");
  await page.getByRole("button",{name:"Color de letra",exact:true}).click();
  await page.getByRole("button",{name:"Azul",exact:true}).click();
  await page.getByRole("button",{name:"Resaltado",exact:true}).click();
  await page.getByRole("button",{name:"Bosque y menta",exact:true}).click();
  assert.equal(await body.locator("mark").innerText(),"Un párrafo de prueba.");
  assert(await body.locator('span[style*="Lora"]').count());
  assert(await page.evaluate(async()=> (await document.fonts.load('16px Lora')).length>0));
  await page.getByRole("button",{name:"Cerrar paleta"}).click();
  await body.click();await page.keyboard.press("End");
  await page.context().setOffline(true);
  const upload = page.getByLabel("Archivo de imagen");
  await upload.setInputFiles({name:"invalida.png", mimeType:"image/png", buffer:Buffer.from("archivo inválido")});
  await page.getByRole("alert").filter({hasText:"No se pudo leer la imagen"}).waitFor();
  const png = await page.evaluate(()=>{
    const canvas = document.createElement("canvas");
    canvas.width=1800; canvas.height=900;
    const ctx=canvas.getContext("2d");
    ctx.fillStyle="#bc111f"; ctx.fillRect(0,0,1800,900);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  await upload.setInputFiles({name:"plaza.png", mimeType:"image/png", buffer:Buffer.from(png,"base64")});
  const image = page.locator(".editable-figure img");
  await image.waitFor();
  await image.evaluate(el=>el.decode());
  assert.equal(await image.evaluate(el=>el.naturalWidth),1600);
  await page.getByLabel("Epígrafe").fill("Plaza del barrio");
  await page.getByLabel("Texto alternativo").fill("Vista de la plaza");
  await page.getByRole("button",{name:"Centrar",exact:true}).last().click();
  await page.getByLabel("Ancho del medio").fill("65");
  await page.getByRole("button",{name:"Achicar",exact:true}).click();
  assert.equal(await page.getByLabel("Ancho del medio").inputValue(),"55");
  await page.getByRole("button",{name:"Agrandar",exact:true}).click();
  const video=page.getByLabel("Archivo de video");
  await video.setInputFiles("tests/fixtures/ap-long.webm");
  await page.getByRole("alert").filter({hasText:"3 minutos"}).waitFor();
  await video.setInputFiles("tests/fixtures/ap-limit.webm");
  await page.locator(".editable-figure video").waitFor();
  const backup = page.waitForEvent("download");
  await page.getByRole("button",{name:"Guardar borrador"}).click();
  const offline = JSON.parse(await readFile(await (await backup).path(),"utf8"));
  const photo=offline.draft.body.content.find(n=>n.type==="media" && n.attrs.kind==="image");
  assert.equal(photo.attrs.width,65);
  assert.equal(photo.attrs.align,"center");
  await page.locator(".editable-figure").filter({has:page.locator("img")}).getByRole("button",{name:"Quitar medio"}).click();
  await page.waitForFunction(()=>!document.querySelector(".editable-figure img"));
  page.once("dialog",dialog=>dialog.accept());
  await open(offline);
  await image.waitFor();
  await page.context().setOffline(false);
  await page.getByRole("button",{name:"Publicar artículo",exact:true}).click();
  assert.equal(saved,undefined);
  const reviewed=page.getByRole("dialog").getByRole("img",{name:"Vista de la plaza"});
  assert.equal(await reviewed.getAttribute("src"),photo.attrs.src);
  assert.equal(await page.getByRole("dialog").getByText("Un párrafo de prueba.",{exact:true}).count(),2);
  const confirm = () => page.getByRole("dialog").getByRole("button",{name:/^Confirmar /}).click();
  await page.locator("dialog video").waitFor();
  await confirm();
  await page.getByText(/Artículo publicado. Ya podés abrirlo/).waitFor();
  const download = page.waitForEvent("download");
  await page.getByRole("button",{name:"Guardar borrador"}).click();
  const first = JSON.parse(await readFile(await (await download).path(),"utf8"));
  assert.deepEqual(first.publication,{id:saved.id,revision:1});
  assert(!JSON.stringify(first).includes("test-access-token"));
  await page.reload();
  assert.equal(await page.locator("html").getAttribute("data-editor-theme"),"dark");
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
  const revised=saved.body.content.find(n=>n.type==="media" && n.attrs.kind==="image");
  assert.deepEqual(revised.attrs,photo.attrs);
  // Read this exact revised record through the distributable public reader.
  const readerZip=unzipSync(await readFile("public/descargas/lector-pages.zip"));
  const reader=await browser.newPage({viewport:{width:390,height:800}});
  await reader.route("**/*",route=>{
    const url=new URL(route.request().url());
    if(url.pathname.endsWith("/post_reader")) return route.fulfill({json:[{...saved,likes:0,is_admin:false}]});
    const path=url.pathname.split("/").pop(), file=readerZip[path] ? path : "index.html";
    return route.fulfill({body:Buffer.from(readerZip[file]),contentType:({"lector.js":"text/javascript","lector.css":"text/css","icon.svg":"image/svg+xml"})[file]||"text/html"});
  });
  await reader.goto("http://127.0.0.1/articulo/"+saved.id);
  const publicPhoto=reader.getByRole("img",{name:"Vista de la plaza"});
  await publicPhoto.evaluate(el=>el.decode());
  assert.equal(await publicPhoto.getAttribute("src"),photo.attrs.src);
  await reader.getByText("Plaza del barrio",{exact:true}).waitFor();
  assert(await reader.locator("figure.align-center").evaluate(el=>el.style.width==="65%"));
  assert(await reader.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await reader.close();
  // A new mobile browser has its own Supabase session and no cached profile.
  await page.getByRole("button",{name:"Mi perfil",exact:true}).click();
  await page.getByText("Ver datos",{exact:true}).click();
  await page.getByRole("button",{name:"Ver código privado"}).click();
  await page.context().grantPermissions(["clipboard-read","clipboard-write"]);
  await page.getByRole("button",{name:"Copiar código"}).click();
  await page.getByText("Código copiado.",{exact:true}).waitFor();
  const copied=await page.evaluate(()=>navigator.clipboard.readText());
  assert(copied === privateKey);
  const mobile = await browser.newContext({viewport:{width:390,height:800},isMobile:true,hasTouch:true});
  const phone = await mobile.newPage();
  let recovered=false;
  await phone.route("**/*",async route=>{
    const url=new URL(route.request().url());
    if(url.href===source)return route.fulfill({body:html,contentType:"text/html"});
    let json;
    if(url.pathname.endsWith("/signup")) json={access_token:"phone-test-token",refresh_token:"phone-refresh",token_type:"bearer",expires_in:3600,user:{id:"67bab131-1754-48ac-ada6-0eb925d37642",aud:"authenticated",role:"authenticated",is_anonymous:true}};
    else if(url.pathname.endsWith("/post_recover_creator")){
      assert(route.request().postDataJSON().recovery_key===privateKey);
      recovered=true;json=author;
    }else if(url.pathname.endsWith("/post_creator_id"))json=author;
    else if(url.pathname.endsWith("/post_creator_ready"))json=recovered;
    else if(url.pathname.endsWith("/post_profiles")){
      assert.equal(url.searchParams.get("id"),"eq."+author);
      json=route.request().headers().accept?.includes("object")?profile:[profile];
    }else if(url.pathname.endsWith("/post_publications")){
      assert.equal(url.searchParams.get("author_id"),"eq."+author);
      json=[saved];
    }else throw Error("Ruta inesperada: "+url.pathname);
    await route.fulfill({json});
  });
  await phone.goto(source);
  await phone.getByText("Recuperar mi cuenta",{exact:true}).click();
  const input=phone.getByLabel("Código privado",{exact:true});
  await input.fill(copied.slice(0,60));
  await phone.getByRole("button",{name:"Recuperar",exact:true}).click();
  await phone.getByText(/Recibimos 60 de los 64/).waitFor();
  assert(!recovered);
  await input.fill(copied.toUpperCase().match(/.{8}/g).join(" -\u200b "));
  await phone.getByText("64 de 64 caracteres",{exact:true}).waitFor();
  await phone.getByRole("button",{name:"Recuperar",exact:true}).click();
  await phone.getByRole("heading",{name:profile.name,exact:true}).waitFor();
  await phone.reload();
  await phone.getByRole("heading",{name:"Mis publicaciones"}).waitFor();
  await phone.getByRole("button",{name:saved.title,exact:true}).waitFor();
  await mobile.close();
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
    const right=selector=>page.locator(selector).evaluate(el=>el.getBoundingClientRect().right);
    assert(Math.abs(await right(".desk-header") - await right(".local-story")) < 1);
    assert(Math.abs(await right(".desk-header") - await right(".heading-actions")) < 1);
    if(process.env.EDITOR_SCREENSHOTS) await page.screenshot({path:process.env.EDITOR_SCREENSHOTS+"/editor-"+width+".png"});
  }
  await page.getByRole("button",{name:"Borrar",exact:true}).click();
  await page.getByRole("button",{name:"Borrar del portal"}).click();
  await page.getByText("Publicación eliminada.",{exact:true}).waitFor();
  assert.equal(saved,null);
  console.log("OK: biblioteca, lectura, borrador, publicación, relanzamiento sin duplicados, conflicto y confirmación de borrado.");
} finally { await browser.close(); }
