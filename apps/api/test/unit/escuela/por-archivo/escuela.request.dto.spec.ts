import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { describe, expect, it } from 'vitest';

import {
  CanjearInvitacionRequestDto,
  CrearAsignacionRequestDto,
  CrearAulaRequestDto,
  EnviarMensajeRequestDto,
  MatricularRequestDto,
  TarjetasRequestDto,
} from '../../../../src/modules/escuela/interface/dto/escuela.request.dto';

/**
 * Nivel 1 — escuela.request.dto.ts: la primera puerta de la API (caja negra con partición de equivalencia y valores
 * límite). Devuelve los campos con error; vacío si todo está bien.
 */
async function errores<T extends object>(clase: new () => T, datos: object): Promise<string[]> {
  return (await validate(plainToInstance(clase, datos))).map((e) => e.property);
}

const aula = { nombre: 'magicos', grado: '3', anioLectivo: 2026, institucion: 'IE 38001', autoridadConsentimiento: 'Dir. Ruiz', declaraConsentimiento: true };

describe('[Escuela][Core][Fast] Validación de datos de entrada de Escuela', () => {
  it('crear aula: datos completos pasan', async () => {
    expect(await errores(CrearAulaRequestDto, aula)).toEqual([]);
  });

  it.each([
    ['nombre de 1 letra', { nombre: 'A' }, 'nombre'],
    ['nombre de 61 letras', { nombre: 'a'.repeat(61) }, 'nombre'],
    ['grado 0', { grado: '0' }, 'grado'],
    ['grado 7 (secundaria)', { grado: '7' }, 'grado'],
    ['año con decimales', { anioLectivo: 2026.5 }, 'anioLectivo'],
    ['autoridad de 2 letras', { autoridadConsentimiento: 'Al' }, 'autoridadConsentimiento'],
    ['sin declarar el consentimiento', { declaraConsentimiento: false }, 'declaraConsentimiento'],
  ])('crear aula rechaza %s', async (_caso, cambio, campo) => {
    expect(await errores(CrearAulaRequestDto, { ...aula, ...cambio })).toEqual([campo]);
  });

  it.each([
    ['nombre de 2 letras', { nombre: 'Al' }],
    ['nombre de 60 letras', { nombre: 'a'.repeat(60) }],
    ['grado 1', { grado: '1' }],
    ['grado 6', { grado: '6' }],
  ])('crear aula acepta el límite: %s', async (_caso, cambio) => {
    expect(await errores(CrearAulaRequestDto, { ...aula, ...cambio })).toEqual([]);
  });

  it('matricular: alias de 2 a 20 letras y año/mes enteros', async () => {
    const base = { alias: 'Ana', anioNacimiento: 2018, mesNacimiento: 5, avatar: 'zorro' };
    expect(await errores(MatricularRequestDto, base)).toEqual([]);
    expect(await errores(MatricularRequestDto, { ...base, alias: 'A' })).toEqual(['alias']);
    expect(await errores(MatricularRequestDto, { ...base, alias: 'a'.repeat(21) })).toEqual(['alias']);
    expect(await errores(MatricularRequestDto, { ...base, mesNacimiento: '5' })).toEqual(['mesNacimiento']);
  });

  it('tarjetas: de 1 a 45 estudiantes', async () => {
    const ids = (n: number) => Array.from({ length: n }, (_, i) => `e-${i}`);
    expect(await errores(TarjetasRequestDto, { estudianteIds: ids(0) })).toEqual(['estudianteIds']);
    expect(await errores(TarjetasRequestDto, { estudianteIds: ids(1) })).toEqual([]);
    expect(await errores(TarjetasRequestDto, { estudianteIds: ids(45) })).toEqual([]);
    expect(await errores(TarjetasRequestDto, { estudianteIds: ids(46) })).toEqual(['estudianteIds']);
  });

  it('asignación: tipo conocido, fechas AAAA-MM-DD e inicio opcional', async () => {
    const base = { tipo: 'LECTURA', contenidoId: 'l-1', fechaLimite: '2026-10-22' };
    expect(await errores(CrearAsignacionRequestDto, base)).toEqual([]);
    expect(await errores(CrearAsignacionRequestDto, { ...base, tipo: 'TAREA' })).toEqual(['tipo']);
    expect(await errores(CrearAsignacionRequestDto, { ...base, fechaLimite: '22/10/2026' })).toEqual(['fechaLimite']);
    expect(await errores(CrearAsignacionRequestDto, { ...base, fechaInicio: '2026-1-5' })).toEqual(['fechaInicio']);
  });

  it('código de invitación hasta 20 caracteres; mensajito con sticker válido y estudiante como UUID', async () => {
    expect(await errores(CanjearInvitacionRequestDto, { codigo: 'K7M3-PQ2R' })).toEqual([]);
    expect(await errores(CanjearInvitacionRequestDto, { codigo: 'x'.repeat(21) })).toEqual(['codigo']);
    expect(await errores(EnviarMensajeRequestDto, { sticker: 'SOL', texto: 'Hola' })).toEqual([]);
    expect(await errores(EnviarMensajeRequestDto, { sticker: 'CALAVERA', texto: 'Hola' })).toEqual(['sticker']);
    expect(await errores(EnviarMensajeRequestDto, { sticker: 'SOL', texto: 'Hola', estudianteId: 'no-uuid' })).toEqual(['estudianteId']);
    expect(await errores(EnviarMensajeRequestDto, { sticker: 'SOL', texto: 'a'.repeat(401) })).toEqual(['texto']);
  });
});
