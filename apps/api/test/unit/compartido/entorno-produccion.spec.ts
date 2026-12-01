import { describe, expect, it } from 'vitest';

import { problemasDeProduccion, verificarEntornoDeProduccion } from '../../../src/modules/shared-kernel/public-api';

/**
 * Nivel 1 — entorno-produccion.ts: la API no sale a internet "a medias". En producción no arranca si falta configurar
 * algo (correo, https, secretos) y dice qué falta sin mostrar ningún valor. Valores límite del largo del secreto.
 */
const SECRETO = 'x'.repeat(40);
const CLAVE_SMTP = 'clave-smtp-que-no-debe-aparecer';

/** Una configuración de producción completa y correcta. */
function produccion(cambios: Record<string, string | undefined> = {}): Record<string, string | undefined> {
  return {
    NODE_ENV: 'production',
    DATABASE_URL: 'postgresql://usuario:clave@servidor:5432/lectoaventura',
    JWT_SECRET: SECRETO,
    WEB_ORIGIN: 'https://lectoaventura.ejemplo.pe',
    SMTP_HOST: 'smtp.ejemplo.pe',
    SMTP_USER: 'apikey',
    SMTP_PASS: CLAVE_SMTP,
    CORREO_REMITENTE: 'LectoAventura <hola@ejemplo.pe>',
    ...cambios,
  };
}

describe('[Compartido][Core][Fast] Configuración obligatoria en producción', () => {
  it('con todo configurado no hay problemas', () => {
    expect(problemasDeProduccion(produccion())).toEqual([]);
    expect(() => verificarEntornoDeProduccion(produccion())).not.toThrow();
  });

  it('sin SMTP_HOST avisa que nadie recibiría la verificación ni la recuperación de contraseña', () => {
    const problemas = problemasDeProduccion(produccion({ SMTP_HOST: undefined }));
    expect(problemas).toHaveLength(1);
    expect(problemas[0]).toMatch(/SMTP_HOST.*verificación.*recuperación de contraseña/);
  });

  it('con SMTP_HOST exige también usuario, clave y remitente', () => {
    expect(problemasDeProduccion(produccion({ SMTP_PASS: ' ' }))).toEqual([expect.stringMatching(/SMTP_USER o SMTP_PASS/)]);
    expect(problemasDeProduccion(produccion({ SMTP_USER: undefined }))).toEqual([expect.stringMatching(/SMTP_USER o SMTP_PASS/)]);
    expect(problemasDeProduccion(produccion({ CORREO_REMITENTE: undefined }))).toEqual([expect.stringMatching(/CORREO_REMITENTE/)]);
  });

  it('sin SMTP_HOST no pide además usuario ni remitente (un solo aviso claro)', () => {
    expect(problemasDeProduccion(produccion({ SMTP_HOST: '  ', SMTP_USER: undefined, CORREO_REMITENTE: undefined }))).toHaveLength(1);
  });

  it('exige https en WEB_ORIGIN, un JWT_SECRET largo y la conexión a PostgreSQL', () => {
    expect(problemasDeProduccion(produccion({ WEB_ORIGIN: 'http://lectoaventura.ejemplo.pe' }))).toEqual([expect.stringMatching(/https:\/\//)]);
    expect(problemasDeProduccion(produccion({ WEB_ORIGIN: undefined }))).toEqual([expect.stringMatching(/Falta WEB_ORIGIN/)]);
    expect(problemasDeProduccion(produccion({ JWT_SECRET: 'corto' }))).toEqual([expect.stringMatching(/JWT_SECRET.*32/)]);
    expect(problemasDeProduccion(produccion({ DATABASE_URL: '' }))).toEqual([expect.stringMatching(/DATABASE_URL/)]);
  });

  it('JWT_SECRET: 31 caracteres no alcanzan, 32 sí; los espacios de los costados no cuentan', () => {
    expect(problemasDeProduccion(produccion({ JWT_SECRET: 'x'.repeat(31) }))).toHaveLength(1);
    expect(problemasDeProduccion(produccion({ JWT_SECRET: 'x'.repeat(32) }))).toEqual([]);
    expect(problemasDeProduccion(produccion({ JWT_SECRET: ` ${'x'.repeat(31)} ` }))).toHaveLength(1);
    expect(problemasDeProduccion(produccion({ JWT_SECRET: undefined }))).toHaveLength(1);
  });

  it('una configuración vacía junta todos los avisos', () => {
    expect(problemasDeProduccion({ NODE_ENV: 'production' })).toHaveLength(4);
  });

  it('en producción detiene el arranque con la lista de lo que falta, sin mostrar ningún valor secreto', () => {
    const intento = () => verificarEntornoDeProduccion(produccion({ SMTP_HOST: undefined, JWT_SECRET: 'corto' }));
    expect(intento).toThrow(/La API no arranca/);
    try {
      intento();
    } catch (error) {
      const mensaje = (error as Error).message;
      expect(mensaje).toContain('SMTP_HOST');
      expect(mensaje).toContain('JWT_SECRET');
      expect(mensaje).not.toContain('corto');
      expect(mensaje).not.toContain('usuario:clave');
      expect(mensaje).not.toContain(CLAVE_SMTP);
    }
  });

  it('fuera de producción no exige nada (en la computadora los correos se ven en /dev/correos)', () => {
    expect(() => verificarEntornoDeProduccion({ NODE_ENV: 'development' })).not.toThrow();
    expect(() => verificarEntornoDeProduccion({})).not.toThrow();
    expect(() => verificarEntornoDeProduccion({ NODE_ENV: 'test' })).not.toThrow();
  });
});
