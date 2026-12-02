# LectoAventura en Render (gratis, sin tarjeta)

Tres servicios gratuitos, cada uno con su parte:

| Servicio | Para qué | Límite gratis |
|---|---|---|
| **Render** | La app (web + API en un solo servicio) | Se «duerme» tras 15 min sin visitas y tarda ~1 min en despertar |
| **Neon** | La base de datos PostgreSQL | 1 GB y 100 horas de cómputo al mes |
| **Brevo** | Los correos (verificar cuenta, recuperar contraseña) | 300 correos al día |

> Las contraseñas, la conexión de la base y la clave del correo las escribes **solo tú**, en la página de cada
> servicio. No se pegan en el chat, ni en capturas, ni en el repositorio.

## Paso 0 · Unir la rama a `main`

Render publica lo que está en `main`. Une primero el pull request de esta rama (con los 5 controles en verde).

## Paso 1 · La base de datos en Neon

1. Entra en https://neon.tech → **Sign up** → **Continue with GitHub** (o Google).
2. **Create project**: nombre `lectoaventura`, versión de PostgreSQL **17**, región **AWS US East 1 (N. Virginia)**
   (la misma zona que Render).
3. En el panel del proyecto → **Connect** → desactiva **Connection pooling** → copia la **connection string**.
   Debe terminar con `sslmode=require` y no llevar `-pooler` en la dirección. Guárdala un momento (la pegarás en Render).

## Paso 2 · El correo en Brevo

1. Entra en https://www.brevo.com → **Sign up free** → confirma tu correo.
2. **Senders, Domains & Dedicated IPs → Senders → Add a sender**: el correo desde el que saldrán los mensajes.
   - Lo mejor: una cuenta de tu dominio del cPanel (por ejemplo `no-responder@tudominio.com`) y, en **Domains**,
     autenticar el dominio copiando en el **Zone Editor** del cPanel los registros que Brevo te muestra. Así los
     correos no caen en spam.
   - Rápido: tu propio correo personal (puede que algunos mensajes lleguen a spam).
3. Arriba a la derecha → **SMTP & API** → pestaña **SMTP** → **Generate a new SMTP key**. Anota el **Login**
   (algo como `xxxx@smtp-brevo.com`) y la **clave**. La clave se muestra una sola vez.

## Paso 3 · La app en Render

1. Entra en https://render.com → **Get Started** → **GitHub**. Cuando GitHub pregunte, da acceso **solo** al
   repositorio `GESTION_WEB_LECTURA`.
2. **New → Blueprint** → elige `GESTION_WEB_LECTURA`. Render lee el archivo `render.yaml` y muestra el servicio
   `lectoaventura` (plan **Free**).
3. Te pide estos valores:

   | Variable | Qué poner |
   |---|---|
   | `DATABASE_URL` | La connection string de Neon (paso 1) |
   | `SMTP_USER` | El **Login** SMTP de Brevo |
   | `SMTP_PASS` | La **clave** SMTP de Brevo |
   | `CORREO_REMITENTE` | `LectoAventura <el-correo-del-paso-2>`, con el remitente que verificaste en Brevo |
   | `NEXT_PUBLIC_RESPONSABLE_DATOS` | Quién responde por los datos (tu nombre o la institución) |
   | `NEXT_PUBLIC_CORREO_PRIVACIDAD` | El correo para consultas de privacidad |

   `JWT_SECRET` lo genera Render solo; lo demás ya viene en `render.yaml`.
4. **Deploy Blueprint**. La primera vez tarda de 10 a 15 minutos: instala, prepara la base (migraciones) y compila.
5. Cuando diga **Live**, arriba aparece tu dirección, por ejemplo `https://lectoaventura.onrender.com`. Comprueba
   `https://lectoaventura.onrender.com/api/v1/salud` → debe decir `{"estado":"ok","baseDeDatos":"ok"}`.

## Paso 4 · Tu cuenta de administración y las lecturas (desde tu computadora)

Abre PowerShell en la carpeta del proyecto (no compartas pantalla en este paso: vas a pegar la conexión):

```powershell
$env:DATABASE_URL = Read-Host "Pega la conexión de Neon"
$env:API_URL = "https://lectoaventura.onrender.com/api/v1"
```

Primero tu cuenta de administración (llega un correo para elegir tu contraseña):

```powershell
node apps/api/scripts/invitar-cuenta-backoffice.mjs --email tu-correo@ejemplo.com --nombre "Tu nombre" --rol ADMIN_PLATAFORMA --remoto
```

Luego las lecturas y misiones (tarda varios minutos; si se corta, vuelve a correrlo: lo ya publicado se salta):

```powershell
node apps/api/scripts/publicar-cuentos.mjs --remoto
```

Al terminar, **cierra esa ventana de PowerShell** (así se borra la conexión de la memoria).

Los dos comandos se niegan a trabajar con la base de producción si falta `--remoto`, si la conexión no va cifrada
(`sslmode=require`) o si la dirección no es `https`.

## Paso 5 · Probar

1. Abre tu dirección. Si nadie la usó en 15 minutos, la primera carga tarda cerca de un minuto (está despertando).
2. Entra con tu correo y la contraseña que elegiste; el backoffice te pide configurar la verificación en dos pasos
   (Google Authenticator o Microsoft Authenticator).
3. **Control de seguridad:** en **Auditoría**, tu último ingreso debe mostrar tu IP pública (la de tu internet), no
   una que empiece con `10.`, `172.` o `127.`. Si ves una de esas, avisa antes de abrirla a otras personas.

## Mantenimiento

- **Actualizar:** cada cambio que se une a `main` se publica solo (Render compila y aplica las migraciones).
- **Ver errores:** en Render → servicio `lectoaventura` → **Logs**.
- **Copia de seguridad** (hazla cada semana; guárdala en Documentos, **nunca** dentro de la carpeta del proyecto):

  ```powershell
  $env:DATABASE_URL = Read-Host "Pega la conexión de Neon"
  & "C:\Program Files\PostgreSQL\17\bin\pg_dump.exe" $env:DATABASE_URL -Fc -f "$env:USERPROFILE\Documents\lectoaventura-$(Get-Date -Format yyyyMMdd).dump"
  ```

## Límites del plan gratuito (dilo al presentar)

- Se duerme a los 15 minutos sin visitas; la primera visita después tarda ~1 minuto.
- Las imágenes o audios que se suban desde el backoffice se pierden cuando Render reinicia el servicio (no tiene
  disco permanente). Las lecturas del contenido inicial no usan archivos subidos.
- Es para mostrar y probar. Para usarla con niños de verdad: plan de pago o un servidor propio (Oracle), y que la
  política de privacidad diga que los datos se guardan en servidores de EE. UU. (Render y Neon), como pide la
  Ley 29733 para el flujo transfronterizo de datos.
