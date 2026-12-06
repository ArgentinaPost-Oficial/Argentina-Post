import Link from "next/link";
export const metadata = { title: "Cómo funciona" };
export default function About() {
  return (
    <article className="info reading">
      <span className="kicker static">Argentina Post</span>
      <h1>Cómo funciona el diario</h1>
      <h2>Leer y escribir</h2>
      <p>
        La lectura y la publicación son gratuitas. Podés recorrer todas las
        secciones y dar likes como visitante. Con una cuenta POST podés escribir
        y seguir autores. El nombre visible admite seudónimos y nombres
        repetidos.
      </p>
      <h2>El orden de la portada</h2>
      <p>
        Podés dar o retirar un like por publicación. Si votás como visitante, el
        diario recuerda tu voto en ese navegador. Al ingresar, tus likes pasan a
        tu cuenta y los repetidos cuentan una vez. La portada muestra primero
        las notas que acumulan más likes activos. Entre notas empatadas, el
        orden se sortea de forma reproducible cada día según la fecha argentina
        y el identificador de la nota.
      </p>
      <h2>La recomendación lateral</h2>
      <p>
        Participa el cuarto de autores con menos likes en sus notas públicas,
        incluyendo empates. Se sortea un autor y luego una de sus notas entre
        todas las secciones. Damos preferencia a notas distintas de los primeros
        titulares cuando hay alternativas. La tarjeta se conserva durante 30
        minutos de navegación mientras la nota siga disponible y sea elegible.
      </p>
      <h2>Autoría y moderación</h2>
      <p>
        Cada autor conserva los derechos de sus textos y autoriza su publicación
        en el diario. Puede citar sus fuentes, corregir bajo el mismo enlace y
        retirar la nota. Las correcciones publicadas llevan fecha. Los lectores
        pueden reportar spam, suplantación y problemas de derechos desde la
        nota. Moderación puede retirar la publicación de las páginas públicas y
        restaurarla tras una revisión.
      </p>
      <h2>Código abierto</h2>
      <p>
        El código de Argentina Post se distribuye bajo AGPL-3.0. El paquete
        incluye la instalación, el modelo de datos y las reglas de visibilidad
        que usa esta edición. <a href="/codigo">Descargar el código fuente</a>.
      </p>
      <p>
        Las fotografías de muestra conservan sus licencias individuales.{" "}
        <Link href="/creditos">Ver créditos de la edición</Link>.
      </p>
    </article>
  );
}
