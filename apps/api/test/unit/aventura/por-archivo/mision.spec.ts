import { describe, expect, it } from 'vitest';

import { MAX_LECTURAS_POR_MISION, MAX_MISIONES_POR_MUNDO, Mision } from '../../../../src/modules/aventura/domain/entities/mision';
import { DatoMisionInvalidoError } from '../../../../src/modules/aventura/domain/errors/errores-aventura';
import { RangoEdad, uuidV7 } from '../../../../src/modules/shared-kernel/public-api';

/** Nivel 1 — entities/mision.ts (RF-032): título, descripción, lecturas, posición y edad, con sus valores límite. */
const lecturas = (n: number) => Array.from({ length: n }, () => uuidV7());
const crear = (cambios: { titulo?: string; descripcion?: string; lecturaIds?: string[]; orden?: number; rangoEdad?: string } = {}) =>
  Mision.crear({
    id: 'm-1',
    mundoId: 'mundo-1',
    rangoEdad: (cambios.rangoEdad ?? 'R2') as RangoEdad,
    orden: cambios.orden ?? 1,
    datos: { titulo: cambios.titulo ?? 'El zorro', descripcion: cambios.descripcion ?? '', lecturaIds: cambios.lecturaIds ?? lecturas(1) },
  });

describe('[Aventura][Core][Fast] Misión (RF-032)', () => {
  it.each([
    ['título de 3 letras', { titulo: 'Sol' }, true],
    ['título de 2 letras', { titulo: 'Ya' }, false],
    ['título de 80', { titulo: 'x'.repeat(80) }, true],
    ['título de 81', { titulo: 'x'.repeat(81) }, false],
    ['título solo con espacios', { titulo: '     ' }, false],
    ['descripción de 300', { descripcion: 'd'.repeat(300) }, true],
    ['descripción de 301', { descripcion: 'd'.repeat(301) }, false],
    ['1 lectura', { lecturaIds: lecturas(1) }, true],
    ['sin lecturas', { lecturaIds: [] }, false],
    [`${MAX_LECTURAS_POR_MISION} lecturas`, { lecturaIds: lecturas(MAX_LECTURAS_POR_MISION) }, true],
    [`${MAX_LECTURAS_POR_MISION + 1} lecturas`, { lecturaIds: lecturas(MAX_LECTURAS_POR_MISION + 1) }, false],
    ['una lectura que no es un id', { lecturaIds: ['no-es-uuid'] }, false],
    ['posición 1', { orden: 1 }, true],
    ['posición 0', { orden: 0 }, false],
    [`posición ${MAX_MISIONES_POR_MUNDO}`, { orden: MAX_MISIONES_POR_MUNDO }, true],
    [`posición ${MAX_MISIONES_POR_MUNDO + 1}`, { orden: MAX_MISIONES_POR_MUNDO + 1 }, false],
    ['posición con decimales', { orden: 1.5 }, false],
    ['edad R3', { rangoEdad: 'R3' }, true],
    ['edad desconocida', { rangoEdad: 'R9' }, false],
  ])('%s → válida: %s', (_caso, cambios, valida) => {
    if (valida) expect(() => crear(cambios)).not.toThrow();
    else expect(() => crear(cambios)).toThrow(DatoMisionInvalidoError);
  });

  it('una lectura repetida no se admite', () => {
    const id = uuidV7();
    expect(() => crear({ lecturaIds: [id, id] })).toThrow('Una lectura aparece dos veces');
  });

  it('normaliza los espacios del título y recorta la descripción', () => {
    const m = crear({ titulo: '  El   zorro  y el cóndor ', descripcion: '  Lee con calma  ' });
    expect([m.titulo, m.descripcion]).toEqual(['El zorro y el cóndor', 'Lee con calma']);
  });

  it('entrega copias de sus lecturas: cambiarlas afuera no cambia la misión', () => {
    const ids = lecturas(2);
    const m = crear({ lecturaIds: ids });
    ids.push(uuidV7());
    m.lecturaIds.pop();
    expect(m.lecturaIds).toHaveLength(2);
  });

  it('actualizar y mover aplican las mismas reglas; si fallan, nada cambia', () => {
    const m = crear();
    expect(() => m.actualizar({ titulo: 'No', descripcion: '', lecturaIds: lecturas(1) })).toThrow(DatoMisionInvalidoError);
    expect(() => m.moverA(21)).toThrow(DatoMisionInvalidoError);
    expect([m.titulo, m.orden]).toEqual(['El zorro', 1]);
    m.moverA(4);
    expect(m.orden).toBe(4);
  });

  it('desde la base se reconstruye sin volver a validar (respeta lo ya guardado)', () => {
    const m = Mision.desdePersistencia({ id: 'm', mundoId: 'mundo-1', rangoEdad: 'R1', orden: 2, datos: { titulo: 'Ya', descripcion: '', lecturaIds: [] } });
    expect([m.titulo, m.orden, m.lecturaIds]).toEqual(['Ya', 2, []]);
  });
});
