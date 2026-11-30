# Guía de despliegue de LectoAventura

Cómo poner la plataforma en un servidor de internet. Está escrita para quien instale el servidor; las decisiones
(dónde alojarla, qué servicio de correo usar) las toma la responsable del proyecto.

## 1. Qué se necesita

| Pieza | Para qué | Notas |
|---|---|---|
| Node.js 20.18 o más nuevo | Ejecuta la API y la web | La versión exacta está en `.nvmrc` |
| PostgreSQL 16 | La base de datos | De preferencia un servicio administrado con **copias automáticas diarias** |
| Un servicio de correo (SMTP) | Verificar cuentas, recuperar contraseñas, resumen semanal | Con el dominio del remitente verificado (SPF y DKIM), o los correos llegan a spam |
| Un dominio con candado (https) | Que las cookies de sesión viajen seguras | La API se niega a arrancar si `WEB_ORIGIN` no empieza con `https://` |
| Una carpeta que no se borre | Los archivos que suben las editoras (`ALMACEN_DIR`) | Debe entrar en las copias de seguridad |

No se recomienda un hosting compartido tipo cPanel: la API necesita un proceso Node que corra siempre y PostgreSQL.

## 2. Variables de entorno

### API (`apps/api`)

| Variable | Obligatoria en producción | Qué es |
|---|---|---|
| `NODE_ENV` | sí, `production` | Activa las comprobaciones de abajo, las cookies seguras y HSTS |
| `DATABASE_URL` | sí | Conexión a PostgreSQL |
| `JWT_SECRET` | sí | Al menos 32 caracteres al azar. Si cambia, todas las sesiones se cierran |
| `WEB_ORIGIN` | sí, con `https://` | La dirección pública de la web |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | sí | El servicio de correo |
| `CORREO_REMITENTE` | sí | Por ejemplo `LectoAventura <hola@tu-dominio.pe>` |
| `PORT` | no (3001) | Puerto de la API |
| `TRUST_PROXY` | según el servidor | Qué proxies son de confianza para leer la IP real (límite de intentos por IP). `loopback` si la web y la API están en la misma máquina |
| `ALMACEN_DIR` | recomendado | Carpeta persistente para los archivos subidos |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | no | Ingreso con Google. Sin ellas, el botón no aparece |

Si falta algo obligatorio, la API **no arranca** y escribe en el registro la lista de lo que falta (sin mostrar
ningún valor secreto). Así nunca queda funcionando "a medias".

### Web (`apps/web`)

| Variable | Qué es |
|---|---|
| `API_URL` | Dónde escucha la API desde el servidor de la web (por ejemplo `http://localhost:3001`) |
| `NEXT_PUBLIC_RESPONSABLE_DATOS` | Nombre de la persona o institución responsable de los datos (aparece en `/privacidad`) |
| `NEXT_PUBLIC_CORREO_PRIVACIDAD` | Correo para consultas de privacidad (aparece en `/privacidad`) |

Las variables `NEXT_PUBLIC_*` se fijan **al compilar** la web: si cambian, hay que volver a compilar.

## 3. Pasos de instalación

```bash
npm ci
npm run prisma:generate --workspace @lectoaventura/api
cd apps/api && npx prisma migrate deploy && cd ../..   # crea las tablas y el catálogo (mundos, insignias, recompensas…)
npm run build --workspace @lectoaventura/api
npm run build --workspace @lectoaventura/web
```

Arrancar (con un gestor de procesos que los reinicie si se caen):

```bash
node apps/api/dist/main.js                                   # API
npm run start --workspace @lectoaventura/web -- -p 3002      # Web
```

El servidor web público (Nginx, Caddy o el del proveedor) apunta a la web; la web reenvía `/api/*` a la API, así que
el navegador solo ve un origen.

## 4. Antes de abrirla a las docentes: pendientes conocidos

- **El contenido y la primera cuenta de administración.** Los comandos `contenido:publicar` y `cuenta:backoffice`
  están bloqueados fuera de la computadora de desarrollo a propósito. Falta una forma segura de cargar en el servidor
  las lecturas y misiones, y de crear la primera cuenta de administración.
- **Una dependencia con aviso moderado:** `@nestjs/core` 10 (GHSA-36xv-jgw5-4q75) afecta solo a los endpoints
  `@Sse()` de NestJS, que esta API no usa (el asistente escribe sus eventos con `JSON.stringify`). Se corrige al
  pasar a NestJS 11, un cambio mayor que conviene hacer aparte y con todas las pruebas.

## 5. Copias de seguridad

- **Base de datos:** copia diaria y guardar al menos 30 días. Con un PostgreSQL administrado, activar sus copias
  automáticas. En un servidor propio: `pg_dump --format=custom` cada noche, guardado **fuera** del servidor.
- **Archivos subidos:** la carpeta `ALMACEN_DIR`, con la misma frecuencia.
- **Probar la restauración** una vez al mes en una base aparte: una copia que nunca se restauró no es una copia.

## 6. Saber si se cae

- **Pulso:** `GET https://<dominio>/api/v1/salud` responde `200 {"estado":"ok","baseDeDatos":"ok"}`. Si PostgreSQL no
  contesta en 3 segundos, responde `503`. Configurar un vigilante externo que lo consulte cada 5 minutos y avise por
  correo.
- **Errores:** los errores inesperados quedan en el registro de la API con su `X-Request-Id` y sin secretos.

## 7. Lista final

- [ ] `npm audit --omit=dev` sin alertas altas ni críticas
- [ ] Variables de producción completas (la API arranca)
- [ ] `https://<dominio>/api/v1/salud` responde 200
- [ ] Registro de una docente de prueba: el correo de verificación **llega**
- [ ] `/privacidad` muestra el responsable y el correo de contacto
- [ ] Copias de seguridad activas y una restauración probada
- [ ] Vigilante del pulso configurado
