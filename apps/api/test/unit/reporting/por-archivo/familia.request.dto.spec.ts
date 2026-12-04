import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { describe, expect, it } from 'vitest';

import {
  EjecutarTrabajosRequestDto,
  EnlaceBajaRequestDto,
  PreferenciasFamiliaRequestDto,
} from '../../../../src/modules/reporting/interface/dto/familia.request.dto';

/**
 * Nivel 1 — familia.request.dto.ts (RF-070): la preferencia del resumen semanal (sí/no), el enlace de baja (token corto
 * y el botón «One-Click» del programa de correo, RFC 8058) y, solo en desarrollo, la hora para correr los trabajos.
 */
const errores = async <T extends object>(clase: new () => T, datos: object) =>
  (await validate(plainToInstance(clase, datos))).map((e) => e.property).sort();

describe('[Reporting][Menor][Fast] Validación de lo que llega del acompañamiento familiar', () => {
  it('la preferencia del resumen es sí o no', async () => {
    expect(await errores(PreferenciasFamiliaRequestDto, { resumenSemanal: false })).toEqual([]);
    expect(await errores(PreferenciasFamiliaRequestDto, {})).toEqual(['resumenSemanal']);
    expect(await errores(PreferenciasFamiliaRequestDto, { resumenSemanal: 'no' })).toEqual(['resumenSemanal']);
  });

  it('el enlace de baja: token de hasta 200 caracteres y solo «One-Click»', async () => {
    expect(await errores(EnlaceBajaRequestDto, {})).toEqual([]);
    expect(await errores(EnlaceBajaRequestDto, { token: 'a'.repeat(200), 'List-Unsubscribe': 'One-Click' })).toEqual([]);
    expect(await errores(EnlaceBajaRequestDto, { token: 'a'.repeat(201) })).toEqual(['token']);
    expect(await errores(EnlaceBajaRequestDto, { token: 12345 })).toEqual(['token']);
    expect(await errores(EnlaceBajaRequestDto, { 'List-Unsubscribe': 'Todo' })).toEqual(['List-Unsubscribe']);
  });

  it('la hora de los trabajos (solo desarrollo) es opcional y en formato ISO 8601', async () => {
    expect(await errores(EjecutarTrabajosRequestDto, {})).toEqual([]);
    expect(await errores(EjecutarTrabajosRequestDto, { ahora: '2026-12-07T07:00:00-05:00' })).toEqual([]);
    expect(await errores(EjecutarTrabajosRequestDto, { ahora: 'el lunes' })).toEqual(['ahora']);
  });
});
