import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { AppDePrueba, crearApp } from '../setup/app';

/**
 * Nivel 2 — Lo necesario para desplegar, con la API completa y PostgreSQL real: el pulso que consulta el
 * vigilante del servidor y las cabeceras de seguridad en todas las respuestas (también en los errores).
 */
const API = '/api/v1';
let t: AppDePrueba;

beforeAll(async () => {
  t = await crearApp();
});

afterAll(async () => {
  await t?.cerrar();
});

describe('[Compartido][Core][Slow] Pulso y cabeceras de seguridad de la API', () => {
  it('GET /salud responde 200 sin sesión, con la base de datos viva y sin guardarse en caché', async () => {
    const r = await t.http().get(`${API}/salud`).expect(200);
    expect(r.body).toEqual({ estado: 'ok', baseDeDatos: 'ok' });
    expect(r.headers['cache-control']).toBe('no-store');
  });

  it('cada respuesta trae las cabeceras de seguridad y no anuncia con qué está hecha', async () => {
    for (const r of [await t.http().get(`${API}/salud`), await t.http().get(`${API}/auth/yo`), await t.http().get(`${API}/no-existe`)]) {
      expect(r.headers['x-content-type-options']).toBe('nosniff');
      expect(r.headers['x-frame-options']).toBe('DENY');
      expect(r.headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
      expect(r.headers['x-powered-by']).toBeUndefined();
    }
  });
});
