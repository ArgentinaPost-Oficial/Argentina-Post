#!/bin/sh
set -eu
umask 077
target=${1:?Indicá un directorio nuevo para el respaldo}
mkdir "$target"
target=$(cd "$target" && pwd)
docker compose stop web worker
trap 'docker compose start web worker >/dev/null' EXIT
docker compose exec -T db pg_dump -Fc -U argpost argpost > "$target/base.dump"
docker compose run --rm -T --no-deps --user "$(id -u):$(id -g)" -v "$target:/respaldo" web ./node_modules/.bin/tsx scripts/medios-archivo.ts exportar /respaldo/medios
