import { ArgumentsHost, BadRequestException, HttpException, Logger, NotFoundException } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ErrorDeNegocio, TipoErrorNegocio } from '../../../src/modules/shared-kernel/domain/errors/error-de-negocio';
import { FiltroErrores } from '../../../src/modules/shared-kernel/interface/filtro-errores';

/**
 * Nivel 1 — filtro-errores.ts: todos los errores salen como Problem Details (RFC 9457). Caja blanca de cada camino:
 * error de negocio, error HTTP de NestJS, id mal formado de Prisma y error inesperado (que se registra sin secretos).
 */
afterEach(() => {
  vi.restoreAllMocks();
});

function responder(excepcion: unknown, requestId?: string) {
  const req = { path: '/api/v1/aulas/a-1', method: 'GET', headers: requestId ? { 'x-request-id': requestId } : {} };
  const res = { status: vi.fn(), type: vi.fn(), json: vi.fn() };
  res.status.mockReturnValue(res);
  res.type.mockReturnValue(res);
  const host = { switchToHttp: () => ({ getRequest: () => req, getResponse: () => res }) } as unknown as ArgumentsHost;
  new FiltroErrores().catch(excepcion, host);
  expect(res.type).toHaveBeenCalledWith('application/problem+json');
  const cuerpo = res.json.mock.calls[0]![0] as Record<string, unknown>;
  expect(res.status).toHaveBeenCalledWith(cuerpo['status']);
  return cuerpo;
}

describe('[Compartido][Core][Fast] Respuestas de error de la API (Problem Details)', () => {
  it.each([
    ['VALIDACION', 400, 'Datos no válidos'],
    ['NO_AUTENTICADO', 401, 'Sesión requerida'],
    ['PROHIBIDO', 403, 'Acceso denegado'],
    ['NO_ENCONTRADO', 404, 'Recurso no encontrado'],
    ['CONFLICTO', 409, 'Conflicto con el estado actual'],
    ['BLOQUEADO', 423, 'Recurso bloqueado temporalmente'],
    ['LIMITE', 429, 'Demasiadas solicitudes'],
  ] as [TipoErrorNegocio, number, string][])('un error de negocio %s responde %i', (tipo, estado, titulo) => {
    const cuerpo = responder(new ErrorDeNegocio('Explicación', tipo), 'req-12345678');
    expect(cuerpo).toEqual({
      type: `https://lectoaventura.pe/problemas/${tipo.toLowerCase().replace(/_/g, '-')}`,
      title: titulo, status: estado, detail: 'Explicación', instance: '/api/v1/aulas/a-1', requestId: 'req-12345678',
    });
  });

  it('el detalle del error se agrega, pero no puede pisar los campos estándar', () => {
    const cuerpo = responder(new ErrorDeNegocio('Bloqueado', 'BLOQUEADO', { reintentarEn: 60, status: 200, type: 'x' }));
    expect(cuerpo).toMatchObject({ status: 423, reintentarEn: 60, type: 'https://lectoaventura.pe/problemas/bloqueado' });
  });

  it('un error HTTP de NestJS usa su mensaje (una lista de validación se une con puntos)', () => {
    expect(responder(new BadRequestException(['nombre muy corto', 'grado inválido']))).toMatchObject({ status: 400, detail: 'nombre muy corto. grado inválido', title: 'Datos no válidos' });
    expect(responder(new NotFoundException('Aula no encontrada'))).toMatchObject({ status: 404, detail: 'Aula no encontrada' });
    expect(responder(new HttpException('Texto simple', 409))).toMatchObject({ status: 409, detail: 'Texto simple' });
    expect(responder(new HttpException({ error: 'sin mensaje' }, 400))).toMatchObject({ status: 400, detail: 'Http Exception' });
  });

  it('un estado HTTP sin tipo conocido sale como about:blank', () => {
    expect(responder(new HttpException('Soy una tetera', 418))).toMatchObject({ status: 418, type: 'about:blank' });
  });

  it('un id con formato inválido para la base (Prisma P2023) es «no encontrado», no un error del servidor', () => {
    expect(responder({ code: 'P2023', message: 'Error creating UUID' })).toMatchObject({ status: 404, title: 'Recurso no encontrado' });
  });

  it('un error inesperado responde 500 genérico y se registra con su id y sin secretos', () => {
    const log = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const cuerpo = responder(new Error('falló con pin=2580'), 'req-abcdefgh');
    expect(cuerpo).toMatchObject({ status: 500, title: 'Error interno', detail: 'Ocurrió un error inesperado. Inténtalo de nuevo.' });
    expect(JSON.stringify(cuerpo)).not.toContain('2580');
    const mensaje = String(log.mock.calls[0]![0]);
    expect(mensaje).toContain('[req-abcdefgh] GET /api/v1/aulas/a-1');
    expect(mensaje).not.toContain('2580');
  });

  it('aunque se lance algo que no es un Error, responde 500 y lo registra', () => {
    const log = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    expect(responder('texto lanzado')).toMatchObject({ status: 500 });
    expect(String(log.mock.calls[0]![0])).toContain('[-] GET /api/v1/aulas/a-1: texto lanzado');
  });
});
