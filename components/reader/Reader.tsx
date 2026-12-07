import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Body } from "@/components/Body";
import { sections, section, localDate, uuidPattern } from "@/lib/catalog";
import { normalizeBody, readingTime, type DocNode } from "@/lib/document";
import project from "@/components/local/project.json";

interface Story {
  id: string;
  author_name: string;
  category: string;
  topic: string;
  title: string;
  summary: string;
  published_at: string;
  body?: DocNode;
}
const fields = "id,author_name,category,topic,title,summary,published_at";
const pageSize = 20;
const source = "https://github.com/ArgentinaPost-Oficial/Argentina-Post";
const route = location.pathname.replace(/\/$/, "");
const articleId = route.match(/^\/articulo\/([^/]+)$/)?.[1];
const category = new URLSearchParams(location.search).get("seccion") || "";
const pageParam = Number(new URLSearchParams(location.search).get("pagina") || 1);
const page = Number.isSafeInteger(pageParam) && pageParam > 0 && pageParam < 100000 ? pageParam : 1;
const invalidRoute = route ? !articleId || !uuidPattern.test(articleId) : !!category && !section(category);
const articleUrl = (id: string) => "/articulo/" + id;
function frontUrl(slug: string, n = 1) {
  const query = new URLSearchParams();
  if (slug) query.set("seccion", slug);
  if (n > 1) query.set("pagina", String(n));
  return query.size ? "/?" + query : "/";
}
function Byline({ story }: { story: Story }) {
  return <p className="reader-byline">Por <strong>{story.author_name}</strong><span aria-hidden="true"> · </span>
    <time dateTime={story.published_at}>{localDate(story.published_at)}</time></p>;
}
function Reader() {
  const [stories, setStories] = useState<Story[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (invalidRoute) return;
    const controller = new AbortController();
    async function load() {
      const params = new URLSearchParams({ select: articleId ? fields + ",body" : fields });
      if (articleId) params.set("id", "eq." + articleId);
      else {
        if (category) params.set("category", "eq." + category);
        params.set("order", "published_at.desc,id.desc");
        params.set("offset", String((page - 1) * pageSize));
        params.set("limit", String(pageSize + 1));
      }
      try {
        const res = await fetch(project.url + "/rest/v1/post_publications?" + params, {
          headers: { apikey: project.publishableKey }, signal: controller.signal, cache: "no-store",
        });
        if (!res.ok) throw Error();
        const rows: Story[] = await res.json();
        if (articleId && rows[0]) rows[0].body = normalizeBody(rows[0].body);
        setStories(rows);
        document.title = [articleId ? rows[0]?.title || "Nota no disponible" : section(category)?.name || "Portada", "Argentina Post"].join(" · ");
      } catch { if (!controller.signal.aborted) setFailed(true); }
    }
    void load();
    return () => controller.abort();
  }, []);
  const single = articleId && stories?.[0];
  return <>
    <header className="reader-mast">
      <a href="/" aria-label="Argentina Post, portada" className="wordmark">Argentina<span>Post</span></a>
      <a className="reader-write" href={source + "/raw/refs/heads/main/public/descargas/editor-local.zip"}>Descargar editor</a>
    </header>
    <nav className="reader-nav" aria-label="Secciones">
      {[{ slug: "", name: "Portada" }, ...sections].map(s => <a key={s.slug} href={frontUrl(s.slug)}
        aria-current={(!route && s.slug === category) ? "page" : undefined}>{s.name}</a>)}
    </nav>
    <main className="reader-main">
      {invalidRoute || (articleId && stories?.length === 0) ? <><h1>Página no disponible</h1><a href="/">Volver a la portada</a></>
        : failed ? <><h1>No se pudo cargar la edición</h1><button className="btn outline" onClick={() => location.reload()}>Reintentar</button></>
        : !stories ? <p role="status">Cargando publicaciones…</p>
        : single && single.body ? <article className="reader-article">
          <a className="reader-kicker" href={frontUrl(single.category)}>{section(single.category)?.name}</a> · {single.topic}
          <h1>{single.title}</h1><p className="reader-summary">{single.summary}</p>
          <Byline story={single} /><p className="reader-time">{readingTime(single.body)} min de lectura</p>
          <Body doc={single.body} /><a className="reader-back" href="/">Volver a la portada</a>
        </article> : <>
          <h1 className="reader-section">{section(category)?.name || "Últimas publicaciones"}</h1>
          {stories.length === 0 && <p>Todavía no hay publicaciones en esta página.</p>}
          {stories.slice(0, pageSize).map(s => <article key={s.id} className="reader-card">
            <a className="reader-kicker" href={frontUrl(s.category)}>{section(s.category)?.name || s.category}</a> · {s.topic}
            <h2><a href={articleUrl(s.id)}>{s.title}</a></h2><p className="reader-summary">{s.summary}</p><Byline story={s} />
          </article>)}
          <div className="reader-pages">{page > 1 && <a href={frontUrl(category, page-1)}>Página anterior</a>}
            {stories.length > pageSize && <a href={frontUrl(category, page+1)}>Página siguiente</a>}</div>
        </>}
    </main>
    <footer className="reader-footer"><a href="/">Argentina Post</a><a href={source}>Código fuente</a></footer>
  </>;
}
createRoot(document.getElementById("root")!).render(<Reader />);
