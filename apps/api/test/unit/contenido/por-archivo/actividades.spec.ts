import { describe, expect, it } from 'vitest';

import {
  ActividadNueva,
  construirActividades,
  MAX_ACTIVIDADES,
  MAX_ITEMS_POR_ACTIVIDAD,
  MODALIDADES_POR_TIPO,
  problemasDeActividades,
} from '../../../../src/modules/contenido/domain/services/actividades';
import { DatoLecturaInvalidoError } from '../../../../src/modules/contenido/domain/errors/errores-contenido';

/**
 * Nivel 1 — actividades.ts (RF-024, RN-06): las preguntas antes, durante y después de leer, con sus pistas P1–P3.
 * Partición de cada modalidad (selección única/múltiple, ordenamiento, escritura, evidencia) y sus valores límite.
 */
let n = 0;
const id = () => `x-${++n}`;
const ORACIONES = new Set(['o-1', 'o-2']);
type ItemNuevo = ActividadNueva['items'][number];
const seleccion = (cambios: Partial<ItemNuevo> = {}): ItemNuevo => ({
  habilidad: 'LIT', nivelDificultad: 2, modalidad: 'SELECCION', enunciado: '¿Quién cuidó a Pancho?',
  opciones: ['La niña', 'El zorro', 'Nadie'], indiceCorrecto: 0, explicacionModelada: 'Lo dice el texto.',
  pistas: [{ nivel: 'P1', texto: 'Relee el segundo párrafo' }], ...cambios,
});
const actividad = (cambios: Partial<ActividadNueva> = {}, items: ItemNuevo[] = [seleccion()]): ActividadNueva => ({ momento: 'DESPUES', tipo: 'SELECCION', items, ...cambios });
const construir = (lista: ActividadNueva[]) => construirActividades(lista, ORACIONES, id);
const error = (lista: ActividadNueva[]) => {
  try {
    construir(lista);
    return null;
  } catch (e) {
    expect(e).toBeInstanceOf(DatoLecturaInvalidoError);
    return (e as Error).message;
  }
};

describe('[Contenido][Core][Fast] construirActividades: estructura y orden', () => {
  it('ordena antes → durante → después, numera y marca las preguntas cerradas', () => {
    const r = construir([actividad(), actividad({ momento: 'ANTES', tipo: 'PREDICCION' }, [seleccion()]), actividad({ momento: 'DURANTE', oracionAnclajeId: 'o-1' })]);
    expect(r.map((a) => [a.momento, a.orden])).toEqual([['ANTES', 1], ['DURANTE', 2], ['DESPUES', 3]]);
    expect(r[1]!.oracionAnclajeId).toBe('o-1');
    expect(r[2]!.items[0]).toMatchObject({ orden: 1, esCerrado: true, respuestaCorrecta: { indice: 0 } });
  });

  it('una actividad "durante" necesita una oración de esta lectura', () => {
    expect(error([actividad({ momento: 'DURANTE' })])).toMatch(/necesita la oración/);
    expect(error([actividad({ momento: 'DURANTE', oracionAnclajeId: 'o-99' })])).toMatch(/necesita la oración/);
  });

  it('valores límite: hasta 30 actividades y de 1 a 10 preguntas cada una', () => {
    expect([MAX_ACTIVIDADES, MAX_ITEMS_POR_ACTIVIDAD]).toEqual([30, 10]);
    expect(error(Array.from({ length: 31 }, () => actividad()))).toMatch(/hasta 30 actividades/);
    expect(construir(Array.from({ length: 30 }, () => actividad()))).toHaveLength(30);
    expect(error([actividad({}, [])])).toMatch(/entre 1 y 10 preguntas/);
    expect(error([actividad({}, Array.from({ length: 11 }, () => seleccion()))])).toMatch(/entre 1 y 10 preguntas/);
  });

  it('rechaza momento, tipo, habilidad o dificultad desconocidos y modalidades que no corresponden', () => {
    expect(error([actividad({ momento: 'NUNCA' })])).toMatch(/antes, durante o después/);
    expect(error([actividad({ tipo: 'JUEGO' })])).toMatch(/tipo de actividad desconocido/);
    expect(error([actividad({}, [seleccion({ habilidad: 'XYZ' })])])).toMatch(/elige la habilidad/);
    expect(error([actividad({}, [seleccion({ nivelDificultad: 6 })])])).toMatch(/de 1 a 5/);
    expect(MODALIDADES_POR_TIPO.ORDENAMIENTO).toEqual(['ORDENAMIENTO']);
    expect(error([actividad({ tipo: 'ORDENAMIENTO' })])).toMatch(/no corresponde al tipo/);
  });
});

