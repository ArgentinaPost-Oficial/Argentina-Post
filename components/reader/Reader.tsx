import {Discussion, Share} from "./Discussion";
import {isPortableImage} from "@/lib/portableImage";
import { useEffect, useState } from "react";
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
}
const fields = "id,author_name,author_id,is_admin,likes,category,topic,title,summary,published_at";
const pageSize = 20;
const source = "https://github.com/ArgentinaPost-Oficial/Argentina-Post";
const route = location.pathname.replace(/\/$/, "");
const articleId = route.match(/^\/articulo\/([^/]+)$/)?.[1];
const authorId = route.match(/^\/autor\/([^/]+)$/)?.[1];
const category = new URLSearchParams(location.search).get("seccion") || "";
const pageParam = Number(new URLSearchParams(location.search).get("pagina") || 1);
const page = Number.isSafeInteger(pageParam) && pageParam > 0 && pageParam < 100000 ? pageParam : 1;
const invalidRoute = route ? !uuidPattern.test(articleId || authorId || "") : !!category && !section(category);
const articleUrl = (id: string) => "/articulo/" + id;
function frontUrl(slug: string, n = 1, creator?:string) {
  const query = new URLSearchParams();
  if (slug) query.set("seccion", slug);
  if (n > 1) query.set("pagina", String(n));
  const path = creator ? "/autor/"+creator : "/";
  return query.size ? path+"?" + query : path;
}
function Byline({ story }: { story: Story }) {
  return <p className="reader-byline">Por <a href={"/autor/"+story.author_id}><strong>{story.author_name}</strong></a> {story.is_admin && <Official/>}<span aria-hidden="true"> · </span>
    <time dateTime={story.published_at}>{localDate(story.published_at)}</time></p>;
}
function StoryCard({ story, creatorPage }: { story: Story; creatorPage: boolean }) {
  const Heading = creatorPage ? "h3" : "h2";
  return <article className="reader-card">
    {isPortableImage(story.thumbnail)&&<a className="story-photo" href={articleUrl(story.id)} aria-label={story.title}><img loading="lazy" alt="" src={story.thumbnail}/></a>}
    <p className="reader-topic">
      <a className="reader-kicker" href={frontUrl(story.category)}>{section(story.category)?.name || story.category}</a> · {story.topic}
    </p>
    <Heading><a href={articleUrl(story.id)}>{story.title}</a></Heading>
    <p className="reader-summary">{story.summary}</p>
    {creatorPage ? <time className="reader-byline" dateTime={story.published_at}>{localDate(story.published_at)}</time> : <Byline story={story} />}
    <Like id={story.id} count={story.likes} />
  </article>;
}
function Reader() {
  const [stories, setStories] = useState<Story[] | null>(null);
  const [creator,setCreator]=useState<Creator|null>(null);
  const [featured,setFeatured]=useState<Story[]>([]);
  const [failed, setFailed] = useState(false);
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
        if(authorId) {
          const profile=await fetch(project.url+"/rest/v1/post_profiles?id=eq."+authorId+"&select=id,name,bio,avatar,is_admin",{
            headers:{apikey:project.publishableKey}, signal:controller.signal, cache:"no-store"});
          if(!profile.ok)throw Error();
          const [found]=await profile.json();setCreator(found||null);
          if(!found){setStories([]);return;}
          document.title=found.name+" · Argentina Post";
        }
        async function readStories(query: URLSearchParams): Promise<Story[]> {
          const response = await fetch(project.url + "/rest/v1/post_reader?" + query, {
            headers: { apikey: project.publishableKey }, signal: controller.signal, cache: "no-store",
          });
          if (!response.ok) throw Error();
          return response.json();
        }
        const ranked = new URLSearchParams(params);
        ranked.set("order", "likes.desc,published_at.desc,id.desc");
        ranked.set("limit", "4");
        const [rows, opening] = await Promise.all([
          readStories(params),
          !articleId && !authorId && page === 1 ? readStories(ranked) : Promise.resolve([]),
        ]);
        if (articleId && rows[0]) rows[0].body = normalizeBody(rows[0].body, true);
        setFeatured(opening);setStories(rows);
        if(!articleId){
          const missing=[...new Set([...opening,...rows].filter(n=>n.thumbnail==null).map(n=>n.id))];
          if(missing.length)void Promise.all([0,1].map(async i=>{
            const path="body->content->"+i+"->attrs->>";
            const q=new URLSearchParams({select:"id,src:"+path+"src",id:"in.("+missing.join(",")+")",[path+"kind"]:"eq.image"});
            const r=await fetch(project.url+"/rest/v1/post_reader?"+q,{headers:{apikey:project.publishableKey},signal:controller.signal});
            return r.ok?await r.json():[];
          })).then(groups=>{
            const covers=new Map<string,string>();for(const row of groups.flat())if(isPortableImage(row.src)&&!covers.has(row.id))covers.set(row.id,row.src);
            const apply=(list:Story[])=>list.map(n=>covers.has(n.id)?{...n,thumbnail:covers.get(n.id)}:n);
            setFeatured(apply(opening));setStories(apply(rows));
          }).catch(()=>{});
        }
        if(!authorId) document.title = [articleId ? rows[0]?.title || "Nota no disponible" : section(category)?.name || "Portada", "Argentina Post"].join(" · ");
      } catch { if (!controller.signal.aborted) setFailed(true); }
    }
    void load();
    return () => controller.abort();
  }, []);
  const LatestHeading = featured.length ? "h2" : "h1";
  const single = articleId && stories?.[0];
  return <>
    <header className="reader-mast">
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
          
          <Body doc={single.body} /><Discussion id={single.id}/></article><aside className="mesa-card"><h2>Ficha de la nota</h2><Byline story={single}/><p className="reader-time">{readingTime(single.body)} min de lectura</p><Like id={single.id} count={single.likes}/><Share title={single.title}/><a className="reader-back" href="/">Volver a la portada</a>
        </aside></div> : <>
          {featured.length>0 && <section aria-labelledby="popular-title">
            <h1 className="reader-section" id="popular-title">Más Me gusta{category && " en "+section(category)?.name}</h1>
            <div className="pared-opening">
              <div className="opening-lead"><StoryCard story={featured[0]} creatorPage={false}/></div>
              {featured[1] && <div className="opening-photo"><StoryCard story={featured[1]} creatorPage={false}/></div>}
              {featured.length>2 && <aside className="opening-rail"><h2>Para seguir leyendo</h2>{featured.slice(2).map(n=><StoryCard key={n.id} story={n} creatorPage={false}/>)}</aside>}
            </div>
          </section>}
          {creator && <header className="reader-creator">
            <div className="reader-creator-portrait"><CreatorPicture name={creator.name} avatar={creator.avatar} size={112} /></div>
            <div className="reader-creator-identity">
              <h1>{creator.name}</h1>
              {creator.is_admin && <Official />}
              {creator.bio && <p className="reader-creator-bio">{creator.bio}</p>}
            </div>
          </header>}
          <section className={creator ? "reader-creator-stories" : undefined} aria-labelledby="reader-stories-title">
            {creator ? <h2 id="reader-stories-title">Publicaciones</h2> :
              <LatestHeading className="reader-section" id="reader-stories-title">Últimas publicaciones{category && " en "+section(category)?.name}</LatestHeading>}
            {stories.length === 0 && featured.length===0 && <p className="reader-empty">{creator && page === 1 && !category ?
              "Este autor todavía no publicó artículos." : "Todavía no hay publicaciones en esta página."}</p>}
            <div className={creator ? "reader-creator-grid mesa-grid" : "mesa-grid"}>
              {stories.slice(0, pageSize).map(story => <StoryCard key={story.id} story={story} creatorPage={!!creator} />)}
            </div>
            {(page > 1 || stories.length > pageSize) && <nav className="reader-pages" aria-label="Páginas de publicaciones">
              {page > 1 && <a href={frontUrl(category, page - 1, authorId)}>Página anterior</a>}
              {stories.length > pageSize && <a href={frontUrl(category, page + 1, authorId)}>Página siguiente</a>}
            </nav>}
          </section>
        </>}
    </main>
    <footer className="reader-footer"><a href="/">Argentina Post</a><a href={source}>Código fuente</a></footer>
  </>;
}
createRoot(document.getElementById("root")!).render(<Reader />);
