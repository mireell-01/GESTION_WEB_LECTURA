import type { Request, Response } from 'express';
import { describe, expect, it } from 'vitest';

import { contextoSolicitud, ipDeLaSolicitud } from '../../../src/modules/shared-kernel/interface/contexto-solicitud';

/**
 * Nivel 1 — contexto-solicitud.ts (RF-077): la IP de quien hace la solicitud, disponible para la auditoría mientras se
 * atiende (también en lo que pasa después, de forma asíncrona). Dos solicitudes a la vez no se mezclan.
 */
const atender = (ip: string | undefined, trabajo: () => Promise<unknown>) =>
  new Promise((resolver, rechazar) => contextoSolicitud({ ip } as Request, {} as Response, () => void trabajo().then(resolver, rechazar)));

describe('[Compartido][Menor][Fast] Contexto de la solicitud (RF-077)', () => {
  it('fuera de una solicitud no hay IP', () => {
    expect(ipDeLaSolicitud()).toBeNull();
  });

  it('dentro de la solicitud se conoce su IP, aun después de esperar', async () => {
    const ip = await atender('10.0.0.7', async () => {
      await new Promise((r) => setTimeout(r, 5));
      return ipDeLaSolicitud();
    });
    expect(ip).toBe('10.0.0.7');
  });

  it('dos solicitudes al mismo tiempo no se mezclan', async () => {
    const lenta = atender('10.0.0.1', async () => {
      await new Promise((r) => setTimeout(r, 20));
      return ipDeLaSolicitud();
    });
    const rapida = atender('10.0.0.2', async () => ipDeLaSolicitud());
    expect(await Promise.all([lenta, rapida])).toEqual(['10.0.0.1', '10.0.0.2']);
  });

  it('si la petición no trae IP, queda null', async () => {
    expect(await atender(undefined, async () => ipDeLaSolicitud())).toBeNull();
  });
});
