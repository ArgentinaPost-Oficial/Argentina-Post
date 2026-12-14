import test from "node:test";
import assert from "node:assert/strict";
// @ts-ignore Worker bundled separately by Wrangler.
import worker from "../workers/portal/index.js";
const id="11111111-1111-4111-8111-111111111111";
const row={id,title:"Árbol </script>",summary:"Descripción",author_id:id,author_name:"María",body:{type:"doc",content:[{type:"paragraph",content:[{type:"text",text:"Texto <seguro>"}]}]}};
const env={ASSETS:{fetch:()=>new Response('<title>Argentina Post</title><div id="root"></div>')}};
const visit=(path:string)=>worker.fetch(new Request("https://example.org"+path),env,{});
test("Portada, enlaces anteriores, datos estructurados, escape y fallos de origen",async t=>{
 t.mock.method(globalThis,"fetch",async()=>Response.json([row]));
 assert.equal((await visit("/?seccion=educacion")).headers.get("location"),"https://example.org/categoria/educacion");
 assert.match(await (await visit("/categoria/educacion")).text(),/CollectionPage/);
 const old=await visit("/articulo/"+id);
 assert.equal(old.status,302);
 const html=await (await visit(new URL(old.headers.get("location")).pathname)).text();
 assert.match(html,/Texto &lt;seguro&gt;/);
 assert.doesNotMatch(html,/Árbol <\/script>/);
 assert.match(html,/application\/ld\+json/);
 assert.match(await (await visit("/sitemap.xml")).text(),/arbol-script/);
 assert.equal((await visit("/categoria/falsa")).status,404);
 globalThis.fetch=async()=>Response.json([]);
 assert.equal((await visit("/articulo/"+id)).status,404);
 globalThis.fetch=async()=>new Response(null,{status:526});
 assert.equal((await visit("/")).status,503);
});

test("Los archivos quedan fuera del HTML y un video se entrega por rangos",async t=>{
 const src="data:video/mp4;base64,YWJjZGVm";
 const story={...row,revision:2,body:{type:"doc",content:[{type:"media",attrs:{kind:"video",src}}]}};
 t.mock.method(globalThis,"fetch",async (input:RequestInfo|URL)=>{
   const select=new URL(String(input)).searchParams.get("select");
   return Response.json(select?.startsWith("src:")?[{src}]:[story]);
 });
 const path="/archivo/"+id+"/2/0";
 const html=await(await visit("/articulo/arbol-script-"+id)).text();
 assert.ok(html.includes(path));
 assert.ok(!html.includes(src));
 const range=(Range:string)=>worker.fetch(new Request("https://example.org"+path,{headers:{Range}}),env,{});
 const bytes=await range("bytes=2-4");
 assert.equal(bytes.status,206);assert.equal(bytes.headers.get("Content-Range"),"bytes 2-4/6");
 assert.equal(await bytes.text(),"cde");
 assert.equal((await range("bytes=9-")).status,416);
 assert.equal((await visit("/archivo/"+id+"/2/../../bad")).status,404);
});

test("Un enlace histórico no pide el cuerpo, las fotos ni la lista de notas",async t=>{
 const fields:string[]=[];
 t.mock.method(globalThis,"fetch",async (url:string)=>{
    fields.push(new URL(url).searchParams.get("select")??"");
    return Response.json([{id,title:"Crónica",name:"Ana"}]);
 });
 assert.equal((await visit("/articulo/"+id)).headers.get("location"),"https://example.org/articulo/cronica-"+id);
 assert.equal((await visit("/autor/"+id+"?seccion=historia&pagina=2")).headers.get("location"),"https://example.org/autor/ana-"+id+"?seccion=historia&pagina=2");
 assert.deepEqual(fields,["id,title","id,name"]);
});
