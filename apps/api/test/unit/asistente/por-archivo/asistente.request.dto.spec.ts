import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { describe, expect, it } from 'vitest';

import { ActivacionAulaRequestDto, ActivacionRequestDto, TurnoRequestDto } from '../../../../src/modules/asistente/interface/dto/asistente.request.dto';
import { uuidV7 } from '../../../../src/modules/shared-kernel/public-api';

/**
 * Nivel 1 — asistente.request.dto.ts: lo que llega por HTTP al asistente. El mensaje del niño (hasta 300 caracteres) o
 * un atajo; la activación (sí/no) y, para la docente, hasta 45 estudiantes con su UUID.
 */
const errores = async <T extends object>(clase: new () => T, datos: object) =>
  (await validate(plainToInstance(clase, datos))).map((e) => e.property).sort();

describe('[Asistente][Menor][Fast] Validación de lo que llega al asistente', () => {
  it('el turno lleva un mensaje de hasta 300 caracteres o uno de los atajos', async () => {
    expect(await errores(TurnoRequestDto, { mensaje: '¿Dónde busco?' })).toEqual([]);
    expect(await errores(TurnoRequestDto, { atajo: 'NO_ENTIENDO' })).toEqual([]);
    expect(await errores(TurnoRequestDto, {})).toEqual([]);
    expect(await errores(TurnoRequestDto, { mensaje: 'a'.repeat(300) })).toEqual([]);
    expect(await errores(TurnoRequestDto, { mensaje: 'a'.repeat(301) })).toEqual(['mensaje']);
    expect(await errores(TurnoRequestDto, { mensaje: 42 })).toEqual(['mensaje']);
    expect(await errores(TurnoRequestDto, { atajo: 'DAME_LA_RESPUESTA' })).toEqual(['atajo']);
  });

  it('la activación es sí o no (no un texto)', async () => {
    expect(await errores(ActivacionRequestDto, { activo: true })).toEqual([]);
    expect(await errores(ActivacionRequestDto, { activo: false })).toEqual([]);
    expect(await errores(ActivacionRequestDto, {})).toEqual(['activo']);
    expect(await errores(ActivacionRequestDto, { activo: 'true' })).toEqual(['activo']);
  });

  it('la docente puede indicar hasta 45 estudiantes, cada uno con su UUID', async () => {
    const ids = (n: number) => Array.from({ length: n }, () => uuidV7());
    expect(await errores(ActivacionAulaRequestDto, { activo: true })).toEqual([]);
    expect(await errores(ActivacionAulaRequestDto, { activo: false, estudianteIds: ids(45) })).toEqual([]);
    expect(await errores(ActivacionAulaRequestDto, { activo: true, estudianteIds: ids(46) })).toEqual(['estudianteIds']);
    expect(await errores(ActivacionAulaRequestDto, { activo: true, estudianteIds: ['nino-1'] })).toEqual(['estudianteIds']);
    expect(await errores(ActivacionAulaRequestDto, { activo: true, estudianteIds: uuidV7() })).toEqual(['estudianteIds']);
    expect(await errores(ActivacionAulaRequestDto, { estudianteIds: ids(1) })).toEqual(['activo']);
  });
});
