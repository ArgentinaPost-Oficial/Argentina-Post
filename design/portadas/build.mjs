import { readFile } from "node:fs/promises";
import sharp from "sharp";

const concepts = [
  ["salmon","Papel salmón","Editorial"],
  ["observatorio","Observatorio","Editorial"],
  ["bloque","Bloque","Bold minimalist"],
  ["azul","Azul pleno","Bold minimalist"],
  ["fotocopia","Fotocopia","Underground"],
  ["pared","Pared pegada","Underground"],
];
const stories = [
  ["La ciudad que se mira en el río","Arquitectura","e9914111-60df-54de-86d6-d35cdeae9f62","madero"],
  ["El teatro que aprendió a ser librería","Literatura","e5fd6295-16fe-57f6-b79b-3518270f0807","libreria"],
  ["La noche se observa desde San Juan","Astronomía","ece6af64-936c-5353-8f7e-efeba232d4de","leoncito"],
  ["Cómo seguir el recorrido de un proyecto de ley","Instituciones","343c4dd0-35b3-577c-977e-f12352ed2988","congreso"],
  ["Qué vemos cuando miramos un glaciar","Ciencias exactas","18fa98d2-e979-5709-a8d3-00cd1e4b4abb","glaciar"],
  ["El ritual de volver a una sala de cine","Cine","486d528c-373c-5377-bbc6-3b6bc6314ef8","cine"],
  ["Los caminos que atraviesan la Quebrada","Geopolítica","9f013b90-9890-5c83-a938-9958f14ee97f","quebrada"],
  ["La economía que cabe en un contenedor","Economía","1815d5d4-3eb1-535c-8318-628934b30db0","puerto"],
  ["Escuchar la arquitectura del Teatro Colón","Artes","14e26abe-d55c-57c8-9c45-23f5dd87ac6e","colon"],
  ["Una ciudad escrita en las fachadas","Historia","7ccd4738-381b-5c66-925c-5f40babfec87","barolo"],
  ["El mapa del subte como aula abierta","Educación","3c805749-6960-5ad0-8215-7505e44b2db3","universidad"],
  ["Una caminata por la memoria de la avenida de Mayo","Patrimonio","b208a000-643b-5f6d-b570-7c310a744b84","avenida"],
];
const base="/disenos/portadas";
const esc=s=>s.replaceAll("&","&amp;").replaceAll('"',"&quot;").replaceAll("<","&lt;");
export async function gallery(){
  const assets={};
  const root="disenos/portadas/";
  const metadata=JSON.parse(await readFile("lib/photos.json","utf8"));
  const photo=(i)=>`<div class="photo"><img ${i>3?'loading="lazy"':''} src="${base}/${stories[i][3]}.webp" alt="${esc(metadata[stories[i][3]].title)}"></div>`;
  const title=(i,level)=>`<h${level}><a href="/articulo/${stories[i][2]}">${stories[i][0]}</a></h${level}>`;
  const topic=i=>`<p class="topic">${stories[i][1]}</p>`;
  const feature=`<article class="lead">${topic(0)}${title(0,2)}<p class="deck">Entre los galpones de ladrillo y las torres de vidrio, un paseo por los diques de Puerto Madero revela cómo Buenos Aires fue cambiando su relación con la costa.</p><a class="read" href="/articulo/${stories[0][2]}">Leer la nota <span>↗</span></a></article>`;
  const picture=i=>`<a href="/articulo/${stories[i][2]}" aria-label="${stories[i][0]}">${photo(i)}</a>`;
  const hero=`<article class="hero">${picture(1)}<div class="hero-copy">${topic(1)}${title(1,2)}</div></article>`;
  const side=`<aside><h2 class="rule-title">Selección del editor</h2>${[2,3].map(i=>`<article>${i===2?picture(i):""}${topic(i)}${title(i,3)}</article>`).join("")}</aside>`;
  const news=stories.slice(4).map((s,j)=>`<article>${picture(j+4)}${topic(j+4)}${title(j+4,3)}</article>`).join("");
  const credits=stories.filter((_,i)=>i!==0&&i!==3).map(s=>{const m=metadata[s[3]];return `<li><a href="${m.source}">${esc(m.title)}</a> · ${esc(m.author)} · <a href="${m.licenseUrl}">${m.license}</a></li>`}).join("");
  const nav=[["Portada",""],["Educación","educacion"],["Economía","economia-y-finanzas"],["Literatura","literatura"],["Ciencias","ciencias-exactas"],["Cine y series","cine-y-series"],["Cultura","cultura-general"],["Política","politica"],["Geopolítica","geopolitica"],["Historia","historia"]];
  const fontFiles=[["barlow-condensed",800],["dm-sans",800],["crimson-text",600],["ibm-plex-mono",400]];
  for (const [f,w] of fontFiles){
    const path=`node_modules/@fontsource/${f}/`;
    assets[root+f+".woff2"]=await readFile(path+`files/${f}-latin-${w}-normal.woff2`);
    assets[root+f+"-license.txt"]=await readFile(path+"LICENSE");
  }
  assets[root+"grano.png"]=await readFile("design/portadas/grano.png");
  assets[root+"portadas.css"]=await readFile("design/portadas/portadas.css");
  await Promise.all(stories.map(async(s,i)=>{
    if(i===0||i===3)return;
    assets[root+s[3]+".webp"]=await sharp("public/edicion/"+s[3]+".webp").resize({width:i===1?1100:480,withoutEnlargement:true}).webp({quality:76}).toBuffer();
  }));
  for(const [i,[slug,name,family]] of concepts.entries()){
    const href=j=>base+"/"+concepts[(j+6)%6][0]+"/";
    assets[root+(i===0?"":slug+"/")+"index.html"]=Buffer.from(`<!doctype html><html lang="es-AR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${name} · Portadas de Argentina Post</title><link rel="stylesheet" href="${base}/portadas.css"></head><body class="${slug}">
      <nav class="compare" aria-label="Comparar diseños"><div><a class="all" href="/disenos/portadas/">Ver las seis</a><label><small>${family}</small><select aria-label="Elegir diseño" onchange="location.href=this.value">${concepts.map(([s,n,f],j)=>`<option value="${href(j)}" ${i===j?"selected":""}>${n} · ${f}</option>`).join("")}</select></label><a href="${href(i-1)}" aria-label="Diseño anterior">←</a><a href="${href(i+1)}" aria-label="Diseño siguiente">→</a></div></nav>
      <main><header><div class="mast"><time datetime="2026-12-08">Martes<br>8 diciembre 2026</time><h1>Argentina<span>Post</span></h1><a class="write" href="/editor/">Abrir editor ↗</a></div><nav class="sections" aria-label="Secciones">${nav.map(([n,s])=>`<a href="${s?"/?seccion="+s:"/"}">${n}</a>`).join("")}</nav></header>
      <section class="opening" aria-label="Apertura de la edición">${feature}${hero}${side}</section>
      <section class="news"><h2 class="rule-title">Noticias principales</h2><div class="grid">${news}</div></section>
      <footer><a href="/">Argentina Post ↗</a><details><summary>Créditos de las fotografías</summary><ul>${credits}</ul><p>Imágenes redimensionadas. Los tratamientos gráficos varían según la propuesta.</p></details></footer></main></body></html>`);
  }
  assets[root+"salmon/index.html"]=assets[root+"index.html"];
  const groups = [];
  for (const family of new Set(concepts.map(c=>c[2]))) {
    const links = [];
    for (const [slug,name] of concepts.filter(c=>c[2]===family)) {
      assets[root+"vista-"+slug+".webp"]=await readFile("design/portadas/"+slug+".webp");
      links.push(`<a class="preview" href="${base}/${slug}/"><img width="700" height="438" src="${base}/vista-${slug}.webp" alt="Vista previa de ${name}"><strong>${name}<span aria-hidden="true">↗</span></strong></a>`);
    }
    groups.push(`<section><h2>${family}</h2><div>${links.join("")}</div></section>`);
  }
  assets[root+"index.html"]=Buffer.from(`<!doctype html><html lang="es-AR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Seis portadas · Argentina Post</title><link rel="stylesheet" href="${base}/portadas.css"></head><body class="overview"><main><header><p>Argentina Post</p><h1>Diseños de portada</h1></header>${groups.join("")}</main></body></html>`);
  return assets;
}
