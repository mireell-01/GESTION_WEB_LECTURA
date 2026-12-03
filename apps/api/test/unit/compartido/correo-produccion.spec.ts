import { describe, expect, it } from 'vitest';

import { problemasDeProduccion } from '../../../src/modules/shared-kernel/public-api';

/**
 * Nivel 1 — entorno-produccion.ts, la parte del correo: en producción el correo es obligatorio, por SMTP o, donde el SMTP
 * está bloqueado (Railway gratuito y de prueba), por la API HTTPS de Brevo. En los dos casos hace falta el remitente.
 */
const base = {
  NODE_ENV: 'production',
  DATABASE_URL: 'postgresql://usuario:clave@servidor:5432/lectoaventura',
  JWT_SECRET: 'x'.repeat(40),
  WEB_ORIGIN: 'https://lectoaventura.ejemplo.pe',
};

describe('[Compartido][Core][Fast] Correo obligatorio en producción: SMTP o API de Brevo', () => {
  it('con la clave de Brevo y el remitente no hace falta SMTP', () => {
    expect(problemasDeProduccion({ ...base, BREVO_API_KEY: 'clave', CORREO_REMITENTE: 'LectoAventura <hola@ejemplo.pe>' })).toEqual([]);
  });

  it('con la clave de Brevo, el remitente sigue siendo obligatorio', () => {
    expect(problemasDeProduccion({ ...base, BREVO_API_KEY: 'clave' })).toEqual([expect.stringMatching(/CORREO_REMITENTE/)]);
  });

  it('una clave de Brevo en blanco no cuenta', () => {
    expect(problemasDeProduccion({ ...base, BREVO_API_KEY: '   ', CORREO_REMITENTE: 'x@ejemplo.pe' })).toEqual([expect.stringMatching(/SMTP_HOST/)]);
  });

  it('sin SMTP ni Brevo, el aviso nombra las dos opciones', () => {
    const [problema] = problemasDeProduccion(base);
    expect(problema).toMatch(/SMTP_HOST.*BREVO_API_KEY.*verificación.*recuperación de contraseña/);
  });

  it('por SMTP siguen haciendo falta usuario y clave', () => {
    expect(problemasDeProduccion({ ...base, SMTP_HOST: 'smtp.ejemplo.pe', CORREO_REMITENTE: 'x@ejemplo.pe' })).toEqual([expect.stringMatching(/SMTP_USER o SMTP_PASS/)]);
  });
});
