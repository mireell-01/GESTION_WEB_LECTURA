import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { describe, expect, it } from 'vitest';

import { MAX_ACTIVIDADES, MAX_CARACTERES_TEXTO, MAX_NODOS } from '../../../../src/modules/contenido/application/dto/contrato-contenido';
import {
  ActividadesRequestDto,
  BibliotecaQueryDto,
  BorradorRequestDto,
  CrearLecturaRequestDto,
  DividirRequestDto,
  GrafoRequestDto,
  RechazarRequestDto,
  SolicitarSubidaRequestDto,
} from '../../../../src/modules/contenido/interface/dto/contenido.request.dto';

/**
 * Nivel 1 — contenido.request.dto.ts: la primera puerta de la API de Contenido (caja negra con partición de
 * equivalencia y valores límite). Devuelve los campos con error; vacío si todo está bien.
 */
async function errores<T extends object>(clase: new () => T, datos: object): Promise<string[]> {
  return (await validate(plainToInstance(clase, datos))).map((e) => e.property);
}

const metadatos = { titulo: 'El zorro', rangoEdad: 'R2', nivelDificultad: 2, tematica: 'Animales', tipoTexto: 'CUENTO', habilidadesObjetivo: ['LIT'], licencia: 'CC BY 4.0' };
const crear = (cambios: object = {}, texto = 'Había una vez.') => errores(CrearLecturaRequestDto, { metadatos: { ...metadatos, ...cambios }, texto });

