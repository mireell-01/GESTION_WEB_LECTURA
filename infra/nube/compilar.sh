#!/usr/bin/env bash
# Compilación en la nube (Render o Railway; la ejecuta la plataforma en cada publicación).
# - Render (gratis, sin "pre-deploy"): las migraciones de la base se aplican aquí, antes de compilar.
# - Railway: la compilación no ve la base de datos (red privada); las migraciones las aplica iniciar.mjs al arrancar.
# Si algo falla, la plataforma no publica la versión nueva y deja funcionando la anterior.
set -euo pipefail

echo "==> Dependencias"
# Con las dependencias de desarrollo: las herramientas de compilación (Nest, TypeScript) lo son.
npm ci --include=dev --no-audit --no-fund

echo "==> Cliente de la base de datos"
npm run prisma:generate --workspace @lectoaventura/api
if [[ -z "${RAILWAY_PROJECT_ID:-}" ]]; then
  echo "==> Migraciones"
  (cd apps/api && npx prisma migrate deploy)
fi

echo "==> API"
npm run build --workspace @lectoaventura/api

echo "==> Web"
# La web le pasa /api a la API del mismo servicio; la dirección queda fija al compilar.
API_URL="${API_URL:-http://127.0.0.1:3001}" NODE_ENV=production npm run build --workspace @lectoaventura/web
