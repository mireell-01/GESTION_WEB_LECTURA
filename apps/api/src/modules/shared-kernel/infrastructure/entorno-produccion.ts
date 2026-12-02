/**
 * Lo mínimo para que la API funcione de verdad en internet (NODE_ENV=production).
 * Sin esto la API arrancaría "a medias": por ejemplo, sin SMTP los correos de verificación y de
 * recuperar contraseña quedarían en la consola y nadie los recibiría. Mejor no arrancar y decir qué falta.
 */
type Entorno = Record<string, string | undefined>;

const LARGO_MINIMO_SECRETO = 32;

function falta(env: Entorno, nombre: string): boolean {
  return !env[nombre]?.trim();
}

/** Lista de problemas de configuración (vacía si todo está bien). Nunca incluye valores, solo nombres. */
export function problemasDeProduccion(env: Entorno): string[] {
  const problemas: string[] = [];

  if (falta(env, 'DATABASE_URL')) problemas.push('Falta DATABASE_URL (la conexión a PostgreSQL).');

  if ((env['JWT_SECRET']?.trim().length ?? 0) < LARGO_MINIMO_SECRETO) {
    problemas.push(`JWT_SECRET debe tener al menos ${LARGO_MINIMO_SECRETO} caracteres al azar.`);
  }

  const web = env['WEB_ORIGIN']?.trim();
  if (!web) {
    problemas.push('Falta WEB_ORIGIN (la dirección pública de la web, con https://).');
  } else if (!web.startsWith('https://')) {
    problemas.push('WEB_ORIGIN debe empezar con https:// (sin candado, las cookies de sesión no son seguras).');
  }

  // El correo sale por SMTP o, donde el SMTP está bloqueado (Railway gratuito y de prueba), por la API de Brevo.
  const porApi = !falta(env, 'BREVO_API_KEY');
  if (!porApi && falta(env, 'SMTP_HOST')) {
    problemas.push(
      'Falta SMTP_HOST (o BREVO_API_KEY donde el SMTP está bloqueado): sin correo, las docentes y familias no reciben la verificación ni la recuperación de contraseña.',
    );
  } else {
    if (!porApi && (falta(env, 'SMTP_USER') || falta(env, 'SMTP_PASS'))) problemas.push('Faltan SMTP_USER o SMTP_PASS (el usuario y la clave del servicio de correo).');
    if (falta(env, 'CORREO_REMITENTE')) problemas.push('Falta CORREO_REMITENTE (por ejemplo: LectoAventura <hola@tu-dominio.pe>), de un dominio verificado en el servicio de correo.');
  }

  return problemas;
}

/**
 * En producción, si falta algo, explica qué y detiene el arranque.
 * Fuera de producción no exige nada: en la computadora los correos se ven en /dev/correos.
 */
export function verificarEntornoDeProduccion(env: Entorno = process.env): void {
  if (env['NODE_ENV'] !== 'production') return;
  const problemas = problemasDeProduccion(env);
  if (problemas.length === 0) return;
  throw new Error(
    ['La API no arranca: falta configurar lo siguiente en las variables de entorno.', ...problemas.map((p) => `  • ${p}`)].join('\n'),
  );
}
