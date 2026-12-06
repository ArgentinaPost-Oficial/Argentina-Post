import type { Metadata } from "next";
import { ListFilter } from "lucide-react";
import { Front, Story, Empty, Pages } from "@/components/Front";
import { feed, recommended } from "@/lib/feed";
import { me } from "@/lib/session";
import { likedArticles } from "@/lib/votes";
export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; pagina?: string }>;
}) {
  const s = await searchParams;
  const q = typeof s.q === "string" ? s.q.trim().slice(0, 120) : "";
  const [{ cards, total, page }, u] = await Promise.all([
    feed({ search: q, page: Number(s.pagina) || 1 }),
    me(),
  ]);
  const top = !q && page === 1;
  const [rec, likes] = await Promise.all([
    top && cards.length
      ? recommended(cards.slice(0, 3).map((c) => c.id))
      : null,
    likedArticles(
      u?.id,
      cards.map((c) => c.id),
    ),
  ]);
  return (
    <>
      {q ? (
        <div className="page-heading">
          <span className="kicker static">Búsqueda</span>
          <h1>Resultados para «{q}»</h1>
          <p>
            {total}{" "}
            {total === 1
              ? "publicación encontrada"
              : "publicaciones encontradas"}
          </p>
        </div>
      ) : (
        <div className="front-heading">
          <span className="edition-tag">
            <i />
            Portada
          </span>
          <span className="order-note">
            <ListFilter size={14} /> Por cantidad de likes
          </span>
        </div>
      )}
      {!cards.length ? (
        <Empty
          message={
            q
              ? "No encontramos publicaciones con esa búsqueda."
              : "La portada espera su primera publicación."
          }
        />
      ) : top ? (
        <Front cards={cards} rec={rec} likes={likes} />
      ) : (
        <div className="story-grid">
          {cards.map((c) => (
            <Story key={c.id} c={c} liked={likes.includes(c.id)} />
          ))}
        </div>
      )}
      <Pages
        page={page}
        total={total}
        base={q ? "/?q=" + encodeURIComponent(q) : "/"}
      />
    </>
  );
}