describe('[Contenido][Core][Fast] construirActividades: cada forma de responder', () => {
  it('selección única: 2 a 5 opciones distintas y una correcta que exista', () => {
    expect(error([actividad({}, [seleccion({ opciones: ['Sola'] })])])).toMatch(/de 2 a 5 opciones/);
    expect(error([actividad({}, [seleccion({ opciones: ['a', 'b', 'c', 'd', 'e', 'f'] })])])).toMatch(/de 2 a 5 opciones/);
    expect(error([actividad({}, [seleccion({ opciones: ['Sí', 'SÍ'] })])])).toMatch(/opciones repetidas/);
    expect(error([actividad({}, [seleccion({ indiceCorrecto: 3 })])])).toMatch(/marca la opción correcta/);
  });

  it('selección múltiple: al menos 2 correctas pero no todas', () => {
    const ok = construir([actividad({}, [seleccion({ indicesCorrectos: [2, 0, 0] })])]);
    expect(ok[0]!.items[0]).toMatchObject({ contenido: { multiple: true }, respuestaCorrecta: { indices: [0, 2] } });
    expect(error([actividad({}, [seleccion({ indicesCorrectos: [0] })])])).toMatch(/al menos 2/);
    expect(error([actividad({}, [seleccion({ indicesCorrectos: [0, 1, 2] })])])).toMatch(/y no todas/);
  });

  it('ordenamiento: 2 a 8 elementos, la respuesta es el orden escrito', () => {
    const orden = { modalidad: 'ORDENAMIENTO', opciones: undefined, indiceCorrecto: undefined };
    const r = construir([actividad({ tipo: 'ORDENAMIENTO' }, [seleccion({ ...orden, elementos: ['Nace', 'Crece', 'Vuela'] })])]);
    expect(r[0]!.items[0]!.respuestaCorrecta).toEqual({ orden: [0, 1, 2] });
    expect(error([actividad({ tipo: 'ORDENAMIENTO' }, [seleccion({ ...orden, elementos: ['Solo'] })])])).toMatch(/de 2 a 8/);
    expect(error([actividad({ tipo: 'ORDENAMIENTO' }, [seleccion({ ...orden, elementos: Array(9).fill('x') })])])).toMatch(/de 2 a 8/);
  });

  it('escritura: mínimo de palabras opcional, de 1 a 200; es pregunta abierta', () => {
    const escribir = (minPalabras?: number) => actividad({ tipo: 'ESCRITURA' }, [seleccion({ modalidad: 'ESCRITURA', minPalabras, pistas: [] })]);
    expect(construir([escribir(10)])[0]!.items[0]).toMatchObject({ esCerrado: false, contenido: { minPalabras: 10 }, respuestaCorrecta: null });
    expect(construir([escribir()])[0]!.items[0]!.contenido).toEqual({});
    expect(error([escribir(0)])).toMatch(/de 1 a 200/);
    expect(error([escribir(201)])).toMatch(/de 1 a 200/);
  });

  it('evidencia: las claves deben ser oraciones de esta lectura', () => {
    const evidencia = (clavesEvidencia: string[]) => actividad({ tipo: 'EVIDENCIA' }, [seleccion({ modalidad: 'EVIDENCIA', clavesEvidencia })]);
    expect(construir([evidencia(['o-1', 'o-1'])])[0]!.items[0]!.clavesEvidencia).toEqual(['o-1']);
    expect(error([evidencia(['o-99'])])).toMatch(/evidencias deben ser oraciones/);
  });

  it('pistas progresivas: P1, luego P2, luego P3, cada una una vez', () => {
    const conPistas = (pistas: { nivel: string; texto: string }[]) => [actividad({}, [seleccion({ pistas })])];
    expect(construir(conPistas([{ nivel: 'P2', texto: 'Segunda pista' }, { nivel: 'P1', texto: 'Primera pista' }]))[0]!.items[0]!.pistas.map((p) => p.nivel)).toEqual(['P1', 'P2']);
    expect(error(conPistas([{ nivel: 'P2', texto: 'Sin la primera' }]))).toMatch(/empezando por P1/);
    expect(error(conPistas([{ nivel: 'P1', texto: 'Una' }, { nivel: 'P1', texto: 'Otra' }]))).toMatch(/una sola vez/);
    expect(error(conPistas([{ nivel: 'P4', texto: 'No existe' }]))).toMatch(/P1, P2 y P3/);
  });
});

describe('[Contenido][Core][Fast] problemasDeActividades: lista para publicar (RN-06)', () => {
  it('una lectura bien armada no tiene problemas', () => {
    expect(problemasDeActividades(construir([actividad()]))).toEqual([]);
  });

  it('pide una actividad para después de leer', () => {
    expect(problemasDeActividades(construir([actividad({ momento: 'ANTES', tipo: 'PREDICCION' })]))).toContain('Agrega al menos una actividad para después de leer');
  });

  it('las preguntas cerradas necesitan la pista P1 y las de evidencia, sus oraciones marcadas', () => {
    const p = problemasDeActividades(construir([actividad({}, [seleccion({ pistas: [] })]), actividad({ tipo: 'EVIDENCIA' }, [seleccion({ modalidad: 'EVIDENCIA', clavesEvidencia: [] })])]));
    expect(p).toContain('Actividad 1, pregunta 1: falta la pista P1');
    expect(p).toContain('Actividad 2, pregunta 1: marca las oraciones que son evidencia');
  });

  it('una pista nunca dice la respuesta correcta, aunque cambien tildes o mayúsculas', () => {
    const p = problemasDeActividades(construir([actividad({}, [seleccion({ pistas: [{ nivel: 'P1', texto: 'Fue LA NIÑA, claro' }] })])]));
    expect(p).toContain('Actividad 1, pregunta 1: una pista revela la respuesta correcta');
  });
});
