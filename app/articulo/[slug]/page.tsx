import { likedArticles } from "@/lib/votes";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Clock3, PenLine } from "lucide-react";
import { getArticle } from "@/lib/feed";
import { rows } from "@/lib/db";
import { me } from "@/lib/session";
import { localDate } from "@/lib/catalog";
import { photoCredit } from "@/lib/credit";
import { Body } from "@/components/Body";
import { Kicker } from "@/components/Front";
import { Avatar } from "@/components/Avatar";
import { FollowButton, HeartButton, Report } from "@/components/Interactions";
type Props = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: Props) {
  const a = await getArticle((await params).slug);
  return a
    ? {
        title: a.title,
        description: a.summary,
        openGraph: { title: a.title, description: a.summary, type: "article" },
      }
    : { title: "Nota no disponible" };
}
export default async function Article({ params }: Props) {
  const a = await getArticle((await params).slug);
  if (!a) notFound();
  const [u, authors] = await Promise.all([
    me(),
    rows("SELECT name,bio,avatar,photo FROM accounts WHERE id=$1", [a.owner]),
  ]);
  const author = authors[0];
  const [likes, follows] = await Promise.all([
    likedArticles(u?.id, [a.id]),
    u
      ? rows("SELECT 1 FROM follows WHERE reader=$1 AND author=$2", [
          u.id,
          a.owner,
        ])
      : [],
  ]);
  const credit = photoCredit(a.cover);
  return (
    <article className="article-page">
      <Link className="back-link" href="/">
        <ArrowLeft size={15} />
        Portada
      </Link>
      <header className="article-intro">
        <div className="category-topic">
          <Kicker cat={a.category} />
          <span> / </span>
          {a.topic}
        </div>
        <h1>{a.title}</h1>
        <p className="article-deck">{a.summary}</p>
        <div className="article-meta">
          <Link className="person" href={"/autor/" + a.owner}>
            <Avatar
              name={author.name}
              avatar={author.avatar}
              photo={author.photo}
            />
            <strong>{a.author}</strong>
          </Link>
          <span>{localDate(a.date)}</span>
          <span>
            <Clock3 size={14} />
            {a.minutes} min
          </span>
          {a.demo && <small>Edición de muestra</small>}
        </div>
      </header>
      {a.cover && (
        <figure className="article-cover">
          <img
            src={a.cover}
            alt={credit?.title || "Imagen de portada de " + a.title}
          />
          {credit && (
            <figcaption>
              Fotografía de {credit.author}.{" "}
              <a href={credit.source} rel="noreferrer">
                {credit.license}
              </a>
            </figcaption>
          )}
        </figure>
      )}
      <div className="reading">
        <Body doc={a.payload.body} />
        {a.corrected && (
          <p className="muted">Actualizada el {localDate(a.modified)}</p>
        )}
        <div className="article-actions">
          <HeartButton
            id={a.id}
            count={a.likes}
            active={!!likes.length}
            large
          />
          {u?.id === a.owner ? (
            <Link className="btn outline" href={"/escribir/" + a.id}>
              <PenLine size={16} />
              Editar nota
            </Link>
          ) : (
            <FollowButton
              author={a.owner}
              active={!!follows.length}
              logged={!!u}
            />
          )}
        </div>
        <div className="author-strip">
          <Avatar
            name={author.name}
            avatar={author.avatar}
            photo={author.photo}
            size={52}
          />
          <div>
            <Link href={"/autor/" + a.owner}>
              <strong>{a.author}</strong>
            </Link>
            {author.bio && <p>{author.bio}</p>}
            <Link className="text-link" href={"/autor/" + a.owner}>
              Ver todas sus publicaciones →
            </Link>
          </div>
        </div>
        <Report id={a.id} logged={!!u} />
      </div>
    </article>
  );
}
