import { describe, expect, it } from 'vitest';

import { DatoLecturaInvalidoError } from '../../../../src/modules/contenido/domain/errors/errores-contenido';
import {
  HABILIDADES,
  MetadatosLectura,
  RANGOS_EDAD,
  TIPOS_TEXTO,
} from '../../../../src/modules/contenido/domain/value-objects/metadatos-lectura';

/** Nivel 1 — metadatos-lectura.ts (RF-021): título, edad, dificultad, temática, tipo de texto y habilidades. */
const base = { titulo: 'La llama Pancho', rangoEdad: 'R2', nivelDificultad: 3, tematica: 'Animales', tipoTexto: 'CUENTO', habilidadesObjetivo: ['LIT', 'INF'] };

describe('[Contenido][Core][Fast] MetadatosLectura: datos de una lectura', () => {
  it('catálogos: 3 rangos de edad, 5 habilidades y 9 tipos de texto', () => {
    expect(RANGOS_EDAD).toEqual(['R1', 'R2', 'R3']);
    expect(HABILIDADES).toEqual(['LIT', 'INF', 'VOC', 'CRI', 'ARG']);
    expect(TIPOS_TEXTO).toHaveLength(9);
  });

  it('acepta datos válidos, quita espacios y habilidades repetidas', () => {
    const m = MetadatosLectura.de({ ...base, titulo: '  La llama Pancho ', habilidadesObjetivo: ['LIT', 'LIT', 'VOC'], licencia: '  ' });
    expect(m.datos).toEqual({ ...base, habilidadesObjetivo: ['LIT', 'VOC'], licencia: null });
  });

  it.each([
    ['título de 2 letras', { titulo: 'Lo' }, /título/],
    ['título de 121 letras', { titulo: 'a'.repeat(121) }, /título/],
    ['rango de edad desconocido', { rangoEdad: 'R4' }, /rango de edad/],
    ['dificultad 0', { nivelDificultad: 0 }, /de 1 a 5/],
    ['dificultad 6', { nivelDificultad: 6 }, /de 1 a 5/],
    ['dificultad 2.5', { nivelDificultad: 2.5 }, /de 1 a 5/],
    ['temática de 1 letra', { tematica: 'A' }, /temática/],
    ['temática de 61 letras', { tematica: 'a'.repeat(61) }, /temática/],
    ['tipo de texto desconocido', { tipoTexto: 'NOVELA' }, /tipo de texto/],
    ['habilidad desconocida', { habilidadesObjetivo: ['LIT', 'XYZ'] }, /LIT, INF, VOC, CRI y ARG/],
    ['licencia de 121 letras', { licencia: 'a'.repeat(121) }, /licencia/],
  ])('rechaza %s', (_caso, cambio, mensaje) => {
    expect(() => MetadatosLectura.de({ ...base, ...cambio })).toThrow(DatoLecturaInvalidoError);
    expect(() => MetadatosLectura.de({ ...base, ...cambio })).toThrow(mensaje);
  });

  it.each([
    ['título de 3 letras', { titulo: 'Sol' }],
    ['título de 120 letras', { titulo: 'a'.repeat(120) }],
    ['dificultad 1', { nivelDificultad: 1 }],
    ['dificultad 5', { nivelDificultad: 5 }],
    ['sin habilidades', { habilidadesObjetivo: [] }],
    ['licencia de 120 letras', { licencia: 'a'.repeat(120) }],
  ])('acepta el límite: %s', (_caso, cambio) => {
    expect(() => MetadatosLectura.de({ ...base, ...cambio })).not.toThrow();
  });
});