describe('[Contenido][Core][Fast] Validación de la entrada de Contenido', () => {
  it('crear lectura: datos completos pasan, con o sin licencia', async () => {
    expect(await crear()).toEqual([]);
    expect(await crear({ licencia: null })).toEqual([]);
  });

  it.each([
    ['título de 121 caracteres', { titulo: 'a'.repeat(121) }],
    ['rango de edad R4', { rangoEdad: 'R4' }],
    ['nivel 0', { nivelDificultad: 0 }],
    ['nivel 6', { nivelDificultad: 6 }],
    ['nivel con decimales', { nivelDificultad: 2.5 }],
    ['temática de 61 caracteres', { tematica: 'a'.repeat(61) }],
    ['tipo de texto inventado', { tipoTexto: 'NOVELA' }],
    ['una habilidad inventada', { habilidadesObjetivo: ['LIT', 'MAGIA'] }],
    ['licencia de 121 caracteres', { licencia: 'a'.repeat(121) }],
  ])('crear lectura rechaza %s (en los metadatos)', async (_caso, cambio) => {
    expect(await crear(cambio)).toEqual(['metadatos']);
  });

  it.each([
    ['título de 120', { titulo: 'a'.repeat(120) }],
    ['nivel 1', { nivelDificultad: 1 }],
    ['nivel 5', { nivelDificultad: 5 }],
    ['temática de 60', { tematica: 'a'.repeat(60) }],
  ])('crear lectura acepta el límite: %s', async (_caso, cambio) => {
    expect(await crear(cambio)).toEqual([]);
  });

  it(`el texto admite hasta ${MAX_CARACTERES_TEXTO} caracteres`, async () => {
    expect(await crear({}, 'a'.repeat(MAX_CARACTERES_TEXTO))).toEqual([]);
    expect(await crear({}, 'a'.repeat(MAX_CARACTERES_TEXTO + 1))).toEqual(['texto']);
  });

  it('el borrador puede cambiar solo una parte; lo que llega se valida igual', async () => {
    expect(await errores(BorradorRequestDto, {})).toEqual([]);
    expect(await errores(BorradorRequestDto, { texto: 'a'.repeat(MAX_CARACTERES_TEXTO + 1) })).toEqual(['texto']);
    expect(await errores(BorradorRequestDto, { metadatos: { ...metadatos, rangoEdad: 'R0' } })).toEqual(['metadatos']);
  });

  it('dividir una oración: la posición es un entero desde 1', async () => {
    expect(await errores(DividirRequestDto, { posicion: 1 })).toEqual([]);
    expect(await errores(DividirRequestDto, { posicion: 0 })).toEqual(['posicion']);
    expect(await errores(DividirRequestDto, { posicion: 1.5 })).toEqual(['posicion']);
  });

  it(`actividades: hasta ${MAX_ACTIVIDADES}, y cada una es un objeto`, async () => {
    const lista = (n: number) => Array.from({ length: n }, () => ({ momento: 'DESPUES' }));
    expect(await errores(ActividadesRequestDto, { actividades: lista(MAX_ACTIVIDADES) })).toEqual([]);
    expect(await errores(ActividadesRequestDto, { actividades: lista(MAX_ACTIVIDADES + 1) })).toEqual(['actividades']);
    expect(await errores(ActividadesRequestDto, { actividades: ['texto suelto'] })).toEqual(['actividades']);
  });

  it(`historia ramificada: hasta ${MAX_NODOS} nodos`, async () => {
    const nodos = (n: number) => Array.from({ length: n }, (_, i) => ({ clave: `n${i}` }));
    expect(await errores(GrafoRequestDto, { nodos: nodos(MAX_NODOS) })).toEqual([]);
    expect(await errores(GrafoRequestDto, { nodos: nodos(MAX_NODOS + 1) })).toEqual(['nodos']);
  });

  it('solicitar una subida: tipo, formato, tamaño, texto alternativo y duración', async () => {
    const base = { lecturaId: 'l-1', tipo: 'IMAGEN', tipoMime: 'image/webp', bytes: 1, textoAlternativo: 'Zorro' };
    expect(await errores(SolicitarSubidaRequestDto, base)).toEqual([]);
    expect(await errores(SolicitarSubidaRequestDto, { ...base, tipo: 'VIDEO' })).toEqual(['tipo']);
    expect(await errores(SolicitarSubidaRequestDto, { ...base, bytes: 0 })).toEqual(['bytes']);
    expect(await errores(SolicitarSubidaRequestDto, { ...base, tipoMime: 'a'.repeat(41) })).toEqual(['tipoMime']);
    expect(await errores(SolicitarSubidaRequestDto, { ...base, textoAlternativo: 'a'.repeat(251) })).toEqual(['textoAlternativo']);
    expect(await errores(SolicitarSubidaRequestDto, { ...base, tipo: 'AUDIO', duracionSeg: 1.5 })).toEqual(['duracionSeg']);
  });

  it('devolver una lectura: el motivo admite hasta 1000 caracteres', async () => {
    expect(await errores(RechazarRequestDto, { comentario: 'a'.repeat(1000) })).toEqual([]);
    expect(await errores(RechazarRequestDto, { comentario: 'a'.repeat(1001) })).toEqual(['comentario']);
  });
});

describe('[Contenido][Menor][Fast] Filtros de la biblioteca (RF-028)', () => {
  it('sin filtros es válido; el nivel llega como texto en la URL y se convierte', async () => {
    expect(await errores(BibliotecaQueryDto, {})).toEqual([]);
    expect(await errores(BibliotecaQueryDto, { nivel: '3', edad: 'R1', tipo: 'POEMA', habilidad: 'INF', tema: 'mar' })).toEqual([]);
  });

  it.each([
    ['nivel 0', { nivel: '0' }, 'nivel'],
    ['nivel 6', { nivel: '6' }, 'nivel'],
    ['nivel que no es número', { nivel: 'alto' }, 'nivel'],
    ['edad R4', { edad: 'R4' }, 'edad'],
    ['tipo inventado', { tipo: 'NOVELA' }, 'tipo'],
    ['habilidad inventada', { habilidad: 'MAGIA' }, 'habilidad'],
    ['tema de 61 caracteres', { tema: 'a'.repeat(61) }, 'tema'],
    ['cursor de 401 caracteres', { cursor: 'a'.repeat(401) }, 'cursor'],
  ])('rechaza %s', async (_caso, filtro, campo) => {
    expect(await errores(BibliotecaQueryDto, filtro)).toEqual([campo]);
  });
});
