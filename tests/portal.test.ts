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
