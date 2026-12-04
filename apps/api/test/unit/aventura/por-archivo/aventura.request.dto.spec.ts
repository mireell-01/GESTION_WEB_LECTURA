import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { describe, expect, it } from 'vitest';

import {
  CrearMisionRequestDto,
  DatosMisionRequestDto,
  EdadQueryDto,
  ReordenarMisionesRequestDto,
} from '../../../../src/modules/aventura/interface/dto/aventura.request.dto';

/**
 * Nivel 1 — aventura.request.dto.ts: la API rechaza en la puerta lo que no tiene forma de misión (las reglas finas las
 * aplica el dominio): 1 a 10 lecturas, hasta 20 misiones al reordenar, solo UUID y edades R1–R3.
 */
const uuid = (n: number) => `0192f000-0000-7000-8000-${String(n).padStart(12, '0')}`;
const errores = async <T extends object>(clase: new () => T, datos: object) =>
  (await validate(plainToInstance(clase, datos))).map((e) => e.property).sort();

describe('[Aventura][Menor][Fast] Validación de las peticiones de misiones', () => {
  it('datos de una misión: título hasta 120, descripción opcional hasta 600', async () => {
    const base = { titulo: 'x'.repeat(120), lecturaIds: [uuid(1)] };
    expect(await errores(DatosMisionRequestDto, base)).toEqual([]);
    expect(await errores(DatosMisionRequestDto, { ...base, descripcion: 'y'.repeat(600) })).toEqual([]);
    expect(await errores(DatosMisionRequestDto, { titulo: 'x'.repeat(121), descripcion: 'y'.repeat(601), lecturaIds: [uuid(1)] })).toEqual(['descripcion', 'titulo']);
  });

  it('lecturas: de 1 a 10, todas UUID', async () => {
    const con = (lecturaIds: unknown) => errores(DatosMisionRequestDto, { titulo: 'Misión', lecturaIds });
    expect(await con(Array.from({ length: 10 }, (_, i) => uuid(i)))).toEqual([]);
    for (const malo of [[], Array.from({ length: 11 }, (_, i) => uuid(i)), ['no-es-uuid'], 'texto']) {
      expect(await con(malo)).toEqual(['lecturaIds']);
    }
  });

  it('crear pide además la edad, solo R1, R2 o R3', async () => {
    const base = { titulo: 'Misión', lecturaIds: [uuid(1)] };
    expect(await errores(CrearMisionRequestDto, { ...base, rangoEdad: 'R3' })).toEqual([]);
    expect(await errores(CrearMisionRequestDto, { ...base, rangoEdad: 'R4' })).toEqual(['rangoEdad']);
    expect(await errores(CrearMisionRequestDto, base)).toEqual(['rangoEdad']);
  });

  it('reordenar: la edad y hasta 20 ids (vacío permitido: el dominio lo revisa)', async () => {
    const con = (misionIds: unknown) => errores(ReordenarMisionesRequestDto, { rangoEdad: 'R1', misionIds });
    expect(await con([])).toEqual([]);
    expect(await con(Array.from({ length: 20 }, (_, i) => uuid(i)))).toEqual([]);
    expect(await con(Array.from({ length: 21 }, (_, i) => uuid(i)))).toEqual(['misionIds']);
    expect(await con(['otra'])).toEqual(['misionIds']);
    expect(await errores(ReordenarMisionesRequestDto, { rangoEdad: 'X', misionIds: [] })).toEqual(['rangoEdad']);
  });

  it('la consulta por edad', async () => {
    expect(await errores(EdadQueryDto, { edad: 'R2' })).toEqual([]);
    expect(await errores(EdadQueryDto, { edad: 'r2' })).toEqual(['edad']);
    expect(await errores(EdadQueryDto, {})).toEqual(['edad']);
  });
});
