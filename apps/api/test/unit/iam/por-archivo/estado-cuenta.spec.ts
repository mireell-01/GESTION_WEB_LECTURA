import { describe, expect, it } from 'vitest';

import { EstadoCuenta } from '../../../../src/modules/iam/domain/value-objects/estado-cuenta';

/** Nivel 1 — estado-cuenta.ts: PENDIENTE_VERIFICACION → ACTIVA ⇄ SUSPENDIDA (RF-002, RF-076). */
describe('[IAM][Menor][Fast] EstadoCuenta: los tres estados de una cuenta adulta', () => {
  it.each([
    ['pendiente', EstadoCuenta.pendiente(), 'PENDIENTE_VERIFICACION', false, false],
    ['activa', EstadoCuenta.activa(), 'ACTIVA', true, false],
    ['suspendida', EstadoCuenta.suspendida(), 'SUSPENDIDA', false, true],
  ])('%s: valor y preguntas', (_n, estado, valor, activa, suspendida) => {
    expect(estado.value).toBe(valor);
    expect(estado.esActiva()).toBe(activa);
    expect(estado.esSuspendida()).toBe(suspendida);
  });

  it('desde la base de datos recupera el mismo estado', () => {
    expect(EstadoCuenta.desdePersistencia('SUSPENDIDA').esSuspendida()).toBe(true);
    expect(EstadoCuenta.desdePersistencia('ACTIVA').esActiva()).toBe(true);
  });
});
