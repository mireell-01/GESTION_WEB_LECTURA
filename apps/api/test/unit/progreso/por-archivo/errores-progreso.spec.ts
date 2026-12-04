import { describe, expect, it } from 'vitest';

import { MaestriaDesactualizadaError } from '../../../../src/modules/progreso/domain/errors/errores-progreso';
import { ErrorDeNegocio } from '../../../../src/modules/shared-kernel/public-api';

/** Nivel 1 — errores-progreso.ts: el choque del bloqueo optimista es un conflicto de negocio (HTTP 409), no un fallo. */
describe('[Progreso][Menor][Fast] Errores de Progreso', () => {
  it('MaestriaDesactualizadaError es un conflicto con mensaje en español', () => {
    const error = new MaestriaDesactualizadaError();
    expect(error).toBeInstanceOf(ErrorDeNegocio);
    expect(error.tipo).toBe('CONFLICTO');
    expect(error.name).toBe('MaestriaDesactualizadaError');
    expect(error.message).toBe('La maestría cambió mientras se actualizaba');
  });
});
