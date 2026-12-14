import {fileRoute,detach,binary,partial} from "./media.js";
import project from "../../components/local/project.json";
import {sections} from "../../lib/catalog";
const fields="revision,id,author_name,author_id,is_admin,likes,category,topic,title,summary,published_at";
const esc=s=>String(s??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
const json=x=>JSON.stringify(x).replaceAll("<","\\u003c");
const slug=s=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").slice(0,65).replace(/^-|-$/g,"")||"post";
const article=r=>"/articulo/"+slug(r.title)+"-"+r.id;
const author=r=>"/autor/"+slug(r.name)+"-"+r.id;
const link=(path,text)=>'<a href="'+esc(path)+'">'+esc(text)+'</a>';
const missing=()=>new Response("Página no disponible",{status:404,headers:{"X-Robots-Tag":"noindex"}});
async function read(params,table="post_reader"){
 const result=await fetch(project.url+"/rest/v1/"+table+"?"+new URLSearchParams(params),{headers:{apikey:project.publishableKey},signal:AbortSignal.timeout(7000)});
 if(!result.ok)throw Error("Origen no disponible");
 return result.json();
}
function body(node,level=0){
 if(!node||level>40)return "";
 if(node.type==="text")return esc(node.text);
 const tag=({paragraph:"p",heading:"h2",blockquote:"blockquote"})[node.type];
 const inner=Array.isArray(node.content)?node.content.map(n=>body(n,level+1)).join(""):"";
 return ["p","h2","blockquote"].includes(tag)?"<"+tag+">"+inner+"</"+tag+">":inner;
}
async function sitemap(origin){
 const paths=["/",...sections.map(s=>"/categoria/"+s.slug)];
 const creators=new Set();
 for(let offset=0;offset<40000;offset+=1000){
  const rows=await read({select:"id,title,author_id,author_name",order:"id",offset,limit:1000});
  for(const row of rows){
   paths.push(article(row));
   creators.add(author({id:row.author_id,name:row.author_name}));
  }
  if(rows.length<1000)break;
 }
 const xml=[...paths,...creators].slice(0,50000).map(path=>"<url><loc>"+esc(origin+path)+"</loc></url>").join("");
 return new Response('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+xml+'</urlset>',{headers:{"Content-Type":"application/xml; charset=UTF-8","Cache-Control":"public,max-age=60"}});
}
function temporary(target){
 return new Response(null,{status:302,headers:{Location:target,"Cache-Control":"public,max-age=0,s-maxage=30"}});
}
async function readArticle(id){
 // Editors prior to this release only write the full portable document.
 const rows=await read({select:fields+",body:body->web,thumbnail:body->>thumbnail",id:"eq."+id});
 if(rows[0]&&!rows[0].body?.content)return read({select:fields+",body",id:"eq."+id});
 return rows;
}
async function render(url,env){
 const {pathname:path,searchParams:q,origin}=url;
 if(path==="/sitemap.xml")return sitemap(origin);
 const file=path.match(fileRoute);
 if(file){
   const [,id,revision,indexes]=file;
   const field=indexes.split(".").map(n=>"->content->"+n).join("");
   const [row]=await read({select:"src:body"+field+"->attrs->>src",id:"eq."+id,revision:"eq."+revision});
   return binary(row?.src)??missing();
 }
 const cover=path.match(/^\/portada\/([a-f0-9-]{36})$/);
 if(cover){
   const [row]=await read({select:"thumbnail:body->>thumbnail",id:"eq."+cover[1],...(q.has("v")?{revision:"eq."+q.get("v")}:{})});
   return row?.thumbnail?.startsWith("data:image/")?binary(row.thumbnail)??missing():missing();
 }
 const match=path.match(/^\/(articulo|autor)\/(?:[a-z0-9-]+-)?([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})\/?$/i);
 const cat=path.startsWith("/categoria/")?path.slice(11):q.get("seccion");
 const section=sections.find(s=>s.slug===cat);
 if((path!=="/"&&!match&&!path.startsWith("/categoria/"))||(cat&&!section)||(path.startsWith("/categoria/")&&!section))return missing();
 const page=Number(q.get("pagina")||1);
 if(!Number.isInteger(page)||page<1||page>=100000)return missing();
 const single=match?.[1]==="articulo",profile=match?.[1]==="autor",id=match?.[2];
 const listing=(path)=>{
   const link=new URL(path,origin);
   if(profile&&cat)link.searchParams.set("seccion",cat);
   if(page>1)link.searchParams.set("pagina",String(page));
   return link.href;
 };
 if(!match&&cat&&path==="/")return temporary(listing("/categoria/"+cat));
 if(match&&path.replace(/\/$/,"")==="/"+match[1]+"/"+id){
   const [record]=await read({select:single?"id,title":"id,name",id:"eq."+id},single?"post_reader":"post_profiles");
   if(!record)return missing();
   return temporary(single?origin+article(record):listing(author(record)));
 }
 const filters={select:fields+",thumbnail:body->>thumbnail",order:"published_at.desc,id.desc",limit:21,offset:(page-1)*20};
 if(cat)filters.category="eq."+cat;
 if(profile)filters.author_id="eq."+id;
 const [rows,ranked,profiles]=await Promise.all([
   single?readArticle(id):read(filters),
   !match&&page===1?read({...filters,order:"likes.desc,published_at.desc,id.desc",limit:4}):[]
 ,profile?read({select:"id,name,bio,avatar,is_admin",id:"eq."+id},"post_profiles"):[]
 ]);
 const creator=profiles[0]??null;
 if(profile&&!creator)return missing();
 if(!rows.length&&(single||page>1))return missing();
 const r=rows[0];
 const base=single?article(r):profile?author(creator):cat?"/categoria/"+cat:"/";
 const canonical=new URL(base,origin);
 if(profile&&cat)canonical.searchParams.set("seccion",cat);
 if(!single&&page>1)canonical.searchParams.set("pagina",page);
 if(path!==base||(!match&&q.has("seccion")))return temporary(canonical.href);
 const name=single?r.title:creator?.name||section?.name||"Argentina Post";
 const title=name+(page>1?" · Página "+page:"")+(base==="/"?"":" · Argentina Post");
 const desc=single?r.summary:creator?.bio||"Leé y publicá artículos en "+name+". Gratis, sin suscripción y de código abierto.";
 const data={"@context":"https://schema.org","@type":single?"Article":profile?"Person":cat?"CollectionPage":"WebSite",name,url:canonical.href,description:desc};
 let main="<h1>"+esc(name)+"</h1><p>"+esc(desc)+"</p>";
 if(single){
  const person=author({name:r.author_name,id:r.author_id});
  Object.assign(data,{headline:name,author:{"@type":"Person",name:r.author_name,url:origin+person},datePublished:r.published_at});
  main+=link(person,r.author_name)+body(r.body);
 }else{
  main+=rows.slice(0,20).map(row=>"<article><h2>"+link(article(row),row.title)+"</h2><p>"+esc(row.summary)+"</p></article>").join("");
  if(rows.length>20){const next=new URL(canonical);next.searchParams.set("pagina",page+1);main+=link(next.href,"Página siguiente")}
 }
 const image=single&&(r.thumbnail||r.body?.thumbnail)?origin+"/portada/"+id+"?v="+r.revision:null;
 if(image)data.image=image;
 if(single)detach(r);
 for(const row of [...rows,...ranked]){
   if(row.thumbnail)row.thumbnail="/portada/"+row.id+"?v="+row.revision;
 }
 const verify=(key,name)=>typeof key==="string"&&/^[A-Za-z0-9_-]+$/.test(key)?'<meta name="'+name+'" content="'+key+'">':"";
 const verification=verify(env.GOOGLE_SITE_VERIFICATION,"google-site-verification")+verify(env.BING_SITE_VERIFICATION,"msvalidate.01");
 const crumbs={"@context":"https://schema.org","@type":"BreadcrumbList",itemListElement:[{name:"Argentina Post",item:origin+"/"},...(single&&sections.some(s=>s.slug===r.category)?[{name:sections.find(s=>s.slug===r.category).name,item:origin+"/categoria/"+r.category}]:[]),{name,item:canonical.href}].map((entry,i)=>({...entry,"@type":"ListItem",position:i+1}))};
 const extra=base==="/"?{"@context":"https://schema.org","@type":"Organization",name:"Argentina Post",url:origin+"/",logo:origin+"/editor/icon-512.png"}:crumbs;
 const meta=Object.entries({...(image?{"og:image":image}:{}),"og:title":title,"og:description":desc,"og:url":canonical.href,"og:type":single?"article":"website","og:site_name":"Argentina Post"}).map(([k,v])=>'<meta property="'+k+'" content="'+esc(v)+'">').join("");
 const head=verification+'<title>'+esc(title)+'</title><link rel="canonical" href="'+esc(canonical.href)+'"><meta name="description" content="'+esc(desc)+'"><meta name="twitter:card" content="summary">'+meta+'<script type="application/ld+json">'+json([data,extra])+'</script>';
 const shell=await env.ASSETS.fetch(new URL("/",origin).href);
 const opening=ranked.map(row=>rows.some(x=>x.id===row.id)?row.id:row);
 const seed='<script id="edition" type="application/json">'+json({rows,opening,creator})+'</script>';
 const html=(await shell.text()).replace("<title>Argentina Post</title>",()=>head).replace('<div id="root"></div>',()=>seed+'<div id="root"><nav>'+sections.map(s=>link("/categoria/"+s.slug,s.name)).join(" ")+'</nav><main>'+main+'</main></div>').replace(/<noscript>.*?<\/noscript>/,"");
 return new Response(html,{headers:{"Content-Type":"text/html; charset=UTF-8","Cache-Control":"public,max-age=0,s-maxage=30,must-revalidate","X-Content-Type-Options":"nosniff"}});
}
export default {
 async fetch(request,env,ctx){
  const url=new URL(request.url),path=url.pathname;
  if(path==="/robots.txt")return new Response("User-agent: *\nAllow: /\nSitemap: "+url.origin+"/sitemap.xml\n");
  if(/^\/ap-[0-9a-f]{20}\.(js|woff2|png)$/.test(path)){
    const asset=await env.ASSETS.fetch(request);
    if(asset.status!==200)return asset;
    const result=new Response(asset.body,asset);
    result.headers.set("Cache-Control","public,max-age=31536000,immutable");
    return result;
  }
  if(!/^\/(?:$|archivo\/|portada\/|articulo\/|autor\/|categoria\/|sitemap\.xml$)/.test(path))return env.ASSETS.fetch(request);
  if(!["GET","HEAD"].includes(request.method))return new Response(null,{status:405});
  try{
   const cache=globalThis.caches?.default;
   const hit=await cache?.match(url.href);
   const range=path.startsWith("/archivo/")?request.headers.get("Range"):null;
   if(hit)return partial(hit,range);
   const response=await render(url,env);
   if(cache&&(response.status===200||response.status===302))ctx.waitUntil(cache.put(url.href,response.clone()));
   return partial(response,range);
  }catch{
   return new Response("Edición temporalmente no disponible. Volvé a intentar en unos segundos.",{status:503,headers:{"Retry-After":"30","Cache-Control":"no-store"}});
  }
 }
};
