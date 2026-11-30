const enDesarrollo = process.env.NODE_ENV !== 'production';

/**
 * Política de contenido: la web solo carga lo suyo (scripts, estilos, fuentes, imágenes y datos de su
 * mismo origen; la API va por /api). Así, aunque alguien lograra colar un texto con código, el navegador
 * no cargaría scripts de otros sitios ni enviaría datos fuera. Next.js necesita 'unsafe-inline' para sus
 * scripts de arranque; en desarrollo, además, 'unsafe-eval' y el websocket de recarga en caliente.
 */
const politicaDeContenido = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${enDesarrollo ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "media-src 'self' data: blob:",
  `connect-src 'self'${enDesarrollo ? ' ws: wss:' : ''}`,
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join('; ');

/** Cabeceras de seguridad de todas las páginas (las respuestas de /api traen las suyas desde la API). */
const cabecerasSeguridad = [
  { key: 'Content-Security-Policy', value: politicaDeContenido },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  // El micrófono, solo la propia app (dictado de respuestas, RF-049); cámara, ubicación y pagos, nadie.
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(self), geolocation=(), payment=(), usb=()' },
  // Con https, el navegador recuerda abrirla siempre con candado (en http lo ignora).
  { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // No anunciar con qué está hecha la web.
  poweredByHeader: false,
  transpilePackages: ['@lectoaventura/ui', '@lectoaventura/contracts'],
  /**
   * La web y la API comparten origen: /api/* se reenvía a NestJS. Así la cookie httpOnly
   * del refresh token (RF-003) viaja sin configurar CORS ni cookies de terceros.
   */
  async rewrites() {
    const api = process.env.API_URL ?? 'http://localhost:3001';
    return [{ source: '/api/:ruta*', destination: `${api}/api/:ruta*` }];
  },
  async headers() {
    return [{ source: '/((?!api/).*)', headers: cabecerasSeguridad }];
  },
};

export default nextConfig;
