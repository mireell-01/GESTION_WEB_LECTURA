#!/usr/bin/env bash
# Trae la última versión de la rama, la compila y reinicia los servicios. Comprueba el pulso al final.
#
# Uso (en el servidor):  sudo bash /srv/lectoaventura/app/infra/oracle/actualizar.sh
set -euo pipefail

RAMA="${RAMA:-main}"
APP=/srv/lectoaventura/app
AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

[[ $EUID -eq 0 ]] || { echo "Ejecuta con sudo"; exit 1; }

echo "==> Copia de seguridad antes de actualizar"
/usr/local/bin/lectoaventura-respaldo

echo "==> Trayendo la versión nueva ($RAMA)"
sudo -u lectoaventura git -C "$APP" fetch origin "$RAMA"
sudo -u lectoaventura git -C "$APP" checkout -q "$RAMA"
sudo -u lectoaventura git -C "$APP" pull --ff-only origin "$RAMA"

echo "==> Compilando"
bash "$AQUI/compilar.sh"

echo "==> Reiniciando"
systemctl restart lectoaventura-api lectoaventura-web

for _ in $(seq 1 30); do
  if curl -fsS http://127.0.0.1:3001/api/v1/salud >/dev/null 2>&1; then
    echo "✔ Actualizado: la API y la base de datos responden."
    exit 0
  fi
  sleep 2
done
echo "✘ La API no responde. Revisa: sudo journalctl -u lectoaventura-api -n 50"
exit 1
