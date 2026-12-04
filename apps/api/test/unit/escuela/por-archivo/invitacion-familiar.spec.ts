import { describe, expect, it } from 'vitest';

import {
  InvitacionFamiliar,
  MAX_INVITACIONES_PENDIENTES,
  VIGENCIA_INVITACION_DIAS,
} from '../../../../src/modules/escuela/domain/entities/invitacion-familiar';
import { InvitacionInvalidaError } from '../../../../src/modules/escuela/domain/errors/errores-escuela';

/**
 * Nivel 1 — invitacion-familiar.ts (RF-019): el código que la docente da a una familia vale 7 días y una sola vez.
 */
const AHORA = new Date('2026-10-15T15:00:00Z');
const DIA = 86_400_000;

function emitir() {
  return InvitacionFamiliar.emitir({ id: 'i-1', aulaId: 'a-1', estudianteId: 'e-1', docenteId: 'd-1', hashCodigo: 'huella', ahora: AHORA });
}

describe('[Escuela][Core][Fast] InvitacionFamiliar: 7 días y un solo uso (RF-019)', () => {
  it('vale 7 días y hay como máximo 3 pendientes por estudiante', () => {
    expect([VIGENCIA_INVITACION_DIAS, MAX_INVITACIONES_PENDIENTES]).toEqual([7, 3]);
    expect(emitir().expiraEn).toEqual(new Date(AHORA.getTime() + 7 * DIA));
  });

  it('vigente hasta un instante antes de vencer; en el límite exacto ya no', () => {
    const inv = emitir();
    expect(inv.estaVigente(new Date(AHORA.getTime() + 7 * DIA - 1))).toBe(true);
    expect(inv.estaVigente(new Date(AHORA.getTime() + 7 * DIA))).toBe(false);
  });

  it('al canjearse guarda quién la usó y cuándo, y no se puede volver a usar', () => {
    const inv = emitir();
    inv.canjear('familia-1', AHORA);
    expect(inv.propsSnapshot.cuentaFamiliarId).toBe('familia-1');
    expect(inv.propsSnapshot.usadaEn).toEqual(AHORA);
    expect(() => inv.canjear('familia-2', AHORA)).toThrow(InvitacionInvalidaError);
  });

  it('vencida no se puede canjear', () => {
    expect(() => emitir().canjear('familia-1', new Date(AHORA.getTime() + 8 * DIA))).toThrow(InvitacionInvalidaError);
  });

  it('conserva aula, estudiante y docente', () => {
    const inv = InvitacionFamiliar.desdePersistencia({ ...emitir().propsSnapshot });
    expect([inv.id, inv.aulaId, inv.estudianteId, inv.docenteId]).toEqual(['i-1', 'a-1', 'e-1', 'd-1']);
  });
});
