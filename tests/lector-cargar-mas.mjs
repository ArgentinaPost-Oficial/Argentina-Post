import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { unzipSync } from "fflate";
import { chromium } from "playwright-core";

const files=unzipSync(await readFile("public/descargas/lector-pages.zip"));
const origin="http://127.0.0.1:3003";
const rows=Array.from({length:24},(_,i)=>({
  id:"10000000-0000-4000-8000-"+String(99-i).padStart(12,"0"),
  title:"Artículo "+(i+1), category:"educacion",topic:"Escuela",summary:"Un artículo de ejemplo.",
  author_id:"20000000-0000-4000-8000-000000000000",author_name:"Autor",likes:0,
  published_at:"2026-12-08T09:00:00+00:00",thumbnail:"",revision:1,
}));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||"/usr/bin/chromium"});
try {
  const page=await browser.newPage({viewport:{width:1366,height:860}});
  let available=2,requests=0,documents=0;
  await page.route("**/*",async route=>{
    const url=new URL(route.request().url());
    if(url.origin===origin){
      const path=url.pathname.slice(1)||"index.html";
      if(path==="index.html")documents++;
      return route.fulfill({body:files[path]?Buffer.from(files[path]):"",contentType:({"index.html":"text/html","lector.js":"text/javascript","lector.css":"text/css"})[path]});
    }
    const q=url.searchParams;
    assert.equal(q.get("category"),"eq.educacion");
    if(q.get("limit")==="4")return route.fulfill({json:rows.slice(0,Math.min(available,4))});
    if(q.has("or")){
      const last=rows[19];
      assert.equal(q.get("or"),"(published_at.lt."+last.published_at+",and(published_at.eq."+last.published_at+",id.lt."+last.id+"))");
      if(++requests===1)return route.fulfill({status:503});
      return route.fulfill({json:rows.slice(20)});
    }
    return route.fulfill({json:rows.slice(0,Math.min(21,available))});
  });
  await page.goto(origin+"/?seccion=educacion");
  const cards=page.locator(".mesa-grid .reader-card");
  await cards.nth(1).waitFor();
  const columns=selector=>page.locator(selector).evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(" ").filter(n=>parseFloat(n)>0).length);
  assert.equal(await columns(".mesa-grid"),2);
  assert.equal(await columns(".pared-opening"),2);
  available=24;
  await page.reload();
  await cards.nth(19).waitFor();
  const before=documents;
  const button=page.getByRole("button",{name:"Cargar más"});
  await button.click();
  await page.getByText(/Podés volver a intentarlo/).waitFor();
  assert.equal(await cards.count(),20);
  await button.click();
  await cards.nth(23).waitFor();
  assert.equal(documents,before);
  assert.deepEqual(await cards.locator("h2").allTextContents(),rows.map(row=>row.title));
  assert.equal(await button.count(),0);
  console.log("OK: dos columnas, más publicaciones de la categoría, reintento sin duplicados y sin navegación.");
} finally {await browser.close()}
