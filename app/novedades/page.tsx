import Link from "next/link";
import { redirect } from "next/navigation";
import { me } from "@/lib/session";
import { notices } from "@/lib/feed";
import { localDate } from "@/lib/catalog";
import { MarkRead } from "@/components/Notices";
export const metadata = { title: "Novedades" };
export default async function News() {
  const u = await me();
  if (!u) redirect("/cuenta?volver=/novedades");
  const notes = await notices(u.id);
  return (
    <div className="info reading">
      <span className="kicker static">Tus suscripciones</span>
      <h1>Novedades</h1>
      {notes.some((x) => x.unread) && (
        <MarkRead through={new Date().toISOString()} />
      )}
      <div className="notice-list">
        {notes.map((n) => (
          <article key={n.slug}>
            {n.unread && <span className="kicker static">Nueva</span>}
            <h2>
              <Link href={"/articulo/" + n.slug}>{n.title}</Link>
            </h2>
            <small>
              {n.author} · {localDate(n.date)}
            </small>
          </article>
        ))}
      </div>
      {!notes.length && (
        <p>
          Cuando un autor que seguís publique una nota nueva, la vas a encontrar
          acá. <Link href="/">Explorar la portada</Link>.
        </p>
      )}
    </div>
  );
}
