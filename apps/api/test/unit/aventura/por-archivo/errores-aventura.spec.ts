import { describe, expect, it } from 'vitest';

import { DatoMisionInvalidoError, DiagnosticoPendienteError, LimiteMisionesError, MundoBloqueadoError } from '../../../../src/modules/aventura/domain/errors/errores-aventura';
import { ErrorDeNegocio } from '../../../../src/modules/shared-kernel/public-api';

/** Nivel 1 — errores-aventura.ts: avisos del mapa para el niño (conflictos) y del backoffice (validación). */
describe('[Aventura][Menor][Fast] Errores de Aventura', () => {
  it('el mapa: mundo bloqueado y reto inicial pendiente son conflictos con mensaje para el niño', () => {
    expect(new MundoBloqueadoError()).toMatchObject({ tipo: 'CONFLICTO', message: 'Este mundo todavía está bloqueado: completa el anterior para abrirlo' });
    expect(new DiagnosticoPendienteError()).toMatchObject({ tipo: 'CONFLICTO', message: 'Primero completa tu reto inicial para abrir el mapa de aventuras' });
  });

  it('el backoffice: un dato inválido es de validación; el límite de misiones dice el máximo', () => {
    expect(new DatoMisionInvalidoError('Falta el título')).toMatchObject({ tipo: 'VALIDACION', message: 'Falta el título', name: 'DatoMisionInvalidoError' });
    expect(new LimiteMisionesError(20)).toMatchObject({ tipo: 'CONFLICTO', message: 'Este mundo ya tiene 20 misiones para esa edad' });
  });

  it('todos son errores de negocio (la API los traduce a 400/409)', () => {
    for (const e of [new MundoBloqueadoError(), new DiagnosticoPendienteError(), new DatoMisionInvalidoError('x'), new LimiteMisionesError(3)]) {
      expect(e).toBeInstanceOf(ErrorDeNegocio);
    }
  });
});
