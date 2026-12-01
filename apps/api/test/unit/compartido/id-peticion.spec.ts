import type { NextFunction, Request, Response } from 'express';
import { describe, expect, it, vi } from 'vitest';

import { idPeticion } from '../../../src/modules/shared-kernel/interface/id-peticion';

/**
 * Nivel 1 — id-peticion.ts (RNF-028): cada respuesta lleva un X-Request-Id para rastrear un error. Se reusa el que
 * llega del proxy solo si es seguro (8 a 64 letras, números o guiones); si no, se genera uno (valores límite).
 */
function procesar(recibido: unknown) {
  const req = { headers: { 'x-request-id': recibido } } as unknown as Request;
  const res = { setHeader: vi.fn() };
  const siguiente = vi.fn();
  idPeticion(req, res as unknown as Response, siguiente as unknown as NextFunction);
  expect(siguiente).toHaveBeenCalledOnce();
  const id = req.headers['x-request-id'];
  expect(res.setHeader).toHaveBeenCalledWith('X-Request-Id', id);
  return id;
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('[Compartido][Menor][Fast] X-Request-Id (RNF-028)', () => {
  it.each(['abcd1234', 'a'.repeat(64), 'proxy-7f3a-0001'])('reusa un id válido: %s', (id) => {
    expect(procesar(id)).toBe(id);
  });

  it.each([
    ['7 caracteres', 'abc1234'],
    ['65 caracteres', 'a'.repeat(65)],
    ['con espacios', 'id con espacios'],
    ['con saltos de línea (inyección en el log)', 'abcd1234\nfalso'],
    ['con punto y coma', 'abcd1234;x'],
    ['una lista', ['abcd1234', 'efgh5678']],
    ['ausente', undefined],
  ])('genera uno nuevo si llega %s', (_caso, recibido) => {
    expect(procesar(recibido)).toMatch(UUID);
  });
});
