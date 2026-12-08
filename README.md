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

Para actualizar un proyecto que ya publica, ejecutá **una vez** la [migración de creadores y likes](supabase/migrations/20261207000100_creadores_y_likes.sql) en el SQL Editor del proyecto. Conserva los artículos y sus identificadores y crea un perfil por autor existente. Después actualizá el lector y el editor. El proyecto usa **Allow anonymous sign-ins** de Supabase Auth para crear sesiones privadas sin pedir correo. La cuenta POST queda vinculada al perfil mediante un código de recuperación.

Abrí el HTML actualizado en la misma ubicación y navegador del editor anterior para conservar la sesión de tus notas existentes. Creá la cuenta con tu nombre, descripción opcional y foto o avatar opcional. Guardá el código privado fuera del navegador. En otra computadora usá **Recuperar mi cuenta** con ese código. Los JSON de borrador se pueden compartir sin dar acceso al perfil. La primera alta y recuperación requieren conexión. Después podés redactar y guardar borradores sin conexión. **Mis publicaciones** permite abrir una nota directamente de Supabase, corregirla bajo el mismo enlace, o retirarla con confirmación.

### Cuenta oficial

Desde el editor que controlás, creá o completá tu perfil con un nombre provisorio y guardá su código privado. Copiá **Datos de mi cuenta → ID del creador**. Como propietario del proyecto, ejecutá en el SQL Editor lo siguiente, reemplazando el marcador por **tu propio UUID**:

```sql
select post_private.designate_admin('TU-UUID-DE-CREADOR'::uuid);
```

Al recargar, tu perfil y tus notas muestran la insignia **Cuenta oficial**. Solo una cuenta puede recibirla. La activación requiere acceso administrativo a Supabase. Los nombres visibles comunes pueden repetirse. La reserva contempla mayúsculas, acentos, espacios, puntuación, formas Unicode compatibles y sustituciones visuales habituales. La insignia proviene del identificador autorizado en la base.

La [prueba de permisos](tests/supabase-publicaciones.sql) se ejecuta con psql en una base de desarrollo con el esquema instalado. Comprueba lectura pública, cambios exclusivos del autor y protección frente a correcciones de una revisión antigua. Revierte los datos de prueba al terminar.

## Portada pública en Cloudflare Pages

La portada consulta las notas publicadas en Supabase, con acceso público de lectura. Cada nota conserva su enlace `/articulo/<uuid>` cuando el autor la corrige. La portada ordena por likes con desempate por fecha. La firma enlaza al perfil público, que lista las notas por fecha. Cada visitante puede dar o retirar un like sin registrarse; la identificación se guarda en el navegador y puede cambiar al borrar sus datos.

Ejecutá `npm ci` y `npm run build:lector` para generar `dist-lector`. En Cloudflare Pages podés usar esa carpeta como directorio de salida o subir el [ZIP para Direct Upload](public/descargas/lector-pages.zip). El ZIP contiene el sitio compilado y tiene `index.html` en la raíz. El archivo `_redirects` del ZIP sirve la portada en las rutas de artículos y conserva la dirección de la nota, tanto en Pages como en Workers con recursos estáticos.

## Editor instalable del portal

El botón **Abrir editor** lleva a `/editor/`. Abrilo una vez con conexión y esperá el aviso **Disponible sin conexión**. Podés instalarlo desde el menú del navegador. Redacción guarda los borradores y las fotos en este dispositivo. **Exportar borrador** permite guardar una copia en archivo. Para migrar del editor descargable, recuperá la cuenta con tu código privado y usá **Abrir borrador** para importar el JSON.

Ejecutá `npm run build:lector` y desplegá `public/descargas/lector-pages.zip` en el Worker. El mismo ZIP contiene la portada y el editor. Las nuevas versiones se preparan en segundo plano. Cerrá todas las ventanas del editor y volvé a abrirlo, o elegí **Guardar y actualizar** en Redacción. Publicar y relanzar requieren conexión.

## Editor local descargable

Podés [descargar el editor portátil](https://github.com/ArgentinaPost-Oficial/Argentina-Post/raw/refs/heads/main/public/descargas/editor-local.zip). Con las dependencias del proyecto instaladas, ejecutá `npm run editor:local` para generar `public/descargas/editor-local.zip`. Descomprimí el ZIP y abrí el HTML en tu navegador. Podés escribir sin conexión, añadir hasta seis imágenes JPG, PNG o WebP de hasta 12 MB cada una y guardar el texto con sus fotos en un archivo `.argpost.json` y volver a abrirla. Las fotos se comprimen en el navegador y se publican junto con el cuerpo de la nota en Supabase. La portada solo descarga los resúmenes. En el editor podés mover las fotos, cambiar su ancho y añadir un epígrafe y texto alternativo. El nombre de autor se guarda dentro del borrador. Esta primera prueba usa guardado manual.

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
