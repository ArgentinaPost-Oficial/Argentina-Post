import Link from "next/link";
export default function NotFound() {
  return (
    <section className="page-heading">
      <span className="kicker static">404</span>
      <h1>Página no disponible</h1>
      <p>
        La publicación puede haberse retirado o el enlace puede estar
        incompleto.
      </p>
      <Link className="btn red" href="/">
        Volver a portada
      </Link>
    </section>
  );
}
