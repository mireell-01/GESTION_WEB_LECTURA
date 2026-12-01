#!/usr/bin/env bash
# Copia de seguridad diaria (cron a las 03:30): la base PostgreSQL y los archivos subidos.
# Guarda 14 días en /var/backups/lectoaventura. Para tener una copia fuera del servidor, descárgala
# de vez en cuando (ver LEEME.md): si el servidor se pierde, las copias guardadas dentro se pierden con él.
set -euo pipefail

DESTINO=/var/backups/lectoaventura
FECHA="$(date +%F)"

install -d -m 0700 "$DESTINO"
sudo -u postgres pg_dump --format=custom lectoaventura > "$DESTINO/base-$FECHA.dump"
tar -czf "$DESTINO/archivos-$FECHA.tar.gz" -C /srv/lectoaventura datos
chmod 0600 "$DESTINO"/*
find "$DESTINO" -type f -mtime +14 -delete
echo "Copia lista: $DESTINO (base-$FECHA.dump y archivos-$FECHA.tar.gz)"
