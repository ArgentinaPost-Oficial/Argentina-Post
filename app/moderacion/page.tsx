import { notFound } from "next/navigation";
import { me } from "@/lib/session";
import { rows } from "@/lib/db";
import { Moderate } from "@/components/Notices";
import Link from "next/link";
export default async function Mod() {
  const u = await me();
  if (!u?.moderator) notFound();
  const reports = await rows(
    "SELECT a.id,a.slug,a.hidden,r.payload->>'title' title,array_remove(array_agg(DISTINCT p.reason),NULL) reasons FROM articles a JOIN revisions r ON r.id=a.live LEFT JOIN reports p ON p.article=a.id AND p.state='open' WHERE a.hidden OR p.id IS NOT NULL GROUP BY a.id,r.id",
  );
  return (
    <div className="info reading">
      <h1>Moderación</h1>
      {!reports.length && <p>No hay reportes pendientes.</p>}
      {reports.map((a) => (
        <article key={a.id}>
          <h2>
            {a.hidden ? (
              a.title
            ) : (
              <Link href={"/articulo/" + a.slug}>{a.title}</Link>
            )}
          </h2>
          <p>{a.reasons.join(" · ") || "Publicación retirada"}</p>
          <Moderate id={a.id} hidden={a.hidden} />
        </article>
      ))}
    </div>
  );
}
