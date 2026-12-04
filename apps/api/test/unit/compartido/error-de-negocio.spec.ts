import { describe, expect, it } from 'vitest';

import { ErrorDeNegocio, NoEncontradoError, ProhibidoError } from '../../../src/modules/shared-kernel/domain/errors/error-de-negocio';

/**
 * Nivel 1 — error-de-negocio.ts: la base de los errores esperados. El dominio no conoce HTTP: dice el TIPO del error y
 * el filtro de la API lo traduce. El nombre de cada error es el de su clase (útil en los registros).
 */
class AulaLlenaError extends ErrorDeNegocio {
  constructor() {
    super('El aula ya tiene 45 estudiantes', 'CONFLICTO', { maximo: 45 });
  }
}

describe('[Compartido][Menor][Fast] Errores de negocio', () => {
  it('por defecto es un error de validación, sin detalle', () => {
    const e = new ErrorDeNegocio('Falta el nombre');
    expect([e.message, e.tipo, e.detalle, e.name]).toEqual(['Falta el nombre', 'VALIDACION', undefined, 'ErrorDeNegocio']);
    expect(e).toBeInstanceOf(Error);
  });

  it('una subclase conserva su nombre, su tipo y su detalle', () => {
    const e = new AulaLlenaError();
    expect([e.name, e.tipo, e.detalle]).toEqual(['AulaLlenaError', 'CONFLICTO', { maximo: 45 }]);
    expect(e).toBeInstanceOf(ErrorDeNegocio);
  });

  it('«no encontrado» nombra el recurso', () => {
    const e = new NoEncontradoError('Aula');
    expect([e.message, e.tipo, e.name]).toEqual(['Aula no encontrado', 'NO_ENCONTRADO', 'NoEncontradoError']);
  });

  it('«prohibido» tiene un mensaje amable por defecto y acepta otro', () => {
    expect(new ProhibidoError().message).toBe('No tienes permiso para realizar esta acción');
    expect(new ProhibidoError('Solo la docente del aula').message).toBe('Solo la docente del aula');
    expect(new ProhibidoError().tipo).toBe('PROHIBIDO');
  });
});
