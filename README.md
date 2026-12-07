# Argentina Post

Diario de publicación abierta en español. La lectura y los likes son públicos. Una cuenta POST permite publicar, seguir autores y recibir novedades. Los nombres visibles pueden repetirse. Se puede volver a ingresar con una clave del dispositivo o con el código privado de recuperación.

## Instalación

Requiere Node.js 24 para el configurador y Docker Compose v2 para los servicios. Desde esta carpeta, ejecutá:

```sh
node scripts/configurar.mjs
docker compose up -d --build
```

Abrí http://localhost:3000. La instalación comienza con una portada vacía. Para cargar las doce notas ilustrativas y sus fotografías acreditadas, ejecutá `docker compose exec web npm run seed`. La carga es repetible. Para publicar en un dominio, configurá HTTPS en el proxy inverso y asigná ese origen a APP_ORIGIN en .env. Reiniciá los servicios con `docker compose up -d`. Los nombres y las firmas públicas no sirven como credenciales. Guardá el código de recuperación antes de cerrar la sesión.

## Proyecto de Supabase

El proyecto de publicaciones usa `https://intuqcyzgscfhyjkdnjr.supabase.co`. Para instalar el esquema por primera vez, abrí **SQL Editor → New query** en ese proyecto, copiá el [SQL de instalación](supabase/migrations/20261206000100_publicaciones.sql) completo y pulsá **Run**. La instalación se aplica en una transacción. En **Table Editor** deben aparecer `post_topics` (27 ámbitos en nueve categorías) y `post_publications` (vacía al instalar).

Las filas de `post_publications` son públicas. Los borradores se guardan en el dispositivo. El editor portátil envía la copia al confirmar la publicación con una sesión de Supabase Auth y la bajada preparada por `excerpt`. PostgreSQL asigna el propietario desde esa sesión. Para corregir o retirar una publicación, el cliente debe filtrar por su identificador y por la revisión que abrió. Si la operación afecta cero filas, debe volver a leer la versión vigente. En **Authentication → Sign In / Providers**, activá **Allow anonymous sign-ins** para que el autor pueda publicar con su nombre. El editor usa la clave pública del proyecto. La lectura y el guardado local funcionan sin sesión.

Para publicar, abrí el HTML descargado y tu borrador, elegí **Publicar**, revisá el contenido y pulsá **Confirmar publicación**. Guardá de nuevo el JSON después de publicar o corregir: contiene el identificador y la revisión. Conservá ese archivo actualizado, el HTML en su misma ubicación y los datos del navegador en el que publicaste. La sesión de autor está en ese navegador; la recuperación en otro dispositivo está pendiente.

La [prueba de permisos](tests/supabase-publicaciones.sql) se ejecuta con psql en una base de desarrollo con el esquema instalado. Comprueba lectura pública, cambios exclusivos del autor y protección frente a correcciones de una revisión antigua. Revierte los datos de prueba al terminar.

## Portada pública en Cloudflare Pages

La portada consulta las notas publicadas en Supabase, con acceso público de lectura. Cada nota conserva su enlace `/articulo/<uuid>` cuando el autor la corrige. La edición inicial permite navegar por categorías y enumera las notas por fecha de publicación.

Ejecutá `npm ci` y `npm run build:lector` para generar `dist-lector`. En Cloudflare Pages podés usar esa carpeta como directorio de salida o subir el [ZIP para Direct Upload](public/descargas/lector-pages.zip). El ZIP contiene el sitio compilado y tiene `index.html` en la raíz. El archivo `_redirects` del ZIP sirve la portada en las rutas de artículos y conserva la dirección de la nota, tanto en Pages como en Workers con recursos estáticos.

## Prueba del editor local

