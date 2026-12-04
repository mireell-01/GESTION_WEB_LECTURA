import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { renovarSesion } from '@/shared/api/client';

/**
 * Nivel 1 — client.ts: la renovación de la sesión al abrir la web (RF-003). Quien solo visita no tiene
 * cookie: la API responde 204 y la web sigue sin sesión, sin dejar errores en la consola.
 */
const SESION = { accessToken: 'a', expiraEnMin: 30, rol: 'DOCENTE', rutaInicial: '/docente', requiereConfigurarMfa: false };

function fetchQueResponde(respuesta: () => Response) {
  const espia = vi.fn(async () => respuesta());
  vi.stubGlobal('fetch', espia);
  return espia;
}

describe('Renovación de la sesión (RF-003)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('204 (visitante sin sesión): devuelve null sin intentar leer un cuerpo', async () => {
    const espia = fetchQueResponde(() => new Response(null, { status: 204 }));
    expect(await renovarSesion()).toBeNull();
    expect(espia).toHaveBeenCalledWith('/api/v1/auth/refresh', { method: 'POST', credentials: 'same-origin' });
  });

  it('200: devuelve la sesión renovada', async () => {
    fetchQueResponde(() => Response.json(SESION));
    expect(await renovarSesion()).toEqual(SESION);
  });

  it('401 (cookie vencida o revocada) o sin red: null', async () => {
    fetchQueResponde(() => Response.json({ title: 'Sesión requerida' }, { status: 401 }));
    expect(await renovarSesion()).toBeNull();
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('sin red'); }));
    expect(await renovarSesion()).toBeNull();
  });

  it('varias llamadas a la vez comparten una sola petición', async () => {
    const espia = fetchQueResponde(() => Response.json(SESION));
    const [a, b] = await Promise.all([renovarSesion(), renovarSesion()]);
    expect(a).toEqual(SESION);
    expect(b).toEqual(SESION);
    expect(espia).toHaveBeenCalledTimes(1);
  });

  it('la pestaña muestra la estrella de LectoAventura (evita el 404 de /favicon.ico)', () => {
    const icono = readFileSync(fileURLToPath(new URL('../../src/app/icon.svg', import.meta.url)), 'utf8');
    expect(icono).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 100 100">/);
    expect(icono).toContain('fill="#ffc83d"');
  });
});
