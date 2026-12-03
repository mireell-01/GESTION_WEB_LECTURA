#!/usr/bin/env bash
# Instala LectoAventura en un servidor Ubuntu (Oracle Cloud "Always Free", ARM o x86).
# Todo en una sola máquina: Nginx → web (Next.js, puerto 3002) → API (NestJS, puerto 3001) → PostgreSQL.
#
# Uso (en el servidor):
#   sudo bash instalar.sh lectoaventura.tudominio.com
#
# Se puede volver a correr sin romper nada: lo que ya está hecho se salta.
# Los secretos (clave de la base, JWT_SECRET) se generan aquí y nunca salen del servidor.
set -euo pipefail

DOMINIO="${1:?Escribe el subdominio. Ejemplo: sudo bash instalar.sh lectoaventura.midominio.com}"
REPO="${REPO:-https://github.com/mireell-01/GESTION_WEB_LECTURA.git}"
RAMA="${RAMA:-main}"
USUARIO=lectoaventura
BASE=/srv/lectoaventura
APP=$BASE/app
DATOS=$BASE/datos
CONF=/etc/lectoaventura
# Los demás archivos (servicios, Nginx, compilar.sh, respaldo.sh) se toman del código clonado en el paso 5.
AQUI="$APP/infra/oracle"

[[ $EUID -eq 0 ]] || { echo "Ejecuta el guion con sudo: sudo bash instalar.sh $DOMINIO"; exit 1; }
paso() { echo; echo "==> $*"; }

paso "1/10 Actualizando Ubuntu e instalando herramientas"
export DEBIAN_FRONTEND=noninteractive
echo 'iptables-persistent iptables-persistent/autosave_v4 boolean true' | debconf-set-selections
echo 'iptables-persistent iptables-persistent/autosave_v6 boolean true' | debconf-set-selections
apt-get update -y
apt-get upgrade -y
apt-get install -y curl git build-essential python3 ca-certificates gnupg openssl \
  nginx postgresql postgresql-contrib certbot python3-certbot-nginx unattended-upgrades iptables-persistent

paso "2/10 Node.js 22 (repositorio oficial de NodeSource, sin ejecutar guiones remotos)"
if ! command -v node >/dev/null || [[ "$(node -v)" != v22* ]]; then
  install -d -m 0755 /etc/apt/keyrings
  curl -fsSL https://deb.nodesource.com/gpgkey/nodesource-repo.gpg.key | gpg --dearmor --yes -o /etc/apt/keyrings/nodesource.gpg
  echo "deb [signed-by=/etc/apt/keyrings/nodesource.gpg] https://deb.nodesource.com/node_22.x nodistro main" > /etc/apt/sources.list.d/nodesource.list
  apt-get update -y
  apt-get install -y nodejs
fi
node -v

paso "3/10 Memoria de intercambio (2 GB) para compilar sin quedarse sin memoria"
if ! swapon --show | grep -q .; then
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
  grep -q '/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

paso "4/10 Usuario del sistema y carpetas"
id -u "$USUARIO" >/dev/null 2>&1 || useradd --system --create-home --home-dir "$BASE" --shell /usr/sbin/nologin "$USUARIO"
install -d -o "$USUARIO" -g "$USUARIO" -m 0750 "$BASE" "$DATOS"
install -d -o root -g "$USUARIO" -m 0750 "$CONF"

paso "5/10 Código de LectoAventura ($RAMA)"
if [[ ! -d $APP/.git ]]; then
  sudo -u "$USUARIO" git clone --branch "$RAMA" "$REPO" "$APP"
else
  sudo -u "$USUARIO" git -C "$APP" fetch origin "$RAMA"
  sudo -u "$USUARIO" git -C "$APP" checkout -q "$RAMA"
  sudo -u "$USUARIO" git -C "$APP" pull --ff-only origin "$RAMA"
fi

paso "6/10 Base de datos PostgreSQL"
CLAVE_BD=""
if [[ ! -f $CONF/api.env ]]; then
  CLAVE_BD="$(openssl rand -hex 24)"
  if sudo -u postgres psql -tAc "SELECT 1 FROM pg_roles WHERE rolname='$USUARIO'" | grep -q 1; then
    sudo -u postgres psql -qc "ALTER ROLE $USUARIO WITH LOGIN PASSWORD '$CLAVE_BD'"
  else
    sudo -u postgres psql -qc "CREATE ROLE $USUARIO WITH LOGIN PASSWORD '$CLAVE_BD'"
  fi