Podés [descargar el editor portátil](https://github.com/ArgentinaPost-Oficial/Argentina-Post/raw/refs/heads/main/public/descargas/editor-local.zip). Con las dependencias del proyecto instaladas, ejecutá `npm run editor:local` para generar `public/descargas/editor-local.zip`. Descomprimí el ZIP y abrí el HTML en tu navegador. Podés escribir sin conexión, guardar una nota de texto con formato en un archivo `.argpost.json` y volver a abrirla. El nombre de autor se guarda dentro del borrador. Esta primera prueba usa guardado manual.

## Editor e importaciones

El editor guarda borradores y publica revisiones bajo el mismo enlace. Admite títulos, estilos, tablas, enlaces, imágenes de hasta 12 MB y videos de hasta 70 MB y cinco minutos. Los medios se pueden reordenar, alinear y redimensionar. La bajada automática se toma del cuerpo o del epígrafe.

Word y Google Docs se convierten en borradores editables. Se puede subir un .docx de hasta 15 MB o importar el enlace de un documento de Google accesible públicamente. Para usar el selector de documentos privados, habilitá Google Drive API y Google Picker API en un proyecto de Google Cloud. Creá un cliente OAuth de aplicación web, registrá el origen HTTPS del diario y configurá GOOGLE_CLIENT_ID, GOOGLE_API_KEY y GOOGLE_APP_ID (número del proyecto). Restringí la clave de navegador al origen y a las API correspondientes. El selector usa drive.file y el token solo se usa para exportar el documento elegido. La exportación de Google tiene un límite de 10 MB.

## Arquitectura y desarrollo

Next.js y TypeScript sirven las páginas públicas y la API. PostgreSQL guarda cuentas, sesiones, revisiones JSONB, interacciones y trabajos. Un proceso separado convierte documentos con Mammoth y videos con FFmpeg. Los archivos se guardan en SeaweedFS por S3. Para usar otro servicio S3, configurá S3_BUCKET, S3_ENDPOINT, S3_REGION y las credenciales correspondientes. En desarrollo también se admite un directorio privado MEDIA_DIR al omitir S3_BUCKET.

Con PostgreSQL, FFmpeg y una DATABASE_URL disponibles, ejecutá npm ci, npm run migrate y, en terminales distintas, npm run dev y npm run worker. npm test comprueba las reglas del documento. npm run build compila y comprueba los tipos. El código descargable se sirve en /codigo. La lista de fotografías, autores y licencias está en /creditos.

## Portada y moderación

El orden depende del conteo de likes activos por nota. Un visitante puede dar un voto por navegador y retirarlo. Al ingresar, sus votos se incorporan a la cuenta sin duplicados. Un hash de la fecha argentina y del identificador desempata. La recomendación sortea un autor del cuartil inferior por likes públicos y luego una de sus notas. Incluye empates y conserva la elección elegible durante 30 minutos de navegación. Las publicaciones retiradas y los borradores quedan fuera de las consultas públicas. Las novedades usan la fecha de primera publicación y la fecha de seguimiento.

Para habilitar un moderador, obtené el identificador del enlace al perfil público y ejecutá `docker compose exec web npm run moderador -- IDENTIFICADOR`. El panel /moderacion permite resolver los reportes, ocultar notas y restaurarlas.

## Respaldos

Ejecutá `sh scripts/respaldo.sh carpeta-nueva` desde el proyecto. El proceso pausa las escrituras, copia PostgreSQL y los medios y reinicia los servicios. La copia contiene datos privados y debe guardarse con acceso restringido. Para restaurar en un proyecto nuevo, usá `WEB_PORT=3100 sh scripts/restaurar.sh carpeta-nueva nombre-nuevo`. Se verifica el contenido de los medios por SHA-256. Conservá la configuración de despliegue bajo tu control y probá la restauración antes del lanzamiento público.

## Licencias

El software se distribuye bajo AGPL-3.0, incluida en LICENSE. Los autores conservan los derechos de sus publicaciones. Las imágenes de muestra mantienen las licencias indicadas en lib/photos.json y en la página de créditos.
