# LectoAventura en Railway (gratis, sin tarjeta)

Dos servicios gratuitos:

| Servicio | Para qué | Gratis |
|---|---|---|
| **Railway** | La app (web + API en un solo servicio) y la base de datos PostgreSQL | 5 dólares de uso de regalo los primeros 30 días; después, 5 dólares de uso cada mes |
| **Brevo** | Los correos (verificar cuenta, recuperar contraseña) | 300 correos al día |

No pagas nada: es saldo de regalo. Si un mes se acaba, la app se pausa hasta el mes siguiente; sin tarjeta no hay
cobro. Railway bloquea el correo por SMTP en sus planes gratuitos, por eso el correo sale por la **API de Brevo**.

> Las claves y las conexiones las escribes **solo tú**, en la página de cada servicio. No se pegan en el chat, ni
> en capturas, ni en el repositorio.

## Paso 0 · Unir la rama a `main`

Railway publica lo que está en `main`. Une el pull request de esta rama (con los 5 controles en verde).

## Paso 1 · La clave del correo en Brevo

1. Entra en https://www.brevo.com → **Sign up free** → confirma tu correo y completa tu perfil si te lo pide.
2. **Senders, Domains & Dedicated IPs → Senders → Add a sender**: el correo desde el que saldrán los mensajes.
   Lo mejor es una cuenta de tu dominio del cPanel (por ejemplo `no-responder@tudominio.com`) y autenticar el dominio
   en **Domains** copiando en el **Zone Editor** del cPanel los registros que Brevo muestra. Con tu correo personal
   también funciona, pero algunos mensajes pueden caer en spam.
3. Arriba a la derecha → **SMTP & API** → pestaña **API Keys** → **Generate a new API key** (nombre:
   `lectoaventura`). La clave se muestra **una sola vez**: tenla a mano para el paso 3.

## Paso 2 · El proyecto en Railway

1. Entra en https://railway.com → **Login** → **GitHub**. Si Railway te pide verificar tu cuenta, hazlo (sin
   verificar, limita la conexión a internet de la app).
2. **New Project → Deploy from GitHub repo** → elige `GESTION_WEB_LECTURA` (dale acceso **solo** a ese
   repositorio). Empezará a compilar y fallará: es normal, todavía no tiene su configuración.
3. En el mismo proyecto: **+ Create → Database → PostgreSQL**. Aparece un servicio `Postgres` al lado de la app.

## Paso 3 · Configurar la app

Haz clic en el servicio de la app (el que se llama como el repositorio):

1. **Settings → Build → Custom Build Command:** `bash infra/nube/compilar.sh`
2. **Settings → Deploy → Custom Start Command:** `node infra/nube/iniciar.mjs`
3. **Settings → Deploy → Healthcheck Path:** `/api/v1/salud`

   Revisa que cada uno quede **exactamente** así: al escribir un comando con `.sh`, Railway a veces le agrega
   por su cuenta `chmod +x … && sh …`, o repite el texto. Si pasa, bórralo todo (Ctrl + A, Suprimir) y escríbelo de
   nuevo. Railway instala solo las dependencias con la versión de Node del archivo `.nvmrc` (22).
4. **Settings → Networking → Generate Domain** (acepta el puerto que sugiere). Te da una dirección como
   `https://lectoaventura-production.up.railway.app`.
5. **Settings → Deploy → Serverless → Enable Serverless**: se duerme cuando nadie la usa y así el saldo alcanza.
6. Un secreto para las sesiones: en PowerShell escribe el comando de abajo y copia lo que muestra (no lo compartas):

   ```powershell
   node -e "console.log(require('crypto').randomBytes(48).toString('base64'))"
   ```

7. **Variables → Raw Editor**, pega esto y reemplaza lo que está entre `< >`:

   ```
   DATABASE_URL=${{Postgres.DATABASE_URL}}
   JWT_SECRET=<el secreto del punto 6>
   BREVO_API_KEY=<la clave API de Brevo>
   CORREO_REMITENTE=LectoAventura <el-correo-que-verificaste-en-Brevo>
   TRUST_PROXY=2
   NEXT_PUBLIC_RESPONSABLE_DATOS=<tu nombre o el de la institución>
   NEXT_PUBLIC_CORREO_PRIVACIDAD=<un correo para consultas de privacidad>
   ```

