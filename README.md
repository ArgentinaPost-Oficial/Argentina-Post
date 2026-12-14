# Argentina Post

Diario de publicación abierta en español. La lectura y los likes son públicos. Una cuenta POST permite publicar, seguir autores y recibir novedades. Los nombres visibles pueden repetirse. Se puede volver a ingresar con una clave del dispositivo o con el código privado de recuperación.

Este proyecto forma parte de la **comunidad Post**: cada país puede tener su propio portal (`Colombia Post`, `México Post`, `Chile Post`, `España Post`, …). Todos comparten la misma base técnica y el mismo sufijo **Post** en el nombre, de modo que los portales se reconocen como parte de una misma red.

> **Regla de la comunidad:** el nombre visible de cada portal siempre termina en **Post**. El prefijo cambia según el país. Así todos los diarios mantienen una identidad común y pueden crecer de forma independiente sin romper la unidad del proyecto.

---

## Índice

- [Características](#características)
- [Requisitos](#requisitos)
- [Inicio rápido con Docker](#inicio-rápido-con-docker)
- [Configuración (.env)](#configuración-env)
- [Proyecto de Supabase](#proyecto-de-supabase)
- [Cuenta oficial](#cuenta-oficial)
- [Portada pública en Cloudflare Pages](#portada-pública-en-cloudflare-pages)
- [Comentarios en Cloudflare Workers + D1](#comentarios-en-cloudflare-workers--d1)
- [Editores](#editores)
- [Importar desde Word y Google Docs](#importar-desde-word-y-google-docs)
- [Desarrollo local sin Docker](#desarrollo-local-sin-docker)
- [Crear el Post de tu país](#crear-el-post-de-tu-país)
- [Arquitectura](#arquitectura)
- [Portada y moderación](#portada-y-moderación)
- [Respaldos](#respaldos)
- [Pruebas](#pruebas)
- [Licencias](#licencias)
- [Comunidad y contribuciones](#comunidad-y-contribuciones)

---

## Características

- Portada ordenada por likes, con desempate diario reproducible.
- Lectura pública sin registro y likes por navegador que se conservan al crear una cuenta.
- Cuentas POST con perfil, código privado de recuperación y acceso desde varios dispositivos.
- Editor con títulos, estilos, tablas, enlaces, imágenes (hasta 12 MB) y videos (hasta 70 MB y cinco minutos).
- Editor instalable (PWA) y editor portátil descargable que funciona sin conexión.
- Correcciones publicadas bajo el mismo enlace, sin perder likes.
- Seguimiento de autores, novedades, reportes y panel de moderación.
- Portada estática desplegable en Cloudflare Pages o Workers.
- Comentarios opcionales mediante Cloudflare Workers + D1.

---

## Requisitos

- [Node.js](https://nodejs.org/) 24 (el `package.json` admite `>=22.18`; el contenedor usa 24).
- npm (incluido con Node.js).
- [Docker](https://docs.docker.com/get-docker/) y **Docker Compose v2**.
- Git.
- Opcional: cuenta de [Supabase](https://supabase.com/), [Cloudflare](https://www.cloudflare.com/) y [Google Cloud](https://console.cloud.google.com/) para las integraciones.

---

## Inicio rápido con Docker

Estos son los pasos exactos para levantar el proyecto desde cero:

```sh
git clone https://github.com/ArgentinaPost-Oficial/Argentina-Post.git
cd Argentina-Post
node scripts/configurar.mjs
docker compose up -d --build
```

Abrí <http://localhost:3000>.

La instalación comienza con una **portada vacía**. Para cargar las doce notas ilustrativas y sus fotografías acreditadas:

```sh
docker compose exec web npm run seed
```

La carga es repetible. Para publicar en un dominio, configurá HTTPS en el proxy inverso y asigná ese origen a `APP_ORIGIN` en `.env`. Reiniciá los servicios con `docker compose up -d`.

> Los nombres y las firmas públicas **no** sirven como credenciales. Guardá el código de recuperación antes de cerrar la sesión.

Comandos útiles:

```sh
docker compose ps          # estado de los servicios
docker compose logs -f web # logs del sitio
docker compose down        # detener
docker compose down -v     # detener y borrar datos (¡destructivo!)
```

---

## Configuración (.env)

`node scripts/configurar.mjs` genera `.env` con los secretos aleatorios. Solo se crea si no existe; si ya existe, se conserva.

```sh
POSTGRES_PASSWORD=...   # generado automáticamente
S3_SECRET_KEY=...       # generado automáticamente
WEB_PORT=3000           # puerto local
APP_ORIGIN=             # origen HTTPS público, por ejemplo https://colombiapost.com
GOOGLE_CLIENT_ID=       # opcional (selector de Google Drive)
GOOGLE_API_KEY=         # opcional
GOOGLE_APP_ID=          # opcional (número del proyecto de Google Cloud)
```

Referencia completa en [`.env.example`](.env.example). El archivo `.env` no se versiona.

---

## Proyecto de Supabase

El lector estático y los editores usan Supabase para publicar y leer notas. El sitio Next.js con Docker usa PostgreSQL local; son dos modos de despliegue y pueden convivir.

1. Creá un proyecto en [Supabase](https://supabase.com/).
2. Activá **Authentication → Providers → Allow anonymous sign-ins** (crea sesiones privadas sin pedir correo).
3. Abrí **SQL Editor → New query**, copiá el [SQL de instalación](supabase/migrations/20261206000100_publicaciones.sql) completo y pulsá **Run**. La instalación se aplica en una transacción.
4. Verificá en **Table Editor** que existan `post_topics` (27 ámbitos en nueve categorías) y `post_publications` (vacía al instalar).
5. Si ya tenías un proyecto publicando, ejecutá **una vez** la [migración de creadores y likes](supabase/migrations/20261207000100_creadores_y_likes.sql). Conserva los artículos y sus identificadores y crea un perfil por autor existente.
6. Copiá la URL del proyecto y la clave publicable en [`components/local/project.json`](components/local/project.json):

```json
{
  "url": "https://TU-PROYECTO.supabase.co",
  "publishableKey": "sb_publishable_..."
}
```

Después de cambiar `project.json`, regenerá el lector y el editor (ver [Editores](#editores)).

La cuenta POST queda vinculada al perfil mediante un código de recuperación. La primera alta y la recuperación requieren conexión. Después podés redactar y guardar borradores sin conexión. **Mis publicaciones** permite abrir una nota directamente de Supabase, corregirla bajo el mismo enlace o retirarla con confirmación.

### Cuenta oficial

Desde el editor que controlás, creá o completá tu perfil con un nombre provisorio y guardá su código privado. Copiá **Datos de mi cuenta → ID del creador**. Como propietario del proyecto, ejecutá en el SQL Editor lo siguiente, reemplazando el marcador por **tu propio UUID**:

```sql
select post_private.designate_admin('TU-UUID-DE-CREADOR'::uuid);
```

Al recargar, tu perfil y tus notas muestran la insignia **Cuenta oficial**. Solo una cuenta puede recibirla. La activación requiere acceso administrativo a Supabase. Los nombres visibles comunes pueden repetirse. La reserva contempla mayúsculas, acentos, espacios, puntuación, formas Unicode compatibles y sustituciones visuales habituales. La insignia proviene del identificador autorizado en la base.

---

## Portada pública en Cloudflare Pages

La portada consulta las notas publicadas en Supabase, con acceso público de lectura. Cada nota conserva su enlace `/articulo/<uuid>` cuando el autor la corrige. La portada ordena por likes con desempate por fecha. La firma enlaza al perfil público, que lista las notas por fecha. Cada visitante puede dar o retirar un like sin registrarse; la identificación se guarda en el navegador y puede cambiar al borrar sus datos.

Generá el sitio estático:

```sh
npm ci
npm run build:lector
```

Esto crea `dist-lector/` y `public/descargas/lector-pages.zip`.

En **Cloudflare Pages**:

1. Usá `dist-lector` como directorio de salida, o subí el ZIP con **Direct Upload**.
2. El ZIP contiene el sitio compilado y tiene `index.html` en la raíz.
3. El archivo `_redirects` incluido sirve la portada en las rutas de artículos y conserva la dirección de la nota, tanto en Pages como en Workers con recursos estáticos.

También podés desplegar `dist-lector` con Wrangler:

```sh
npx wrangler pages deploy dist-lector --project-name colombia-post
```

---

## Comentarios en Cloudflare Workers + D1

Los comentarios son opcionales. Están en [`workers/comentarios`](workers/comentarios).

1. Creá una base D1:

```sh
npx wrangler d1 create colombia-post-comentarios
```

2. Instalá la estructura con el [`schema.sql`](workers/comentarios/schema.sql) del Worker:

```sh
npx wrangler d1 execute colombia-post-comentarios --file=workers/comentarios/schema.sql --remote
```

3. Configurá los secretos `SUPABASE_URL`, `PUBLIC_KEY` y `SALT` del Worker.
4. En [`workers/comentarios/index.js`](workers/comentarios/index.js), cambiá `site` por el origen de tu portal (por ejemplo `https://colombiapost.com`).
5. Desplegá el Worker y ajustá la URL del endpoint en [`components/reader/Discussion.tsx`](components/reader/Discussion.tsx) y en [`components/local/PublishedNotes.tsx`](components/local/PublishedNotes.tsx).

La clave temporal de control de frecuencia permite una escritura por intervalo de 30 segundos por dirección IP. Para moderar, localizá la fila por artículo y número de secuencia en la consola D1 y retirala por su clave primaria `seq`.

---

## Editores

### Editor instalable del portal

El botón **Abrir editor** lleva a `/editor/`. Abrilo una vez con conexión y esperá el aviso **Disponible sin conexión**. Podés instalarlo desde el menú del navegador. Redacción guarda los borradores y las fotos en este dispositivo. **Exportar borrador** permite guardar una copia en archivo. Para migrar del editor descargable, recuperá la cuenta con tu código privado y usá **Abrir borrador** para importar el JSON.

El ZIP `public/descargas/lector-pages.zip` contiene la portada y el editor. Las nuevas versiones se preparan en segundo plano. Cerrá todas las ventanas del editor y volvé a abrirlo, o elegí **Guardar y actualizar** en Redacción. Publicar y relanzar requieren conexión.

### Editor local descargable

Podés [descargar el editor portátil](https://github.com/ArgentinaPost-Oficial/Argentina-Post/raw/refs/heads/main/public/descargas/editor-local.zip). Con las dependencias instaladas, generá el ZIP:

```sh
npm run editor:local
```

Descomprimí el ZIP y abrí el HTML en tu navegador. Podés escribir sin conexión, añadir hasta seis imágenes JPG, PNG o WebP de hasta 12 MB cada una y guardar el texto con sus fotos en un archivo `.argpost.json` para volver a abrirlo. Las fotos se comprimen en el navegador y se publican junto con el cuerpo de la nota en Supabase. La portada solo descarga los resúmenes. En el editor podés mover las fotos, cambiar su ancho y añadir un epígrafe y texto alternativo. El nombre de autor se guarda dentro del borrador.

---

## Importar desde Word y Google Docs

Word y Google Docs se convierten en borradores editables. Se puede subir un `.docx` de hasta 15 MB o importar el enlace de un documento de Google accesible públicamente.

Para usar el selector de documentos privados, habilitá **Google Drive API** y **Google Picker API** en un proyecto de Google Cloud. Creá un cliente OAuth de aplicación web, registrá el origen HTTPS del diario y configurá en `.env`:

```sh
GOOGLE_CLIENT_ID=...
GOOGLE_API_KEY=...
GOOGLE_APP_ID=...   # número del proyecto
```

Restringí la clave de navegador al origen y a las API correspondientes. El selector usa `drive.file` y el token solo se usa para exportar el documento elegido. La exportación de Google tiene un límite de 10 MB.

---

## Desarrollo local sin Docker

Con PostgreSQL, FFmpeg y una `DATABASE_URL` disponibles:

```sh
npm ci
npm run migrate
npm run dev      # en una terminal
npm run worker   # en otra terminal
```

Otros comandos:

```sh
npm run check        # verificación de tipos
npm test             # pruebas de las reglas del documento
npm run build        # compilación de producción
npm run build:lector # lector estático + ZIP para Cloudflare
npm run editor:local # editor portátil descargable
```

El código descargable se sirve en `/codigo`. La lista de fotografías, autores y licencias está en `/creditos`.

---

## Crear el Post de tu país

El objetivo es que cualquier persona pueda abrir su propio portal sin depender de Argentina. El proyecto se replica completo: **un repositorio y un despliegue por país**.

### 1. Elegí el nombre

- **Nombre visible:** `<País> Post`. Ejemplos: `Colombia Post`, `México Post`, `Chile Post`, `España Post`, `Costa Rica Post`.
- **Sufijo obligatorio:** siempre terminá en **Post**. Es lo que identifica a la comunidad y permite reconocer los portales entre sí.
- **Slug técnico:** minúsculas, sin acentos y con guiones: `colombia-post`, `mexico-post`, `costa-rica-post`.
- **Iniciales del ícono:** dos letras para `app/icon.svg` (por ejemplo `CP` para Colombia Post).

### 2. Hacé una copia del proyecto

```sh
git clone https://github.com/ArgentinaPost-Oficial/Argentina-Post.git colombia-post
cd colombia-post
```

Trabajá en tu propio repositorio (fork o copia) y mantené la licencia AGPL-3.0.

### 3. Cambiá la marca visible

Estos son los archivos donde aparece el nombre del diario en la interfaz. Reemplazá `Argentina Post` por el nombre de tu país y `Argentina` por el país dentro del wordmark (el `<span>Post</span>` se mantiene):

| Archivo | Qué cambiar |
| --- | --- |
| [`components/Header.tsx`](components/Header.tsx) | `Wordmark`: `Argentina<span>Post</span>` y el `aria-label` del enlace de portada. |
| [`components/reader/Reader.tsx`](components/reader/Reader.tsx) | Wordmark, `aria-label`, títulos de `document.title`, enlace del pie y `source` (URL de tu repositorio). |
| [`components/local/LocalWriter.tsx`](components/local/LocalWriter.tsx) | `desk-wordmark` y el texto «será pública en …». |
| [`components/local/PublishedNotes.tsx`](components/local/PublishedNotes.tsx) | `<strong>` con el nombre y la URL del portal en «Abrir en el portal». |
| [`components/CreatorIdentity.tsx`](components/CreatorIdentity.tsx) | `aria-label` de la insignia **Cuenta oficial**. |
| [`app/layout.tsx`](app/layout.tsx) | `metadata.title.default`, `metadata.title.template`, `description` y `aria-label` del pie. |
| [`app/como-funciona/page.tsx`](app/como-funciona/page.tsx) | El `kicker` y las menciones al nombre. |
| [`app/creditos/page.tsx`](app/creditos/page.tsx) | La frase «Al instalar …». |
| [`design/portadas/build.mjs`](design/portadas/build.mjs) | Masthead, títulos y pie de las portadas de muestra. |
| [`app/icon.svg`](app/icon.svg) | Las iniciales del ícono (`AP` → `CP`). |
| [`README.md`](README.md) | Título, descripción y ejemplos de este archivo. |

### 4. Cambiá la configuración técnica

Estos valores no siempre son visibles, pero deben quedar consistentes. Para reducir riesgos podés **conservar los identificadores internos `argpost`** (usuario, base y credencial S3) y cambiar solo lo público.

| Archivo | Qué cambiar |
| --- | --- |
| [`package.json`](package.json) / [`package-lock.json`](package-lock.json) | `"name": "argentina-post"` → `"colombia-post"` (en ambas apariciones). |
| [`compose.yaml`](compose.yaml) | `name:`, `S3_BUCKET`, nombres de imagen (`argentina-post-local:0.1`) y, si los cambiás, `DATABASE_URL`, `POSTGRES_DB`, `POSTGRES_USER` y el healthcheck. |
| [`scripts/respaldo.sh`](scripts/respaldo.sh) / [`scripts/restaurar.sh`](scripts/restaurar.sh) | Si cambiás el usuario o la base `argpost`, actualizá también estos scripts. |
| [`lib/auth-api.ts`](lib/auth-api.ts) | `rpName` de las llaves de acceso (WebAuthn). |
| [`lib/catalog.ts`](lib/catalog.ts) | `zone` (zona horaria), el ámbito `Historia argentina` y el locale `es-AR`. |
| [`lib/feed.ts`](lib/feed.ts) | La zona horaria dentro de la consulta SQL de desempate. |
| [`scripts/seed.ts`](scripts/seed.ts) | El ámbito `Historia argentina` y la biografía de la edición de muestra. |
| [`supabase/migrations/20261206000100_publicaciones.sql`](supabase/migrations/20261206000100_publicaciones.sql) | El ámbito `Historia argentina` para que coincida con `lib/catalog.ts`. |
| [`supabase/migrations/20261207000100_creadores_y_likes.sql`](supabase/migrations/20261207000100_creadores_y_likes.sql) | La variante `argentinapost` dentro de la expresión regular que reserva nombres de administración. |
| [`lib/source-archive.ts`](lib/source-archive.ts) | El prefijo de carpeta del ZIP de código (`argentina-post/`). |
| [`app/codigo/route.ts`](app/codigo/route.ts) | El nombre del archivo descargable (`argentina-post.zip`). |
| [`scripts/lector-publico.mjs`](scripts/lector-publico.mjs) | El `<title>` del lector estático. |
| [`scripts/editor-local.mjs`](scripts/editor-local.mjs) | El `<title>` y el nombre del HTML dentro del ZIP. |
| [`scripts/editor-web.mjs`](scripts/editor-web.mjs) | La clave del ZIP (`Argentina Post - Editor.html`) y el `name` del manifiesto PWA. |
| [`scripts/editor-sw.js`](scripts/editor-sw.js) | El prefijo `cacheName` (`argentina-post-editor-`). |
| [`scripts/migrate.ts`](scripts/migrate.ts) / [`scripts/worker.ts`](scripts/worker.ts) | Mensajes de consola (opcional). |
| `app/api/[...path]/route.ts` | Texto del error registrado en consola (opcional). |
| [`components/local/project.json`](components/local/project.json) | URL y clave publicable de **tu** proyecto de Supabase. |
| [`workers/comentarios/index.js`](workers/comentarios/index.js) / [`workers/comentarios/README.md`](workers/comentarios/README.md) | Origen del portal, nombres del Worker y de la base D1. |
| [`tests/`](tests) | Referencias al nombre del ZIP del editor y a la URL del portal, si vas a ejecutar las pruebas. |

> **El formato de borrador** `argentina-post/borrador-local/1` en `LocalWriter.tsx` es interno. Si querés que los borradores circulen entre portales de la comunidad, dejalo igual; si tu portal es independiente, podés cambiarlo por tu slug.

### 5. Adaptá la localización

- Idioma y variante: reemplazá `es-AR` por la de tu país (por ejemplo `es-CO`, `es-MX`, `es-CL`) en `app/layout.tsx`, `components/local/LocalWriter.tsx`, `scripts/editor-local.mjs`, `scripts/editor-web.mjs`, `scripts/lector-publico.mjs` y `design/portadas/build.mjs`.
- Zona horaria: reemplazá `America/Argentina/Buenos_Aires` en `lib/catalog.ts` y `lib/feed.ts` (por ejemplo `America/Bogota`, `America/Mexico_City`, `America/Santiago`).
- Edición de muestra: las notas, fotografías y créditos de `scripts/seed.ts`, `lib/photos.json` y `public/edicion/` son de Argentina. Podés reemplazarlos por contenido de tu país o dejar la portada vacía y publicar desde el editor.

### 6. Configurá tus servicios

1. Creá **tu propio proyecto de Supabase** y ejecutá las migraciones (ver [Proyecto de Supabase](#proyecto-de-supabase)).
2. Actualizá `components/local/project.json` con tu URL y clave publicable.
3. Creá **tu propio Worker y base D1** para comentarios, o quitá el componente de comentarios si no lo usás.
4. Configurá tu dominio y asigná el origen HTTPS a `APP_ORIGIN` en `.env`.

### 7. Reconstruí y verificá

Después de cualquier cambio de marca o de `project.json`, regenerá los artefactos y comprobá que no queden referencias viejas:

```sh
rm -rf dist-lector
npm ci
npm run check
npm test
npm run build:lector
npm run editor:local
docker compose up -d --build
docker compose exec web npm run seed   # opcional: edición de muestra
```

Buscá referencias residuales (ignorá dependencias y artefactos):

```sh
grep -RIn --exclude-dir=node_modules --exclude-dir=.git --exclude-dir=dist-lector \
  -e "Argentina Post" -e "argentina-post" -e "argpost" .
```

Revisá <http://localhost:3000>, el lector estático y el editor antes de publicar. Cuando todo esté correcto, subí `dist-lector` o `public/descargas/lector-pages.zip` a Cloudflare y publicá tu `dist-lector`.

### 8. Sumate a la comunidad

Cuando tu portal esté en línea, abrí un issue o pull request en el repositorio principal para que quede registrado junto al resto de los portales **Post**. Mantené el sufijo **Post** en el nombre y la licencia **AGPL-3.0** para que la red siga creciendo de forma abierta.

---

## Arquitectura

Next.js y TypeScript sirven las páginas públicas y la API. PostgreSQL guarda cuentas, sesiones, revisiones JSONB, interacciones y trabajos. Un proceso separado convierte documentos con Mammoth y videos con FFmpeg. Los archivos se guardan en SeaweedFS por S3.

- **Aplicación completa:** `app/`, `components/`, `lib/`, PostgreSQL, worker de medios.
- **Lector estático:** `components/reader/` compilado a `dist-lector` para Cloudflare.
- **Editores:** `components/local/` para el editor portátil y la PWA.
- **Supabase:** fuente de lectura y publicación del lector y los editores estáticos.

Para usar otro servicio S3, configurá `S3_BUCKET`, `S3_ENDPOINT`, `S3_REGION` y las credenciales correspondientes. En desarrollo también se admite un directorio privado `MEDIA_DIR` al omitir `S3_BUCKET`.

---

## Portada y moderación

El orden depende del conteo de likes activos por nota. Un visitante puede dar un voto por navegador y retirarlo. Al ingresar, sus votos se incorporan a la cuenta sin duplicados. Un hash de la fecha local y del identificador desempata. La recomendación sortea un autor del cuartil inferior por likes públicos y luego una de sus notas. Incluye empates y conserva la elección elegible durante 30 minutos de navegación. Las publicaciones retiradas y los borradores quedan fuera de las consultas públicas. Las novedades usan la fecha de primera publicación y la fecha de seguimiento.

Para habilitar un moderador, obtené el identificador del enlace al perfil público y ejecutá:

```sh
docker compose exec web npm run moderador -- IDENTIFICADOR
```

El panel `/moderacion` permite resolver los reportes, ocultar notas y restaurarlas.

---

## Respaldos

Ejecutá desde el proyecto:

```sh
sh scripts/respaldo.sh carpeta-nueva
```

El proceso pausa las escrituras, copia PostgreSQL y los medios y reinicia los servicios. La copia contiene datos privados y debe guardarse con acceso restringido.

Para restaurar en un proyecto nuevo:

```sh
WEB_PORT=3100 sh scripts/restaurar.sh carpeta-nueva nombre-nuevo
```

Se verifica el contenido de los medios por SHA-256. Conservá la configuración de despliegue bajo tu control y probá la restauración antes del lanzamiento público.

---

## Pruebas

```sh
npm test    # reglas del documento
npm run check
```

La [prueba de permisos de Supabase](tests/supabase-publicaciones.sql) se ejecuta con `psql` en una base de desarrollo con el esquema instalado. Comprueba lectura pública, cambios exclusivos del autor y protección frente a correcciones de una revisión antigua. Revierte los datos de prueba al terminar.

---

## Licencias

El software se distribuye bajo **AGPL-3.0**, incluida en [LICENSE](LICENSE). Los autores conservan los derechos de sus publicaciones. Las imágenes de muestra mantienen las licencias indicadas en [`lib/photos.json`](lib/photos.json) y en la página de créditos.

Si modificás y desplegás este proyecto, la AGPL-3.0 exige publicar el código fuente de tu versión. Mantener la licencia es parte del acuerdo de la comunidad **Post**.

---

## Comunidad y contribuciones

- Todos los portales comparten el sufijo **Post** y la misma base técnica.
- Se aceptan mejoras que sirvan a toda la red: rendimiento, accesibilidad, moderación, editores, seguridad y localización.
- Para proponer un nuevo país, replicá el proyecto con tu propio despliegue y avisá en el repositorio principal.
- Reportá problemas y sugerencias en <https://github.com/ArgentinaPost-Oficial/Argentina-Post/issues>.

## Portal con SEO y editor instalable

Para activar el HTML generado en Cloudflare, usá la configuración de `wrangler.jsonc` y ejecutá `npx wrangler deploy` desde la raíz con la cuenta propietaria. El ZIP estático sigue funcionando por separado, pero las rutas con títulos, los metadatos por artículo y `/sitemap.xml` requieren el Worker. Publicá también el Worker de comentarios para aplicar allí la reserva del nombre oficial.

El lector comparte fuentes con el editor web. Las fuentes y el papel se guardan en la caché de la aplicación para escribir sin conexión. El editor portátil sigue siendo autónomo. En Redacción podés activar Concentración para ocultar los paneles y volver a mostrar las herramientas antes de publicar.

## Activar la única cuenta oficial

1. Aplicá las migraciones de Supabase en orden una sola vez. Si ya tenés las tablas y los perfiles, aplicá únicamente la migración nueva de diciembre 13.
2. Desde un navegador de confianza y un perfil de navegador nuevo, creá una cuenta POST con nombre provisional. Guardá el código de recuperación en un gestor de contraseñas. No lo envíes a nadie.
3. En Mi perfil → Datos de mi cuenta, copiá el ID público de ese perfil nuevo. Verificá que no tenga publicaciones ni recuperaciones.
4. Solo el dueño del proyecto debe ejecutar en el SQL Editor de Supabase `select post_private.designate_admin('UUID_VERIFICADO'::uuid)` sustituyendo el marcador por el ID. Recargá el editor para comprobar la insignia.

La designación no da permisos de moderación. La función privada de rotación recibe el SHA-256 binario del código nuevo de 64 caracteres hexadecimales y desvincula las sesiones recuperadas. La sesión de origen sigue activa. El código anterior guardado en el navegador no se actualiza automáticamente.

### Actividad y borradores

En **Publicaciones** podés consultar el total de artículos, los Me gusta acumulados, las categorías utilizadas y los borradores de este dispositivo. La búsqueda filtra los títulos y el selector ordena las fechas. El perfil público muestra la actividad de la firma desde su primera publicación disponible. Los filtros del autor permiten recorrer una categoría sin salir del perfil.

En **Borradores** podés abrir un texto o duplicarlo. Una copia obtiene un identificador nuevo, así que al publicarla no se reemplaza el artículo original. En la revisión de la nota podés alternar entre una vista estrecha y otra de escritorio. Antes de cambiar de dispositivo, exportá un JSON. El acceso a tu cuenta recupera las publicaciones, pero los borradores siguen en el navegador.

La versión 2 de IndexedDB conserva los borradores anteriores y separa los archivos al volver a guardar. Si tenés varias ventanas de una versión anterior abiertas, cerralas antes de actualizar. El editor portátil y los JSON conservan todos los archivos incluidos. La copia publicada queda en Supabase. El Worker entrega los archivos de una nota a través de rutas por revisión y admite solicitudes parciales de video. Las publicaciones nuevas incluyen una representación liviana para que el lector obtenga el texto sin descargar el video. Al final de una lectura aparecen hasta tres artículos de la misma categoría, priorizando el mismo ámbito entre los ocho con más Me gusta. Si no hay coincidencias, se omite la sección.
