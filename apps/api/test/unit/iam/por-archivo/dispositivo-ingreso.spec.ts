import { describe, expect, it } from 'vitest';

import {
  DispositivoIngreso,
  VIGENCIA_DISPOSITIVO_DIAS,
} from '../../../../src/modules/iam/domain/entities/dispositivo-ingreso';

/**
 * Nivel 1 — dispositivo-ingreso.ts (RF-007, RN-04): la tablet activada por un adulto deja entrar a los niños de su
 * familia o de su aula solo con avatar y PIN durante 30 días.
 */
const AHORA = new Date('2026-10-15T15:00:00Z');
const DIA = 86_400_000;

function activar(contexto: { tipo: 'FAMILIA' } | { tipo: 'AULA'; aulaId: string }, nombre = '') {
  return DispositivoIngreso.activar({ id: 'd-1', cuentaId: 'c-1', contexto, nombre, hashToken: 'huella', ahora: AHORA });
}

describe('[IAM][Core][Fast] DispositivoIngreso: contexto y vigencia de 30 días (RN-04)', () => {
  it('dura 30 días: vigente hasta un instante antes, no en el límite exacto', () => {
    expect(VIGENCIA_DISPOSITIVO_DIAS).toBe(30);
    const d = activar({ tipo: 'FAMILIA' });
    const limite = new Date(AHORA.getTime() + 30 * DIA);
    expect(d.estaVigente(new Date(limite.getTime() - 1))).toBe(true);
    expect(d.estaVigente(limite)).toBe(false);
  });

  it('activado para un aula recuerda el aula; para la familia, no', () => {
    expect(activar({ tipo: 'AULA', aulaId: 'a-1' }).contexto).toEqual({ tipo: 'AULA', aulaId: 'a-1' });
    expect(activar({ tipo: 'FAMILIA' }).contexto).toEqual({ tipo: 'FAMILIA' });
    expect(activar({ tipo: 'FAMILIA' }).propsSnapshot.aulaId).toBeNull();
  });

  it('sin nombre usa uno por defecto según el contexto', () => {
    expect(activar({ tipo: 'AULA', aulaId: 'a-1' }).propsSnapshot.nombre).toBe('Tablet del aula');
    expect(activar({ tipo: 'FAMILIA' }, '   ').propsSnapshot.nombre).toBe('Dispositivo familiar');
  });

  it('recorta el nombre a 40 caracteres', () => {
    expect(activar({ tipo: 'FAMILIA' }, 'x'.repeat(41)).propsSnapshot.nombre).toHaveLength(40);
    expect(activar({ tipo: 'FAMILIA' }, ' Tablet de Diego ').propsSnapshot.nombre).toBe('Tablet de Diego');
  });

  it('revocado deja de servir aunque falten días', () => {
    const d = activar({ tipo: 'FAMILIA' });
    d.revocar(AHORA);
    expect(d.estaVigente(AHORA)).toBe(false);
  });

  it('solo guarda la huella del token, nunca el token', () => {
    const d = activar({ tipo: 'FAMILIA' });
    expect(d.propsSnapshot.hashToken).toBe('huella');
    expect(DispositivoIngreso.desdePersistencia({ ...d.propsSnapshot }).cuentaId).toBe('c-1');
    expect(d.id).toBe('d-1');
  });
});
