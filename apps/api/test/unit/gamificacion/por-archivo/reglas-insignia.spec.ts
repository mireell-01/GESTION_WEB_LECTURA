import { describe, expect, it } from 'vitest';

import {
  alcanzaNivel,
  aplicarUmbrales,
  InsigniaCatalogo,
  leerRegla,
  metaDe,
  ordenarCatalogo,
  tieneUmbral,
} from '../../../../src/modules/gamificacion/domain/services/reglas-insignia';

/**
 * Nivel 1 — reglas-insignia.ts (RF-058, RF-078): cómo se lee la regla de cada insignia del catálogo (una mal formada
 * queda fuera sin romper nada), su meta, los umbrales ajustables, los niveles CNEB y el orden del pasaporte.
 */
const insignia = (codigo: string, regla: InsigniaCatalogo['regla']): InsigniaCatalogo => ({ id: codigo.toLowerCase(), codigo, nombre: codigo, descripcion: '', regla });

describe('[Gamificacion][Core][Fast] Reglas de las insignias (RF-058)', () => {
  it('lee las cinco clases de regla válidas', () => {
    expect(leerRegla({ tipo: 'LECTURAS', meta: 1 })).toEqual({ tipo: 'LECTURAS', meta: 1 });
    expect(leerRegla({ tipo: 'EVIDENCIAS', meta: 5, extra: 'x' })).toEqual({ tipo: 'EVIDENCIAS', meta: 5 });
    expect(leerRegla({ tipo: 'NIVEL_HABILIDAD', habilidad: 'INF', nivel: 'AD' })).toEqual({ tipo: 'NIVEL_HABILIDAD', habilidad: 'INF', nivel: 'AD' });
    expect(leerRegla({ tipo: 'RACHA', dias: 7 })).toEqual({ tipo: 'RACHA', dias: 7 });
    expect(leerRegla({ tipo: 'MUNDO', numero: 2 })).toEqual({ tipo: 'MUNDO', numero: 2 });
  });

  it.each([
    ['sin regla', null],
    ['texto', 'LECTURAS'],
    ['lista', [{ tipo: 'LECTURAS', meta: 1 }]],
    ['tipo desconocido', { tipo: 'PUNTOS', meta: 100 }],
    ['meta 0 (valor límite)', { tipo: 'LECTURAS', meta: 0 }],
    ['meta con decimales', { tipo: 'EVIDENCIAS', meta: 1.5 }],
    ['meta en texto', { tipo: 'LECTURAS', meta: '3' }],
    ['habilidad que no existe', { tipo: 'NIVEL_HABILIDAD', habilidad: 'MAT', nivel: 'A' }],
    ['nivel que no existe', { tipo: 'NIVEL_HABILIDAD', habilidad: 'INF', nivel: 'Z' }],
    ['racha negativa', { tipo: 'RACHA', dias: -7 }],
    ['mundo 0', { tipo: 'MUNDO', numero: 0 }],
  ])('una regla mal formada (%s) deja la insignia fuera del juego', (_caso, json) => {
    expect(leerRegla(json)).toBeNull();
  });

  it('la meta visible ("3 de 5") existe en las de conteo y racha; esas son las que tienen umbral', () => {
    expect(metaDe({ tipo: 'LECTURAS', meta: 10 })).toBe(10);
    expect(metaDe({ tipo: 'RACHA', dias: 7 })).toBe(7);
    expect(metaDe({ tipo: 'MUNDO', numero: 2 })).toBeNull();
    expect(metaDe({ tipo: 'NIVEL_HABILIDAD', habilidad: 'LIT', nivel: 'A' })).toBeNull();
    expect(tieneUmbral({ tipo: 'EVIDENCIAS', meta: 5 })).toBe(true);
    expect(tieneUmbral({ tipo: 'MUNDO', numero: 1 })).toBe(false);
  });

  it('los umbrales de la versión vigente cambian lecturas, evidencias y días; las demás y el catálogo no cambian', () => {
    const catalogo = [
      insignia('PRIMERA_LECTURA', { tipo: 'LECTURAS', meta: 1 }),
      insignia('DETECTIVE', { tipo: 'EVIDENCIAS', meta: 5 }),
      insignia('PERSEVERANTE', { tipo: 'RACHA', dias: 7 }),
      insignia('RANGO', { tipo: 'MUNDO', numero: 2 }),
      insignia('SIN_CAMBIO', { tipo: 'LECTURAS', meta: 10 }),
    ];
    const ajustado = aplicarUmbrales(catalogo, { PRIMERA_LECTURA: 2, DETECTIVE: 3, PERSEVERANTE: 5, RANGO: 9, SIN_CAMBIO: 0 });
    expect(ajustado.map((i) => i.regla)).toEqual([
      { tipo: 'LECTURAS', meta: 2 },
      { tipo: 'EVIDENCIAS', meta: 3 },
      { tipo: 'RACHA', dias: 5 },
      { tipo: 'MUNDO', numero: 2 },
      { tipo: 'LECTURAS', meta: 10 },
    ]);
    expect(catalogo[0]?.regla).toEqual({ tipo: 'LECTURAS', meta: 1 });
  });

  it('un nivel alcanza a los menores (AD ⊃ A ⊃ B ⊃ C) y no a los mayores', () => {
    expect(alcanzaNivel('AD', 'A')).toBe(true);
    expect(alcanzaNivel('A', 'A')).toBe(true);
    expect(alcanzaNivel('B', 'C')).toBe(true);
    expect(alcanzaNivel('A', 'AD')).toBe(false);
    expect(alcanzaNivel('C', 'B')).toBe(false);
  });

  it('orden del pasaporte: lecturas, evidencias, habilidad, racha y mundos; dentro, por número y luego por código', () => {
    const desordenado = [
      insignia('RANGO_2', { tipo: 'MUNDO', numero: 2 }),
      insignia('RACHA_7', { tipo: 'RACHA', dias: 7 }),
      insignia('LEC_10', { tipo: 'LECTURAS', meta: 10 }),
      insignia('MAESTRO', { tipo: 'NIVEL_HABILIDAD', habilidad: 'INF', nivel: 'AD' }),
      insignia('RANGO_1', { tipo: 'MUNDO', numero: 1 }),
      insignia('EVI_5', { tipo: 'EVIDENCIAS', meta: 5 }),
      insignia('LEC_1_B', { tipo: 'LECTURAS', meta: 1 }),
      insignia('LEC_1_A', { tipo: 'LECTURAS', meta: 1 }),
    ];
    expect(ordenarCatalogo(desordenado).map((i) => i.codigo)).toEqual(['LEC_1_A', 'LEC_1_B', 'LEC_10', 'EVI_5', 'MAESTRO', 'RACHA_7', 'RANGO_1', 'RANGO_2']);
    expect(desordenado[0]?.codigo).toBe('RANGO_2');
  });
});
