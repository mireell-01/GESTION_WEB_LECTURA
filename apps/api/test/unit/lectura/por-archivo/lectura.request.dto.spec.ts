import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { describe, expect, it } from 'vitest';

import {
  DecisionRequestDto,
  FinalizarRequestDto,
  IniciarSesionRequestDto,
  PrediccionRequestDto,
  RespuestaRequestDto,
  RespuestasAbiertasQueryDto,
  ValoracionRequestDto,
} from '../../../../src/modules/lectura/interface/dto/lectura.request.dto';

/**
 * Nivel 1 — lectura.request.dto.ts: la forma de cada petición. Los textos admiten hasta 600 (el dominio explica el
 * límite de 500 con un mensaje para el niño); listas e índices tienen tope.
 */
const uuid = (n: number) => `0192f000-0000-7000-8000-${String(n).padStart(12, '0')}`;
const errores = async <T extends object>(clase: new () => T, datos: object) =>
  (await validate(plainToInstance(clase, datos))).map((e) => e.property).sort();

describe('[Lectura][Menor][Fast] Validación de las peticiones de Lectura', () => {
  it('iniciar: la lectura y, si viene de su docente, la asignación (UUID)', async () => {
    expect(await errores(IniciarSesionRequestDto, { lecturaId: uuid(1) })).toEqual([]);
    expect(await errores(IniciarSesionRequestDto, { lecturaId: uuid(1), asignacionId: uuid(2) })).toEqual([]);
    expect(await errores(IniciarSesionRequestDto, { lecturaId: 'killa', asignacionId: 'tarea' })).toEqual(['asignacionId', 'lecturaId']);
  });

  it('predicción y reflexión: hasta 600 caracteres; la opción, de 0 a 4', async () => {
    expect(await errores(PrediccionRequestDto, { texto: 'x'.repeat(600) })).toEqual([]);
    expect(await errores(PrediccionRequestDto, { texto: 'x'.repeat(601), indice: 5 })).toEqual(['indice', 'texto']);
    expect(await errores(FinalizarRequestDto, { reflexion: 'y'.repeat(600) })).toEqual([]);
    expect(await errores(FinalizarRequestDto, {})).toEqual(['reflexion']);
  });

  it('respuesta: ítem y clave UUID; topes de índices (5), orden (8) y oraciones (400)', async () => {
    const base = { itemId: uuid(1), idempotencyKey: uuid(2) };
    expect(await errores(RespuestaRequestDto, { ...base, indices: [0, 1, 2, 3, 4], orden: [0, 1, 2, 3, 4, 5, 6, 7], texto: 'Hola', porVoz: true })).toEqual([]);
    expect(await errores(RespuestaRequestDto, { ...base, indices: [0, 1, 2, 3, 4, 5], orden: Array.from({ length: 9 }, (_, i) => i) })).toEqual(['indices', 'orden']);
    expect(await errores(RespuestaRequestDto, { ...base, oraciones: Array.from({ length: 401 }, (_, i) => uuid(i)) })).toEqual(['oraciones']);
    expect(await errores(RespuestaRequestDto, { ...base, oraciones: ['o4'], porVoz: 'si' })).toEqual(['oraciones', 'porVoz']);
    expect(await errores(RespuestaRequestDto, { itemId: 'it', idempotencyKey: 'k' })).toEqual(['idempotencyKey', 'itemId']);
  });

  it('decisión: nodo UUID y uno de hasta 3 caminos', async () => {
    expect(await errores(DecisionRequestDto, { nodoId: uuid(1), opcion: 2 })).toEqual([]);
    expect(await errores(DecisionRequestDto, { nodoId: uuid(1), opcion: 3 })).toEqual(['opcion']);
  });

  it('revisión: solo pendientes o valoradas; la rúbrica de 1 a 3 con comentario de hasta 300', async () => {
    expect(await errores(RespuestasAbiertasQueryDto, {})).toEqual([]);
    expect(await errores(RespuestasAbiertasQueryDto, { estado: 'ENVIADA' })).toEqual(['estado']);
    expect(await errores(ValoracionRequestDto, { nivel: 3, comentario: 'z'.repeat(300) })).toEqual([]);
    expect(await errores(ValoracionRequestDto, { nivel: 0, comentario: 'z'.repeat(301) })).toEqual(['comentario', 'nivel']);
  });
});