fi
sudo -u postgres psql -tAc "SELECT 1 FROM pg_database WHERE datname='lectoaventura'" | grep -q 1 \
  || sudo -u postgres psql -qc "CREATE DATABASE lectoaventura OWNER $USUARIO"

paso "7/10 Configuración (solo se crea la primera vez; tus cambios se respetan)"
if [[ ! -f $CONF/api.env ]]; then
  umask 077
  cat > "$CONF/api.env" <<EOF
# Configuración de la API. Solo la leen root y el usuario lectoaventura.
NODE_ENV=production
PORT=3001
DATABASE_URL=postgresql://$USUARIO:$CLAVE_BD@127.0.0.1:5432/lectoaventura?schema=public
JWT_SECRET=$(openssl rand -base64 48 | tr -d '\n')
WEB_ORIGIN=https://$DOMINIO
TRUST_PROXY=loopback
ALMACEN_DIR=$DATOS

# Correo (OBLIGATORIO: sin esto la API no arranca). Usa la cuenta no-responder de tu cPanel.
# Ejemplo: SMTP_HOST=mail.tudominio.com · SMTP_USER=no-responder@tudominio.com
#          CORREO_REMITENTE="LectoAventura <no-responder@tudominio.com>"   (entre comillas)
SMTP_HOST=
SMTP_PORT=465
SMTP_USER=
SMTP_PASS=
CORREO_REMITENTE=
EOF
fi
if [[ ! -f $CONF/web.env ]]; then
  umask 077
  cat > "$CONF/web.env" <<EOF
# Configuración de la web. Las variables NEXT_PUBLIC_* se fijan al compilar (después de cambiarlas: actualizar.sh).
NODE_ENV=production
API_URL=http://127.0.0.1:3001
NEXT_PUBLIC_RESPONSABLE_DATOS=
NEXT_PUBLIC_CORREO_PRIVACIDAD=
EOF
fi
chown root:"$USUARIO" "$CONF"/*.env
chmod 0640 "$CONF"/*.env

paso "8/10 Compilando (puede tardar unos minutos)"
bash "$AQUI/compilar.sh"

paso "9/10 Servicios, Nginx y cortafuegos"
install -m 0644 "$AQUI/lectoaventura-api.service" /etc/systemd/system/
install -m 0644 "$AQUI/lectoaventura-web.service" /etc/systemd/system/
systemctl daemon-reload
systemctl enable lectoaventura-api lectoaventura-web >/dev/null

sed "s/__DOMINIO__/$DOMINIO/g" "$AQUI/nginx.conf" > /etc/nginx/sites-available/lectoaventura
ln -sf /etc/nginx/sites-available/lectoaventura /etc/nginx/sites-enabled/lectoaventura
rm -f /etc/nginx/sites-enabled/default
nginx -t && systemctl reload nginx

# Las imágenes de Ubuntu de Oracle bloquean todo con iptables: se abren solo los puertos 80 y 443.
for puerto in 80 443; do
  if ! iptables -C INPUT -p tcp --dport "$puerto" -m state --state NEW -j ACCEPT 2>/dev/null; then
    pos="$(iptables -L INPUT --line-numbers | awk '/REJECT/ {print $1; exit}')"
    iptables -I INPUT "${pos:-1}" -p tcp --dport "$puerto" -m state --state NEW -j ACCEPT
  fi
done
netfilter-persistent save >/dev/null

paso "10/10 Copias de seguridad diarias y actualizaciones de seguridad automáticas"
install -m 0750 "$AQUI/respaldo.sh" /usr/local/bin/lectoaventura-respaldo
echo '30 3 * * * root /usr/local/bin/lectoaventura-respaldo' > /etc/cron.d/lectoaventura-respaldo
cat > /etc/apt/apt.conf.d/20auto-upgrades <<'EOF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
EOF

echo
echo "✔ Instalación lista."
if grep -q '^SMTP_HOST=$' "$CONF/api.env"; then
  echo "  Falta el correo: sudo nano $CONF/api.env  (completa SMTP_* y CORREO_REMITENTE)"
  echo "  Luego: sudo systemctl restart lectoaventura-api lectoaventura-web"
else
  systemctl restart lectoaventura-api lectoaventura-web
fi
echo "  Cuando el subdominio apunte a este servidor, pon el candado: sudo certbot --nginx -d $DOMINIO --redirect"
