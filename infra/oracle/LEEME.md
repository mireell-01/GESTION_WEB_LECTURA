# LectoAventura en Oracle Cloud «Always Free»

Todo en un solo servidor gratuito: **Nginx → web (Next.js) → API (NestJS) → PostgreSQL**, con candado (https),
copias de seguridad diarias y actualizaciones de seguridad automáticas. La dirección pública es un subdominio del
cPanel que apunta a este servidor.

> Las contraseñas, la tarjeta y la llave privada son solo de la dueña de la cuenta: no se escriben en el chat, en
> capturas ni en el repositorio. Los secretos del sistema (clave de la base, JWT_SECRET) los genera el instalador
> dentro del servidor y nunca salen de ahí.

## Paso 1 · Cuenta de Oracle Cloud

En https://www.oracle.com/cloud/free/ → **Start for free**. Región de inicio (no se cambia después): la más
cercana a Perú, por ejemplo **Chile Central (Santiago)** o **Colombia Central (Bogotá)**. Al entrar, activar la
verificación en dos pasos (Oracle Mobile Authenticator).

## Paso 2 · Crear el servidor (solo recursos «Always Free Eligible»)

1. Menú ☰ → **Compute → Instances → Create instance**. Nombre: `lectoaventura`.
2. **Image and shape → Edit**:
   - Image: **Canonical Ubuntu 24.04** (la versión *aarch64*).
   - Shape: **Ampere → VM.Standard.A1.Flex**, **1 OCPU y 4 GB de memoria**. Debe decir *Always Free Eligible*.
     No pasar del límite gratuito: si se pasa, Oracle apaga la máquina.
3. **Networking**: dejar que cree la red (VCN) y marcar **Assign a public IPv4 address**.
4. **Add SSH keys → Generate a key pair for me → Save private key**. Guardar el archivo `.key` en
   `C:\Users\<tu usuario>\.ssh\` y no compartirlo nunca.
5. **Create**. Cuando diga *Running*, copiar la **Public IP address**.
6. Abrir la web al mundo: en la instancia → **Subnet** → **Default Security List** → **Add Ingress Rules**:
   Source CIDR `0.0.0.0/0`, protocolo TCP, puerto de destino `80`; y otra igual con `443`.

## Paso 3 · Apuntar el subdominio (en el cPanel)

cPanel → **Zone Editor** → en el dominio, **+ A Record** → Name: `lectoaventura` · Record: *la IP pública*.
Tarda de minutos a unas horas en propagarse.

## Paso 4 · Instalar (desde PowerShell en tu computadora)

Proteger la llave (Windows exige que solo tú puedas leerla):

```powershell
icacls "$env:USERPROFILE\.ssh\lectoaventura.key" /inheritance:r /grant:r "$($env:USERNAME):(R)"
```

Entrar al servidor:

```powershell
ssh -i "$env:USERPROFILE\.ssh\lectoaventura.key" ubuntu@IP_PUBLICA
```

Ya dentro del servidor:

```bash
curl -fsSLO https://raw.githubusercontent.com/mireell-01/GESTION_WEB_LECTURA/main/infra/oracle/instalar.sh
sudo bash instalar.sh lectoaventura.tudominio.com
```

Tarda unos minutos (instala Node.js 22, PostgreSQL, Nginx, compila y configura todo). Mientras la rama no esté en
`main`, se puede instalar desde otra rama: `sudo RAMA=desplegar-oracle bash instalar.sh ...` (y descargar
`instalar.sh` de esa rama).

## Paso 5 · Correo y candado

1. Completar el correo (cuenta `no-responder` creada en el cPanel):
   `sudo nano /etc/lectoaventura/api.env` → `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`, `CORREO_REMITENTE`.
   Opcional: `sudo nano /etc/lectoaventura/web.env` → responsable y correo de la página de privacidad
   (después de cambiarlos hay que compilar de nuevo con `actualizar.sh`).
2. `sudo systemctl restart lectoaventura-api lectoaventura-web`
3. Cuando el subdominio ya apunte a la IP: `sudo certbot --nginx -d lectoaventura.tudominio.com --redirect`
   (pide un correo para avisos y aceptar los términos de Let's Encrypt; el candado se renueva solo).
4. Comprobar: `https://lectoaventura.tudominio.com/api/v1/salud` debe responder `{"estado":"ok","baseDeDatos":"ok"}`.

## Mantenimiento

| Qué | Cómo |
|---|---|
| Actualizar a la última versión de `main` | `sudo bash /srv/lectoaventura/app/infra/oracle/actualizar.sh` (hace una copia antes) |
| Ver si está vivo | `systemctl status lectoaventura-api lectoaventura-web` |
| Ver errores | `sudo journalctl -u lectoaventura-api -n 100` |
| Copia de seguridad manual | `sudo lectoaventura-respaldo` |
| Bajar las copias a tu computadora (hazlo cada semana) | `scp -i "$env:USERPROFILE\.ssh\lectoaventura.key" "ubuntu@IP_PUBLICA:/var/backups/lectoaventura/*" .` (antes, en el servidor: `sudo chmod 0644 /var/backups/lectoaventura/*`) |

Las copias diarias se guardan 14 días **dentro del servidor**: si el servidor se pierde, se pierden con él. Por eso
hay que bajarlas de vez en cuando.

## Pendiente antes de abrirlo a las docentes

- Cargar las lecturas y misiones y crear la primera cuenta de administración (los comandos de desarrollo
  `contenido:publicar` y `cuenta:backoffice` se niegan a correr en producción a propósito).
- Oracle puede recuperar servidores gratuitos «inactivos» (CPU, red y memoria bajo 20 % durante 7 días): por eso
  la máquina es pequeña (1 OCPU, 4 GB) y las copias se bajan con frecuencia.
