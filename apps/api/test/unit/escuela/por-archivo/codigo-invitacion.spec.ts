import { describe, expect, it } from 'vitest';

import { CodigoInvitacion, LONGITUD_CODIGO_INVITACION } from '../../../../src/modules/escuela/domain/value-objects/codigo-invitacion';

/**
 * Nivel 1 — codigo-invitacion.ts (RF-019): 8 caracteres que la familia escribe; se acepta con guion, espacios o
 * minúsculas. Clases inválidas: largo distinto de 8 · caracteres fuera del alfabeto.
 */
describe('[Escuela][Core][Fast] CodigoInvitacion: generar y leer lo que escribe la familia', () => {
  it('genera 8 caracteres y se muestra en dos grupos de 4', () => {
    expect(LONGITUD_CODIGO_INVITACION).toBe(8);
    const codigo = CodigoInvitacion.generar(() => 0);
    expect(codigo.value).toBe('AAAAAAAA');
    expect(codigo.legible).toBe('AAAA-AAAA');
  });

  it('acepta el código con guion, espacios y en minúsculas', () => {
    expect(CodigoInvitacion.intentar(' k7m3-pq2r ')?.value).toBe('K7M3PQ2R');
    expect(CodigoInvitacion.intentar('K7M3 PQ2R')?.legible).toBe('K7M3-PQ2R');
  });

  it.each([
    ['7 caracteres', 'K7M3PQ2'],
    ['9 caracteres', 'K7M3PQ2RS'],
    ['con O (se confunde con 0)', 'K7M3PQ2O'],
    ['con 1', 'K7M3PQ21'],
    ['con símbolos', 'K7M3PQ2#'],
    ['vacío', ''],
  ])('rechaza un código de %s', (_caso, texto) => {
    expect(CodigoInvitacion.intentar(texto)).toBeNull();
  });
});
