import { photos } from "@/lib/credit";
export const metadata = { title: "Créditos" };
export default function Credits() {
  return (
    <article className="info reading">
      <span className="kicker static">Edición de muestra</span>
      <h1>Créditos</h1>
      <p>
        Las notas de muestra son textos originales preparados para probar el
        diario. Sus perfiles son ilustrativos y sus contadores comienzan en
        cero. Al instalar Argentina Post, cargar esta edición es opcional.
      </p>
      <h2>Fotografías</h2>
      <p>
        Las copias de Wikimedia Commons se convirtieron a WebP. El encuadre
        puede variar según el tamaño de pantalla. Cada fotografía conserva su
        licencia original.
      </p>
      <ul className="credits-list">
        {Object.entries(photos).map(([key, v]) => (
          <li key={key}>
            <img src={"/edicion/" + key + ".webp"} alt="" loading="lazy" />
            <div>
              <strong>{v.title}</strong>
              <span>{v.author}</span>
              <a href={v.source}>Original</a> ·{" "}
              <a href={v.licenseUrl || v.source}>{v.license}</a>
            </div>
          </li>
        ))}
      </ul>
    </article>
  );
}
