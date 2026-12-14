import {CreatorStats} from "../CreatorStats";
import {ThemeSwitch} from "../local/ThemeSwitch";
import {Discussion, Share} from "./Discussion";
import {isPortableImage} from "@/lib/portableImage";
import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Body } from "@/components/Body";
import { sections, section, localDate, uuidPattern } from "@/lib/catalog";
import { normalizeBody, readingTime, type DocNode } from "@/lib/document";
import project from "@/components/local/project.json";

import { type Creator, CreatorPicture, Official } from "@/components/CreatorIdentity";
import { Like } from "./Like";

interface Story {
  author_id:string;
  is_admin:boolean;
  likes:number;
  id: string;
  author_name: string;
  category: string;
  topic: string;
  title: string;
  summary: string;
  published_at: string;
  body?: DocNode;
  thumbnail?:string;
  revision:number;
}
const fields = "revision,id,author_name,author_id,is_admin,likes,category,topic,title,summary,published_at";
const pageSize = 20;
const source = "https://github.com/ArgentinaPost-Oficial/Argentina-Post";
const pathCategory=location.pathname.match(/^\/categoria\/([^/]+)$/)?.[1];
const route = pathCategory?"":location.pathname.replace(/\/$/, "");
const articleId = route.match(/^\/articulo\/([^/]+)$/)?.[1]?.slice(-36);
const authorId = route.match(/^\/autor\/([^/]+)$/)?.[1]?.slice(-36);
const category = pathCategory || new URLSearchParams(location.search).get("seccion") || "";
const pageParam = Number(new URLSearchParams(location.search).get("pagina") || 1);
const page = Number.isSafeInteger(pageParam) && pageParam > 0 && pageParam < 100000 ? pageParam : 1;
const invalidRoute = route ? !uuidPattern.test(articleId || authorId || "") : !!category && !section(category);
const edition=document.getElementById("edition");
const pretty=(value:string)=>value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").slice(0,65).replace(/^-|-$/g,"")||"post";
const articleUrl = (story:Story) => "/articulo/" + (edition?pretty(story.title)+"-":"")+story.id;
function initialEdition(){
  if(!edition?.textContent)return null;
  try{
    const seed=JSON.parse(edition.textContent) as {rows:Story[];opening:(Story|string)[];creator:Creator|null};
    const {rows}=seed;
    const opening=seed.opening.map(item=>typeof item==="string"?rows.find(x=>x.id===item)!:item);
    if(articleId&&rows[0])rows[0].body=normalizeBody(rows[0].body,true);
    return {creator:seed.creator,opening,rows:rows.slice(0,pageSize),more:rows.length>pageSize};
  }catch{return null}
}
const initial=initialEdition();
edition?.remove();
function frontUrl(slug: string, n = 1, creator?:string) {
  const query = new URLSearchParams();
  if (slug&&(!edition||creator)) query.set("seccion", slug);
  if (n > 1) query.set("pagina", String(n));
  const path = creator ? "/autor/"+creator : slug&&edition?"/categoria/"+slug:"/";
  return query.size ? path+"?" + query : path;
}
function Byline({ story }: { story: Story }) {
  return <p className="reader-byline">Por <a href={"/autor/"+(edition?pretty(story.author_name)+"-":"")+story.author_id}><strong>{story.author_name}</strong></a> {story.is_admin && <Official/>}<span aria-hidden="true"> · </span>
    <time dateTime={story.published_at}>{localDate(story.published_at)}</time></p>;
}
async function readStories(query: URLSearchParams, signal?:AbortSignal): Promise<Story[]> {
  const response = await fetch(project.url + "/rest/v1/post_reader?" + query, {
    headers: { apikey: project.publishableKey }, signal, cache: "no-store",
  });
  if (!response.ok) throw Error();
  return response.json();
}
async function missingCovers(rows:Story[],signal?:AbortSignal) {
  const ids=[...new Set(rows.filter(n=>n.thumbnail==null).map(n=>n.id))];
  const result=new Map<string,string>();
  if(!ids.length)return result;
  const groups=await Promise.all([0,1].map(async index=>{
    const path="body->content->"+index+"->attrs->>";
    const query=new URLSearchParams({select:"id,src:"+path+"src",id:"in.("+ids.join(",")+")",[path+"kind"]:"eq.image"});
    const response=await fetch(project.url+"/rest/v1/post_reader?"+query,{headers:{apikey:project.publishableKey},signal});
    return response.ok?await response.json():[];
  }));
  for(const row of groups.flat())if(isPortableImage(row.src)&&!result.has(row.id))result.set(row.id,row.src);
  return result;
}
function StoryCard({ story, creatorPage, priority=false }: { story: Story; creatorPage: boolean; priority?:boolean }) {
  const photo=story.thumbnail==="/portada/"+story.id+"?v="+story.revision||isPortableImage(story.thumbnail) ? story.thumbnail : "";
  const Heading = creatorPage ? "h3" : "h2";
  return <article className="reader-card">
    {photo&&<a className="story-photo" href={articleUrl(story)} aria-label={story.title}><img loading={priority?"eager":"lazy"} fetchPriority={priority?"high":"auto"} decoding="async" alt="" src={photo}/></a>}
    <p className="reader-topic">
      <a className="reader-kicker" href={frontUrl(story.category)}>{section(story.category)?.name || story.category}</a> · {story.topic}
    </p>
    <Heading><a href={articleUrl(story)}>{story.title}</a></Heading>
    <p className="reader-summary">{story.summary}</p>
    {creatorPage ? <time className="reader-byline" dateTime={story.published_at}>{localDate(story.published_at)}</time> : <Byline story={story} />}
    <Like id={story.id} count={story.likes} />
  </article>;
}
function Related({story}:{story:Story}){
  const [items,setItems]=useState<Story[]>([]);
  useEffect(()=>{
    const controller=new AbortController();
    const query=new URLSearchParams({select:fields+",thumbnail:body->>thumbnail",category:"eq."+story.category,id:"neq."+story.id,order:"likes.desc,published_at.desc,id.desc",limit:"8"});
    void readStories(query,controller.signal).then(rows=>{
      setItems(rows.sort((a,b)=>Number(b.topic===story.topic)-Number(a.topic===story.topic)).slice(0,3));
    }).catch(()=>{});
    return ()=>controller.abort();
  },[story.id,story.category,story.topic]);
  if(!items.length)return null;
  return <section className="continuation"><h2 className="reader-section">Más en {section(story.category)?.name}</h2>
    <div className="mesa-grid">{items.map(item=><StoryCard key={item.id} story={item} creatorPage={true}/>)}</div>
  </section>;
}
function Reader() {
  useEffect(()=>{
    if(!articleId)return;
    function progress(){
      const article=document.querySelector(".reader-article");
      if(!article)return;
      const rect=article.getBoundingClientRect();
      document.documentElement.style.setProperty("--read",String(Math.min(1,Math.max(0,-rect.top/Math.max(1,rect.height-innerHeight)))));
    }
    window.addEventListener("scroll",progress,{passive:true});
    return ()=>window.removeEventListener("scroll",progress);
  },[]);
  const [stories, setStories] = useState<Story[] | null>(initial?.rows??null);
  const [creator,setCreator]=useState<Creator|null>(initial?.creator??null);
  const [featured,setFeatured]=useState<Story[]>(initial?.opening??[]);
  const [failed, setFailed] = useState(false);
  const [hasMore,setHasMore]=useState(initial?.more??false);
  const [loadingMore,setLoadingMore]=useState(false);
  const [moreStatus,setMoreStatus]=useState("");
  const pending=useRef(false);
  async function hydrate(rows:Story[],signal?:AbortSignal){
    try {
      const found=await missingCovers(rows,signal);
      if(!found.size||signal?.aborted)return;
      const apply=(list:Story[])=>list.map(n=>found.has(n.id)?{...n,thumbnail:found.get(n.id)}:n);
      setFeatured(apply);
      setStories(list=>list && apply(list));
    } catch { /* Text remains readable when an older image is unavailable. */ }
  }
  async function loadMore(){
    const last=stories?.at(-1);
    if(!last||pending.current||!hasMore)return;
    pending.current=true;setLoadingMore(true);setMoreStatus("");
    try {
      const query=new URLSearchParams({
        select:fields+",thumbnail:body->>thumbnail",order:"published_at.desc,id.desc",limit:String(pageSize+1),
        or:"(published_at.lt."+last.published_at+",and(published_at.eq."+last.published_at+",id.lt."+last.id+"))",
      });
      if(category)query.set("category","eq."+category);
      if(authorId)query.set("author_id","eq."+authorId);
      const rows=await readStories(query);
      const added=rows.slice(0,pageSize);
      setStories(list=>[...(list||[]),...added]);
      setHasMore(rows.length>pageSize);
      setMoreStatus(added.length===1?"Se agregó una publicación.":"Se agregaron "+added.length+" publicaciones.");
      void hydrate(added);
    } catch {setMoreStatus("No se pudieron cargar las publicaciones. Podés volver a intentarlo.")}
    finally {pending.current=false;setLoadingMore(false)}
  }
  useEffect(() => {
    if (invalidRoute) return;
    const controller = new AbortController();
    async function load() {
      const params = new URLSearchParams({ select: articleId ? fields + ",body" : fields+",thumbnail:body->>thumbnail" });
      if (articleId) params.set("id", "eq." + articleId);
      else {
        if (category) params.set("category", "eq." + category);
        if(authorId) params.set("author_id","eq."+authorId);
        params.set("order", "published_at.desc,id.desc");
        params.set("offset", String((page - 1) * pageSize));
        params.set("limit", String(pageSize + 1));
      }
      try {
        if(initial){
          if(!articleId)void hydrate([...initial.opening,...initial.rows],controller.signal);
          return;
        }
        if(authorId) {
          const profile=await fetch(project.url+"/rest/v1/post_profiles?id=eq."+authorId+"&select=id,name,bio,avatar,is_admin",{
            headers:{apikey:project.publishableKey}, signal:controller.signal, cache:"no-store"});
          if(!profile.ok)throw Error();
          const [found]=await profile.json();setCreator(found||null);
          if(!found){setStories([]);return;}
          document.title=found.name+" · Argentina Post";
        }
        const ranked = new URLSearchParams(params);
        ranked.set("order", "likes.desc,published_at.desc,id.desc");
        ranked.set("limit", "4");
        const [rows, opening] = await Promise.all([
          readStories(params,controller.signal),
          !articleId && !authorId && page === 1 ? readStories(ranked,controller.signal) : Promise.resolve([]),
        ]);
        if (articleId && rows[0]) rows[0].body = normalizeBody(rows[0].body, true);
        setFeatured(opening);
        setHasMore(!articleId && rows.length>pageSize);
        const visible=rows.slice(0,pageSize);
        setStories(visible);
        if(!articleId)void hydrate([...opening,...visible],controller.signal);
        if(!authorId) document.title = [articleId ? rows[0]?.title || "Nota no disponible" : section(category)?.name || "Portada", "Argentina Post"].join(" · ");
      } catch { if (!controller.signal.aborted) setFailed(true); }
    }
    void load();
    return () => controller.abort();
  }, []);
  const LatestHeading = featured.length ? "h2" : "h1";
  const single = articleId && stories?.[0];
  return <>
    <header className="reader-mast"><ThemeSwitch/>
      <a href="/" aria-label="Argentina Post, portada" className="wordmark">Argentina<span>Post</span></a>
      <a className="reader-write" href="/editor/">Abrir editor</a>
    </header>
    <nav className="reader-nav" aria-label="Secciones">
      {[{ slug: "", name: "Portada" }, ...sections].map(s => <a key={s.slug} href={frontUrl(s.slug)}
        aria-current={(!route && s.slug === category) ? "page" : undefined}>{s.name}</a>)}
    </nav>
    <main className="reader-main">
      {invalidRoute || (authorId && stories && !creator) || (articleId && stories?.length === 0) ? <><h1>Página no disponible</h1><a href="/">Volver a la portada</a></>
        : failed ? <><h1>No se pudo cargar la edición</h1><button className="btn outline" onClick={() => location.reload()}>Reintentar</button></>
        : !stories ? <p role="status">Cargando publicaciones…</p>
        : single && single.body ? <div className="mesa-layout"><article className="reader-article mesa-sheet">
          <a className="reader-kicker" href={frontUrl(single.category)}>{section(single.category)?.name}</a> · {single.topic}
          <h1>{single.title}</h1><p className="reader-summary">{single.summary}</p>
          
          <div className="reading-progress" aria-hidden="true"/><Body doc={single.body} zoom /><Discussion id={single.id}/></article><aside className="mesa-card"><h2>Ficha de la nota</h2><Byline story={single}/><p className="reader-time">{readingTime(single.body)} min de lectura</p><Like id={single.id} count={single.likes}/><Share title={single.title}/><a className="reader-back" href="/">Volver a la portada</a>
        </aside></div> : <>
          {featured.length>0 && <section aria-labelledby="popular-title">
            <h1 className="reader-section" id="popular-title">Más Me gusta{category && " en "+section(category)?.name}</h1>
            <div className="pared-opening" data-count={featured.length}>
              <div className="opening-lead"><StoryCard story={featured[0]} creatorPage={false} priority={featured.length===1||featured.length===3}/></div>
              {featured[1] && <div className="opening-photo"><StoryCard story={featured[1]} creatorPage={false} priority={featured.length!==3}/></div>}
              {featured.length>2 && <aside className="opening-rail"><h2>Para seguir leyendo</h2>{featured.slice(2).map(n=><StoryCard key={n.id} story={n} creatorPage={false}/>)}</aside>}
            </div>
          </section>}
          {creator && <header className="reader-creator">
            <div className="reader-creator-portrait"><CreatorPicture name={creator.name} avatar={creator.avatar} size={112} /></div>
            <div className="reader-creator-identity">
              <h1>{creator.name}</h1>
              {creator.is_admin && <Official />}
              {creator.bio && <p className="reader-creator-bio">{creator.bio}</p>}
              <CreatorStats id={creator.id} publicPage/>
            </div>
          </header>}
          <section className={creator ? "reader-creator-stories" : undefined} aria-labelledby="reader-stories-title">
            {creator ? <h2 id="reader-stories-title">Publicaciones</h2> :
              <LatestHeading className="reader-section" id="reader-stories-title">Últimas publicaciones{category && " en "+section(category)?.name}</LatestHeading>}
            {stories.length === 0 && featured.length===0 && <p className="reader-empty">{creator && page === 1 && !category ?
              "Este autor todavía no publicó artículos." : "Todavía no hay publicaciones en esta página."}</p>}
            <div className={creator ? "reader-creator-grid mesa-grid" : "mesa-grid"}>
              {stories.map(story => <StoryCard key={story.id} story={story} creatorPage={!!creator} />)}
            </div>
            {(page > 1 || hasMore) && <nav className="reader-pages" aria-label="Páginas de publicaciones">
              {page > 1 && <a href={frontUrl(category, page - 1, authorId)}>Página anterior</a>}
              {hasMore && <a className="more-link" href={frontUrl(category,page+1,authorId)} onClick={e=>{if(!e.metaKey&&!e.ctrlKey){e.preventDefault();void loadMore()}}}>{loadingMore?"Cargando…":"Cargar más"}</a>}
            </nav>}
            <p className="load-message" role="status">{moreStatus}</p>
          </section>
        </>}
      {single&&<Related story={single}/>}
    </main>
    <footer className="reader-footer"><a href="/">Argentina Post</a><a href={source}>Código fuente</a></footer>
  </>;
}
createRoot(document.getElementById("root")!).render(<Reader />);
