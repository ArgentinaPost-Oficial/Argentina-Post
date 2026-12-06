import { notFound } from "next/navigation";
import { section } from "@/lib/catalog";
import { feed } from "@/lib/feed";
import { me } from "@/lib/session";
import { likedArticles } from "@/lib/votes";
import { Empty, Pages, Story } from "@/components/Front";
type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ pagina?: string }>;
};
export async function generateMetadata({ params }: Props) {
  return { title: section((await params).slug)?.name || "Sección" };
}
export default async function Category({ params, searchParams }: Props) {
  const { slug } = await params,
    cat = section(slug);
  if (!cat) notFound();
  const [u, { cards, total, page }] = await Promise.all([
    me(),
    feed({ category: slug, page: Number((await searchParams).pagina) || 1 }),
  ]);
  const likes = await likedArticles(
    u?.id,
    cards.map((c) => c.id),
  );
  return (
    <>
      <div className="page-heading">
        <span className="kicker static">Sección</span>
        <h1>{cat.name}</h1>
        <p>{cat.topics.join(" · ")}</p>
      </div>
      {cards.length ? (
        <div className="story-grid">
          {cards.map((c) => (
            <Story key={c.id} c={c} liked={likes.includes(c.id)} />
          ))}
        </div>
      ) : (
        <Empty />
      )}
      <Pages page={page} total={total} base={"/seccion/" + slug} />
    </>
  );
}
