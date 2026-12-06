import Link from "next/link";
import { redirect } from "next/navigation";
import { PenLine } from "lucide-react";
import { rows } from "@/lib/db";
import { me } from "@/lib/session";
import { Avatar } from "@/components/Avatar";
import { Desk, Exit } from "@/components/Dashboard";
export const metadata = { title: "Mi POST" };
export default async function DeskPage() {
  const u = await me();
  if (!u) redirect("/cuenta?volver=/mi-post");
  const articles = await rows(
    "SELECT a.id,a.draft->>'title' title,a.slug,a.live IS NOT NULL published,a.hidden,(a.live IS NOT NULL AND a.updated>r.created+interval '1 millisecond') changed,a.updated,(SELECT count(*)::int FROM publication_likes l WHERE l.article=a.id) likes FROM articles a LEFT JOIN revisions r ON r.id=a.live WHERE a.owner=$1 ORDER BY a.updated DESC",
    [u.id],
  );
  return (
    <div className="account-area">
      <div className="profile-heading">
        <Avatar {...u} size={66} />
        <div>
          <span className="kicker static">Mi POST</span>
          <h1>{u.name}</h1>
          <div className="profile-links">
            <Link href={"/autor/" + u.id}>Mi perfil público</Link>
            <Link href="/perfil">Editar perfil</Link>
            <Exit />
            {u.moderator && <Link href="/moderacion">Moderación</Link>}
          </div>
        </div>
        <Link className="btn red" href="/escribir">
          <PenLine size={16} />
          Escribir
        </Link>
      </div>
      <div className="section-heading">
        <h2>Mis publicaciones</h2>
        <span />
      </div>
      <Desk
        articles={
          articles.map((a) => ({
            ...a,
            updated: a.updated.toISOString(),
          })) as any
        }
      />
    </div>
  );
}
