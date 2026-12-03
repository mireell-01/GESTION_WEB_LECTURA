import express from 'express';
import { describe, expect, it } from 'vitest';

import { confianzaProxy } from '../../../src/configurar-app';

/**
 * Nivel 1 — configurar-app.ts, la confianza en los proxies (RNF-019, RF-077): la API debe ver la IP real de cada persona
 * para el límite de intentos y la auditoría, sin que nadie pueda inventarla con una cabecera X-Forwarded-For.
 * Se prueba con Express de verdad, simulando la cadena cliente → balanceador → web → API.
 */
function ipVista(confianza: string | number, socket: string, xff: string): string {
  const app = express();
  app.set('trust proxy', confianza);
  const req = Object.create(app.request) as express.Request & { app: express.Application };
  Object.assign(req, { app, headers: { 'x-forwarded-for': xff }, socket: { remoteAddress: socket }, connection: { remoteAddress: socket } });
  return req.ip as string;
}

describe('[Compartido][Core][Fast] Confianza en los proxies (RNF-019, RF-077)', () => {
  it('sin valor confía solo en el propio servidor', () => {
    expect(confianzaProxy(undefined)).toBe('loopback');
    expect(confianzaProxy('  ')).toBe('loopback');
  });

  it('un número es la cantidad de saltos; un texto, direcciones o grupos', () => {
    expect(confianzaProxy('2')).toBe(2);
    expect(confianzaProxy(' 3 ')).toBe(3);
    expect(confianzaProxy('loopback, uniquelocal')).toBe('loopback, uniquelocal');
  });

  it('en Railway (balanceador público + web), con 2 saltos la API ve la IP real', () => {
    // La web (127.0.0.1) agrega la IP del balanceador de Railway; el balanceador agregó la de la persona.
    expect(ipVista(confianzaProxy('2'), '127.0.0.1', '132.0.0.7, 152.0.0.9')).toBe('132.0.0.7');
    // Con solo grupos privados, se quedaba en la del balanceador (lo que mostró la auditoría).
    expect(ipVista(confianzaProxy('loopback, uniquelocal'), '127.0.0.1', '132.0.0.7, 152.0.0.9')).toBe('152.0.0.9');
  });

  it('con 2 saltos, una IP inventada por el cliente en la cabecera no se cree', () => {
    expect(ipVista(confianzaProxy('2'), '127.0.0.1', '1.2.3.4, 132.0.0.7, 152.0.0.9')).toBe('132.0.0.7');
  });
});
