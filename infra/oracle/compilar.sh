#!/usr/bin/env bash
# Instala dependencias, aplica las migraciones de la base y compila la API y la web.
# Lo usan instalar.sh y actualizar.sh. Corre como el usuario lectoaventura.
#
# De los archivos de configuración se leen solo las variables que hacen falta, sin interpretarlos como guion
# (una contraseña con $ o comillas no debe romper nada ni ejecutarse).
set -euo pipefail

APP=/srv/lectoaventura/app
CONF=/etc/lectoaventura

[[ $EUID -eq 0 ]] || { echo "Ejecuta con sudo"; exit 1; }

# Valor de una variable en un archivo KEY=valor (sin comillas alrededor).
valor() {
  local linea
  linea="$(grep -m1 "^$2=" "$1" || true)"
  linea="${linea#*=}"
  linea="${linea%\"}"
  printf '%s' "${linea#\"}"
}

DATABASE_URL="$(valor "$CONF/api.env" DATABASE_URL)"
API_URL="$(valor "$CONF/web.env" API_URL)"
RESPONSABLE="$(valor "$CONF/web.env" NEXT_PUBLIC_RESPONSABLE_DATOS)"
CORREO_PRIVACIDAD="$(valor "$CONF/web.env" NEXT_PUBLIC_CORREO_PRIVACIDAD)"

cd "$APP"
# Las dependencias de desarrollo hacen falta para compilar: npm ci sin NODE_ENV=production.
sudo -u lectoaventura env -u NODE_ENV npm ci --no-audit --no-fund
sudo -u lectoaventura npm run prisma:generate --workspace @lectoaventura/api
sudo -u lectoaventura env DATABASE_URL="$DATABASE_URL" bash -c 'cd apps/api && npx prisma migrate deploy'
sudo -u lectoaventura npm run build --workspace @lectoaventura/api
sudo -u lectoaventura env NODE_ENV=production API_URL="$API_URL" \
  NEXT_PUBLIC_RESPONSABLE_DATOS="$RESPONSABLE" NEXT_PUBLIC_CORREO_PRIVACIDAD="$CORREO_PRIVACIDAD" \
  npm run build --workspace @lectoaventura/web