8. **Deploy** (o **Apply changes**). La primera vez tarda de 5 a 10 minutos: instala, compila y, al arrancar,
   prepara la base de datos (migraciones).
9. Comprueba `https://<tu-dirección>/api/v1/salud` → debe decir `{"estado":"ok","baseDeDatos":"ok"}`.

## Paso 4 · Tu cuenta de administración y las lecturas (desde tu computadora)

1. En Railway, servicio **Postgres → Settings → Networking → Public Networking → Enable** (habilita una entrada
   desde internet solo mientras cargas). Luego **Postgres → Variables** → copia **DATABASE_PUBLIC_URL**.
2. Abre PowerShell en la carpeta del proyecto (no compartas pantalla en este paso):

   ```powershell
   $env:DATABASE_URL = (Read-Host "Pega DATABASE_PUBLIC_URL") + "?sslmode=require"
   $env:API_URL = "https://<tu-dirección>/api/v1"
   ```

3. Tu cuenta de administración (llega un correo para elegir tu contraseña):

   ```powershell
   node apps/api/scripts/invitar-cuenta-backoffice.mjs --email tu-correo@ejemplo.com --nombre "Tu nombre" --rol ADMIN_PLATAFORMA --remoto
   ```

4. Las lecturas y misiones (tarda varios minutos; si se corta, vuelve a correrlo: lo ya publicado se salta):

   ```powershell
   node apps/api/scripts/publicar-cuentos.mjs --remoto
   ```

5. **Cierra esa ventana de PowerShell** y en Railway vuelve a **desactivar Public Networking** de Postgres.

Si un comando dice algo de un certificado, agrega `&sslaccept=accept_invalid_certs` al final de `DATABASE_URL`.
Los dos comandos se niegan a trabajar con la base de producción sin `--remoto`, sin `sslmode=require` o sin `https`.

## Paso 5 · Probar

1. Abre tu dirección. Si estaba dormida, la primera carga tarda unos segundos (puede mostrar un error 502 una vez:
   recarga la página).
2. Entra con tu correo y la contraseña que elegiste; el backoffice te pide configurar la verificación en dos pasos
   (Google Authenticator o Microsoft Authenticator).
3. **Control de seguridad:** en **Auditoría**, tu último ingreso debe mostrar **tu** IP pública: compárala con la de
   https://www.cual-es-mi-ip.net. Si es otra, LectoAventura está viendo la del balanceador de Railway (con
   `TRUST_PROXY="loopback, uniquelocal"` pasó eso: veía una 152…). `TRUST_PROXY=2` cuenta los dos intermediarios
   de confianza (el balanceador de Railway y la web) y toma la IP que agregó el balanceador, que nadie puede inventar.

## Mantenimiento

- **Actualizar:** cada cambio que se une a `main` se publica solo.
- **Ver errores:** servicio de la app → **Deployments** → **View logs**.
- **Saldo:** en **Usage** ves cuánto llevas gastado del mes.
- **Copia de seguridad** (cada semana; guárdala en Documentos, **nunca** dentro del proyecto): habilita Public
  Networking como en el paso 4 y:

  ```powershell
  $env:DATABASE_URL = Read-Host "Pega DATABASE_PUBLIC_URL"
  & "C:\Program Files\PostgreSQL\17\bin\pg_dump.exe" $env:DATABASE_URL -Fc -f "$env:USERPROFILE\Documents\lectoaventura-$(Get-Date -Format yyyyMMdd).dump"
  ```

## Límites del plan gratuito (dilo al presentar)

- Con Serverless se duerme tras unos minutos sin uso; la primera visita después tarda unos segundos.
- Si el saldo del mes se acaba, la app se pausa hasta el mes siguiente.
- Las imágenes o audios subidos desde el backoffice se pierden al publicar una versión nueva (la app no tiene disco
  permanente). Las lecturas del contenido inicial no usan archivos subidos. La base de datos sí es permanente.
- Es para mostrar y probar. Para usarla con niños de verdad: plan de pago o un servidor propio, y que la política de
  privacidad diga que los datos se guardan en servidores de EE. UU., como pide la Ley 29733.
