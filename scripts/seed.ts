import "./env";
import { pool, tx } from "../lib/db";
import { slugify } from "../lib/catalog";
import { readingTime, type DocNode } from "../lib/document";
type Story = [number, string, string, string, string, string, string, string[]];
const stories: Story[] = [
  [
    8,
    "Literatura",
    "literatura",
    "Libros",
    "libreria",
    "El teatro que aprendió a ser librería",
    "En el antiguo Grand Splendid, las plateas se llenaron de estantes. Un recorrido por el lugar donde conviven dos maneras de contar historias.",
    [
      "Al entrar a El Ateneo Grand Splendid, en la avenida Santa Fe, hay dos tentaciones. Una es mirar los lomos de los libros. La otra es levantar la vista. Por encima de las mesas siguen los palcos, las molduras y la cúpula de una sala pensada para reunir a un público frente al escenario.",
      "Hoy el recorrido se hace a pie y a distintas velocidades. Alguien hojea un libro en un rincón. Otra persona busca desde arriba el dibujo de la sala. Las antiguas plateas permiten entender algo que suele perderse en los planos: la arquitectura también organiza las miradas.",
      "Leer el edificio",
      "Una librería invita a caminar sin un itinerario fijo. Un teatro propone una dirección precisa. En este lugar se puede experimentar con las dos. Desde el fondo de la sala se reconoce la disposición original. Desde un estante, la escala vuelve a ser la de una sola lectora y una página.",
      "El paseo deja abierta una pregunta sobre el patrimonio de la ciudad. Cuando un edificio cambia de uso, ¿qué parte de su historia sigue a la vista de quienes lo visitan? Acá la respuesta empieza al levantar los ojos del libro.",
    ],
  ],
  [
    4,
    "Ciudad",
    "cultura-general",
    "Arquitectura",
    "madero",
    "La ciudad que se mira en el río",
    "Los antiguos diques de Puerto Madero ofrecen un punto de vista singular sobre la relación entre Buenos Aires y su costa.",
    [
      "Desde un puente sobre los diques de Puerto Madero se distinguen varias ciudades en una misma línea de visión. Hay depósitos de ladrillo, grúas y torres de vidrio. Entre esos edificios corre una franja de agua que permite mirar la ciudad con cierta distancia.",
      "Para leer el paisaje conviene detenerse en los bordes. Los rieles, las pasarelas y la forma de los galpones cuentan para qué se usaba el espacio. Las veredas actuales cuentan cómo se lo recorre hoy. Una caminata puede seguir esos dos relatos a la vez.",
    ],
  ],
  [
    9,
    "Ciencias",
    "ciencias-exactas",
    "Astronomía",
    "leoncito",
    "La noche se observa desde San Juan",
    "En El Leoncito, la oscuridad y el aire de montaña forman parte del instrumental de la astronomía.",
    [
      "Un telescopio recoge luz, pero el camino que esa luz recorre antes de llegar también importa. Las nubes, el vapor de agua y las luces artificiales cambian lo que una observación permite distinguir. Por eso la elección del lugar es parte del trabajo científico.",
      "En el complejo astronómico de El Leoncito, en San Juan, las cúpulas se recortan contra el paisaje seco. Adentro hay instrumentos que apuntan a objetos muy lejanos. Afuera se encuentra otra condición indispensable para observarlos: un cielo que se pueda estudiar y cuidar.",
    ],
  ],
  [
    2,
    "Economía",
    "economia-y-finanzas",
    "Producción",
    "puerto",
    "La economía que cabe en un contenedor",
    "Seguir el viaje de una carga permite ver qué tareas conectan el puerto, las rutas y los comercios.",
    [
      "Un contenedor parece una caja sencilla. Su forma regular permite que la misma carga viaje por distintos medios, pero alrededor de cada traslado se organiza una larga lista de tareas: acomodar, registrar, verificar, transportar y entregar.",
      "Mirar un puerto desde cierta altura ayuda a distinguir esos movimientos. Las grúas siguen un ritmo distinto del de los camiones y los barcos. La coordinación entre ellos es una parte tan importante del intercambio como el precio de lo que se vende.",
    ],
  ],
  [
    10,
    "Patrimonio",
    "historia",
    "Patrimonio",
    "barolo",
    "Una ciudad escrita en las fachadas",
    "Los detalles del Palacio Barolo invitan a mirar la avenida de Mayo como un archivo al aire libre.",
    [
      "Una puerta, una inscripción o un remate de hierro pueden servir como punto de partida para investigar la historia de una cuadra. En el Palacio Barolo, mirar desde la vereda permite comparar la escala de la entrada con la de los pisos superiores.",
      "Para reconstruir el pasado de un edificio conviene combinar esa observación con fotografías de época, planos y documentos. Cada fuente ilumina una pregunta distinta. La fachada cuenta cómo se presenta un edificio ante la calle. El archivo permite preguntar cómo llegó a ser así.",
    ],
  ],
  [
    6,
    "Pantalla",
    "cine-y-series",
    "Cine",
    "cine",
    "El ritual de volver a una sala de cine",
    "La marquesina, la fila y la oscuridad compartida también forman parte de la experiencia de una película.",
    [
      "Antes de la primera imagen ya empezó algo. El público espera bajo la marquesina, mira los carteles y entra por la misma puerta aunque venga de lugares distintos. En una sala, hasta los minutos previos a la proyección tienen una forma propia.",
      "En el centro de Buenos Aires, el Cine Gaumont invita a pensar qué agrega un espacio de exhibición a una película. La distancia hasta la pantalla, la acústica y el hecho de compartir un tiempo con desconocidos hacen que cada función sea una experiencia situada.",
    ],
  ],
  [
    5,
    "Educación",
    "educacion",
    "Aprendizaje",
    "universidad",
    "El mapa del subte como aula abierta",
    "Un recorrido entre estaciones puede convertirse en un ejercicio de orientación, escala y lectura de mapas.",
    [
      "Los mapas de transporte privilegian la claridad de los recorridos. Para facilitar la lectura, una estación puede parecer equidistante de otras aunque las distancias en la calle sean diferentes. Comparar dos mapas permite descubrir esa decisión de diseño.",
      "Una actividad posible empieza con una pregunta concreta. ¿Cuánto cambia un trayecto si lo dibujamos a escala? Con un mapa del subte, un plano de calles y una regla, un grupo puede ensayar respuestas y explicar qué información necesita una persona antes de viajar.",
    ],
  ],
  [
    1,
    "Instituciones",
    "politica",
    "Instituciones",
    "congreso",
    "Cómo seguir el recorrido de un proyecto de ley",
    "La lectura de un expediente ayuda a distinguir la presentación de una iniciativa, su debate y su eventual aprobación.",
    [
      "Cuando una noticia anuncia la presentación de un proyecto, el primer dato útil es el expediente. Con ese identificador se puede consultar el texto y seguir su tratamiento en las cámaras. También conviene anotar la fecha de la consulta, porque el trámite puede avanzar.",
      "Leer el articulado y los fundamentos permite distinguir las medidas propuestas de los argumentos de sus autores. Más adelante, los dictámenes y las versiones discutidas en el recinto permiten observar qué cambió durante el debate.",
    ],
  ],
  [
    3,
    "Territorio",
    "geopolitica",
    "Territorio",
    "quebrada",
    "Los caminos que atraviesan la Quebrada",
    "El relieve del norte argentino ofrece una entrada a la relación entre territorio, circulación e intercambio.",
    [
      "Sobre el mapa, una ruta puede parecer una línea. En el terreno, su recorrido responde a pendientes, pasos, cursos de agua y lugares de encuentro. La Quebrada de Humahuaca permite observar cómo el relieve orienta los movimientos sin explicar por sí solo toda su historia.",
      "Para estudiar un corredor hacen falta distintas escalas. Una muestra la geografía regional. Otra revela quiénes recorren el camino, qué intercambian y dónde se detienen. Las dos son necesarias para entender el territorio habitado.",
    ],
  ],
  [
    12,
    "Ciencias",
    "ciencias-exactas",
    "Física",
    "glaciar",
    "Qué vemos cuando miramos un glaciar",
    "El frente del Perito Moreno abre una ventana a la física del hielo y a las escalas del tiempo.",
    [
      "A primera vista, el frente de un glaciar puede parecer inmóvil. Comparar fotografías tomadas desde un mismo lugar a lo largo del tiempo cambia esa impresión. El hielo fluye y su superficie registra grietas, desniveles y cambios de forma.",
      "Una sola imagen sirve para describir un momento. Para medir velocidades o cambios de altura se necesitan series de observaciones y puntos de referencia. El paisaje ofrece así una manera concreta de pensar qué distingue una impresión de una medición.",
    ],
  ],
  [
    11,
    "Ciudad",
    "cultura-general",
    "Artes",
    "colon",
    "Escuchar la arquitectura del Teatro Colón",
    "Las formas y los materiales de una sala intervienen en la manera en que el sonido llega al público.",
    [
      "En una sala de conciertos, el sonido llega al oyente por más de un camino. Una parte viaja directamente desde el escenario. Otras ondas se reflejan en paredes, balcones y techo. La combinación modifica lo que percibimos desde cada butaca.",
      "El Teatro Colón permite observar la relación entre arquitectura y escucha. Mirar sus formas con esa pregunta invita a prestar atención a la distancia, a los materiales y al lugar del público dentro de un mismo volumen.",
    ],
  ],
  [
    7,
    "Patrimonio",
    "historia",
    "Historia argentina",
    "avenida",
    "Una caminata por la memoria de la avenida de Mayo",
    "Leer carteles, balcones y pasajes ofrece otra forma de recorrer el centro porteño.",
    [
      "Recorrer una avenida a pie permite registrar detalles que suelen pasar inadvertidos desde una ventanilla. Los nombres de los pasajes, las alturas y las ochavas componen una sucesión de pistas que se pueden anotar en un cuaderno.",
      "Volver sobre esas notas con un plano antiguo abre una segunda caminata. A veces coincide el trazado. Otras veces aparece el rastro de un uso distinto. Entre el paseo y la consulta de fuentes empieza una pequeña historia urbana.",
    ],
  ],
];
async function main() {
  await tx(async (c) => {
    await c.query("SELECT pg_advisory_xact_lock(1804282)");
    const desks = [...new Set(stories.map((s) => s[1]))];
    for (const [i, name] of desks.entries()) {
      const id = "3b43b5c7-e571-4183-b4f8-" + String(i + 1).padStart(12, "0");
      await c.query(
        "INSERT INTO accounts(id,name,bio,avatar,demo) VALUES ($1,$2,$3,$4,true) ON CONFLICT(id) DO NOTHING",
        [
          id,
          "Mesa de " + name,
          "Perfil de la edición de muestra de Argentina Post.",
          i % 6,
        ],
      );
    }
    for (const [
      n,
      desk,
      category,
      topic,
      photo,
      title,
      summary,
      paras,
    ] of stories) {
      const id = "e64c65a8-843d-4352-a793-" + String(n).padStart(12, "0"),
        owner =
          "3b43b5c7-e571-4183-b4f8-" +
          String(desks.indexOf(desk) + 1).padStart(12, "0"),
        cover = "/edicion/" + photo + ".webp";
      const body: DocNode = {
        type: "doc",
        content: paras.map((p) => ({
          type: p.length < 32 ? "heading" : "paragraph",
          ...(p.length < 32 ? { attrs: { level: 2 } } : {}),
          content: [{ type: "text", text: p }],
        })),
      };
      const d = { title, summary, category, topic, cover, body },
        slug = slugify(title);
      const added = await c.query(
        "INSERT INTO articles(id,owner,slug,draft,seq,first_published,demo) VALUES ($1,$2,$3,$4,1,now(),true) ON CONFLICT(id) DO NOTHING RETURNING id",
        [id, owner, slug, d],
      );
      if (!added.rowCount) continue;
      const r = await c.query(
        "INSERT INTO revisions(article,payload,category,topic) VALUES ($1,$2,$3,$4) RETURNING id",
        [id, { ...d, minutes: readingTime(body) }, category, topic],
      );
      await c.query("UPDATE articles SET live=$2 WHERE id=$1", [
        id,
        r.rows[0].id,
      ]);
    }
  });
  console.log(
    "Edición de muestra cargada. Todos los likes corresponden a votos reales.",
  );
}
main()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
