#!/usr/bin/env bash
# Compilación en Render (la ejecuta Render en cada publicación; ver render.yaml).
# El plan gratuito no tiene "pre-deploy", así que las migraciones de la base se aplican aquí, antes de compilar.
# Si algo falla, Render no publica la versión nueva y deja funcionando la anterior.
set -euo pipefail

echo "==> Dependencias"
# Sin NODE_ENV=production: las herramientas de compilación (Nest, TypeScript) son dependencias de desarrollo.
npm ci --no-audit --no-fund

echo "==> Cliente de la base de datos y migraciones"
npm run prisma:generate --workspace @lectoaventura/api
(cd apps/api && npx prisma migrate deploy)

echo "==> API"
npm run build --workspace @lectoaventura/api

echo "==> Web"
NODE_ENV=production npm run build --workspace @lectoaventura/web
