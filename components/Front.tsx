import Link from "next/link";
import { ArrowRight, Feather, Heart, Clock3 } from "lucide-react";
import type { Card } from "@/lib/feed";
import { section } from "@/lib/catalog";
import { HeartButton } from "./Interactions";
import { Suggestion } from "./Suggestion";
export function Cover({
  card,
  priority = false,
}: {
  card: Card;
  priority?: boolean;
}) {
  return (
    <Link
      aria-label={card.title}
      href={"/articulo/" + card.slug}
      className={"cover " + (!card.cover ? "empty-cover" : "")}
    >
      {card.cover ? (
        <img
          alt=""
          src={card.cover}
          loading={priority ? "eager" : "lazy"}
          fetchPriority={priority ? "high" : "auto"}
        />
      ) : (
        <Feather aria-hidden="true" size={42} />
      )}
    </Link>
  );
}
export function Kicker({ cat }: { cat: string }) {
  return (
    <Link className="kicker" href={"/seccion/" + cat}>
      {section(cat)?.name || cat}
    </Link>
  );
}
function Byline({ c, liked }: { c: Card; liked: boolean }) {
  return (
    <div className="byline">
      <Link href={"/autor/" + c.owner}>{c.author}</Link>
      <span className="dot">·</span>
      <span>{c.minutes} min de lectura</span>
      <HeartButton id={c.id} count={c.likes} active={liked} />
    </div>
  );
}
export function Story({
  c,
  hero = false,
  liked = false,
}: {
  c: Card;
  hero?: boolean;
  liked?: boolean;
}) {
  const H = hero ? "h1" : "h2";
  return (
    <article className={hero ? "lead-story" : "story"}>
      <Cover card={c} priority={hero} />
      <div className="story-text">
        <Kicker cat={c.category} />
        <H>
          <Link href={"/articulo/" + c.slug}>{c.title}</Link>
        </H>
        <p className="deck">{c.summary}</p>
        <Byline c={c} liked={liked} />
      </div>
    </article>
  );
}
export function Front({
  cards,
  rec,
  likes,
}: {
  cards: Card[];
  rec: Card | null;
  likes: string[];
}) {
  return (
    <>
      <div className="front-grid">
        <Story
          key={cards[0].id}
          c={cards[0]}
          hero
          liked={likes.includes(cards[0].id)}
        />
        <aside className="rail">
          <div className="ruled-title">
            <h2>Otros titulares</h2>
            <span />
          </div>
          {cards.slice(1, 3).map((c) => (
            <article className="rail-story" key={c.id}>
              <div>
                <Kicker cat={c.category} />
                <h3>
                  <Link href={"/articulo/" + c.slug}>{c.title}</Link>
                </h3>
                <div className="rail-author">
                  <Link href={"/autor/" + c.owner}>{c.author}</Link>
                  <HeartButton
                    id={c.id}
                    count={c.likes}
                    active={likes.includes(c.id)}
                  />
                </div>
              </div>
              <Cover card={c} />
            </article>
          ))}
          {rec && (
            <Suggestion
              initial={rec}
              exclude={cards.slice(0, 3).map((c) => c.id)}
            />
          )}
        </aside>
      </div>
      {cards.length > 3 && (
        <>
          <div className="section-heading">
            <h2>Más publicaciones</h2>
            <span />
          </div>
          <div className="story-grid">
            {cards.slice(3).map((c) => (
              <Story key={c.id} c={c} liked={likes.includes(c.id)} />
            ))}
          </div>
        </>
      )}
    </>
  );
}
export function Pages({
  page,
  total,
  base,
}: {
  page: number;
  total: number;
  base: string;
}) {
  if (total <= 12) return null;
  const href = (p: number) =>
    base + (base.includes("?") ? "&" : "?") + "pagina=" + p;
  return (
    <nav aria-label="Páginas de publicaciones" className="pagination">
      {page > 1 && (
        <Link className="btn outline" href={href(page - 1)}>
          Anterior
        </Link>
      )}
      <span>
        Página {page} de {Math.ceil(total / 12)}
      </span>
      {page < Math.ceil(total / 12) && (
        <Link className="btn outline" href={href(page + 1)}>
          Siguiente <ArrowRight size={16} />
        </Link>
      )}
    </nav>
  );
}
export function Empty({
  message = "Todavía no hay publicaciones en esta sección.",
}: {
  message?: string;
}) {
  return (
    <div className="empty">
      <Feather size={29} />
      <p>{message}</p>
      <Link className="btn red" href="/escribir">
        Escribir una publicación <ArrowRight size={15} />
      </Link>
    </div>
  );
}
