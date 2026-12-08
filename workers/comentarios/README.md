# Comentarios de Argentina Post

El Worker `argentina-post-comentarios` atiende GET y POST en la ruta de cada UUID de publicación. El portal envía texto plano y un identificador por envío. Antes de leer o escribir, el Worker comprueba en la vista pública de Supabase que el artículo existe.

El binding D1 `DB` apunta a `argentina-post-comentarios`. La estructura se instala con `schema.sql`. Configurar `SUPABASE_URL` y `PUBLIC_KEY` con los valores públicos del editor, y `SALT` como secreto aleatorio del Worker. El origen del portal está definido en `index.js`. La clave temporal de control de frecuencia permite una escritura por intervalo de 30 segundos por dirección IP. La tabla guarda su hash.

Para moderar un comentario, localizar su fila por artículo y número de secuencia en la consola D1. Se puede retirar individualmente por su clave primaria `seq`.
