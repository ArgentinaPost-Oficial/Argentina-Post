#!/bin/sh
set -eu
src=${1:?Indicá el directorio del respaldo}
project=${2:?Indicá el nombre de un proyecto Compose nuevo}
src=$(cd "$src" && pwd)
test -f "$src/base.dump" && test -f "$src/medios/manifest.json"
if [ -n "$(docker compose -p "$project" ps -aq)" ] || [ -n "$(docker volume ls -q --filter "label=com.docker.compose.project=$project")" ]; then
  echo "Elegí un nombre de proyecto sin contenedores ni volúmenes previos." >&2
  exit 1
fi
docker compose -p "$project" up -d --wait db objetos
docker compose -p "$project" exec -T db pg_restore --exit-on-error --no-owner -U argpost -d argpost < "$src/base.dump"
docker compose -p "$project" build web
docker compose -p "$project" run --rm -T --no-deps --user "$(id -u):$(id -g)" -v "$src:/respaldo:ro" web ./node_modules/.bin/tsx scripts/medios-archivo.ts restaurar /respaldo/medios
docker compose -p "$project" up -d web worker
