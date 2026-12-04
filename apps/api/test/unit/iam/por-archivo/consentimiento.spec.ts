import { describe, expect, it } from 'vitest';

import { Consentimiento, VERSION_POLITICA_VIGENTE } from '../../../../src/modules/iam/domain/entities/consentimiento';
import { DatoInvalidoError } from '../../../../src/modules/iam/domain/errors/errores-iam';

/**
 * Nivel 1 — consentimiento.ts (RN-01, RF-005): registro verificable de quién autorizó, cuándo, cómo y con qué
 * versión de la política de privacidad.
 */
const AHORA = new Date('2026-10-15T15:00:00Z');
const base = {
  id: 'k-1',
  cuentaResponsableId: 'c-1',
  versionPolitica: VERSION_POLITICA_VIGENTE,
  otorganteNombre: 'Rosa Quispe',
  medio: 'DIGITAL' as const,
  ahora: AHORA,
};

describe('[IAM][Core][Fast] Consentimiento parental e institucional (RN-01)', () => {
  it('la versión vigente de la política es 2026-09', () => {
    expect(VERSION_POLITICA_VIGENTE).toBe('2026-09');
  });

  it('el parental guarda otorgante, fecha, medio y versión, sin aula', () => {
    const c = Consentimiento.otorgar({ ...base, tipo: 'PARENTAL' });
    expect(c.tipo).toBe('PARENTAL');
    expect(c.aulaId).toBeNull();
    expect(c.otorgadoEn).toEqual(AHORA);
    expect(c.medio).toBe('DIGITAL');
    expect(c.versionPolitica).toBe('2026-09');
    expect(c.vigente).toBe(true);
  });

  it('el institucional exige el aula', () => {
    expect(() => Consentimiento.otorgar({ ...base, tipo: 'INSTITUCIONAL' })).toThrow('debe indicar el aula');
    expect(() => Consentimiento.otorgar({ ...base, tipo: 'INSTITUCIONAL', aulaId: null })).toThrow(DatoInvalidoError);
    expect(Consentimiento.otorgar({ ...base, tipo: 'INSTITUCIONAL', aulaId: 'a-1', medio: 'FISICO' }).aulaId).toBe('a-1');
  });

  it.each([
    ['2 letras (mínimo − 1)', 'Al', false],
    ['3 letras (mínimo)', 'Ana', true],
    ['solo espacios', '     ', false],
  ])('nombre del otorgante con %s', (_caso, nombre, valido) => {
    const otorgar = () => Consentimiento.otorgar({ ...base, tipo: 'PARENTAL', otorganteNombre: nombre });
    if (valido) expect(otorgar().otorganteNombre).toBe(nombre);
    else expect(otorgar).toThrow('nombre completo');
  });

  it('recorta espacios del nombre del otorgante', () => {
    expect(Consentimiento.otorgar({ ...base, tipo: 'PARENTAL', otorganteNombre: '  Rosa Quispe ' }).otorganteNombre).toBe('Rosa Quispe');
  });

  it('al revocarse deja de estar vigente', () => {
    const c = Consentimiento.otorgar({ ...base, tipo: 'PARENTAL' });
    c.revocar();
    expect(c.vigente).toBe(false);
    expect(c.propsSnapshot.vigente).toBe(false);
  });

  it('desde la base de datos conserva todos sus datos', () => {
    const c = Consentimiento.otorgar({ ...base, tipo: 'PARENTAL' });
    const copia = Consentimiento.desdePersistencia({ ...c.propsSnapshot });
    expect(copia.id).toBe('k-1');
    expect(copia.cuentaResponsableId).toBe('c-1');
  });
});
