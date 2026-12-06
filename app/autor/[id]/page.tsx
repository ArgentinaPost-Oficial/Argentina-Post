import { likedArticles } from "@/lib/votes";
import { notFound } from "next/navigation";
import Link from "next/link";
import { rows } from "@/lib/db";
import { feed } from "@/lib/feed";
import { uuidPattern } from "@/lib/catalog";
import { me } from "@/lib/session";
import { Avatar } from "@/components/Avatar";
import { Empty, Story, Pages } from "@/components/Front";
import { FollowButton } from "@/components/Interactions";
type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ pagina?: string }>;
};
export default async function Author({ params, searchParams }: Props) {
  const { id } = await params;
  if (!uuidPattern.test(id)) notFound();
  const [users, u, posts] = await Promise.all([
    rows("SELECT id,name,bio,photo,avatar,demo FROM accounts WHERE id=$1", [
      id,
    ]),
    me(),
    feed({ author: id, page: Number((await searchParams).pagina) || 1 }),
  ]);
  if (!users.length) notFound();
  const p = users[0];
  const [likes, follows] = await Promise.all([
    likedArticles(
      u?.id,
      posts.cards.map((c) => c.id),
    ),
    u
      ? rows("SELECT 1 FROM follows WHERE reader=$1 AND author=$2", [u.id, id])
      : [],
  ]);
  return (
    <>
      <div className="profile-heading">
        <Avatar name={p.name} avatar={p.avatar} photo={p.photo} size={88} />
        <div>
          <span className="kicker static">Perfil de autor</span>
          <h1>{p.name}</h1>
          {p.bio && <p>{p.bio}</p>}
        </div>
        <div>
          {u?.id === id ? (
            <Link className="btn outline" href="/perfil">
              Editar perfil
            </Link>
          ) : (
            <FollowButton author={id} active={!!follows.length} logged={!!u} />
          )}
        </div>
      </div>
      <div className="section-heading">
        <h2>
          Publicaciones <small>{posts.total}</small>
        </h2>
        <span />
      </div>
      {posts.cards.length ? (
        <div className="story-grid">
          {posts.cards.map((c) => (
            <Story key={c.id} c={c} liked={likes.includes(c.id)} />
          ))}
        </div>
      ) : (
        <Empty message="Este perfil todavía no tiene publicaciones." />
      )}
      <Pages page={posts.page} total={posts.total} base={"/autor/" + id} />
    </>
  );
}
