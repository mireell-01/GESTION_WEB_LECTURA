import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { describe, expect, it } from 'vitest';

import {
  AltaDocenteRequestDto,
  ConsultaAuditoriaRequestDto,
  CrearInstitucionRequestDto,
  EstadoInstitucionRequestDto,
  FiltroDocentesRequestDto,
  ParametrosGamificacionRequestDto,
} from '../../../../src/modules/administracion/interface/dto/administracion.request.dto';

/**
 * Nivel 1 — interface/dto/administracion.request.dto.ts: lo que la administración puede enviar (RF-076 a RF-078), con
 * valores límite de cada largo máximo y particiones válidas/inválidas.
 */
async function errores<T extends object>(clase: new () => T, datos: object): Promise<string[]> {
  return (await validate(plainToInstance(clase, datos))).map((e) => e.property).sort();
}
const x = (n: number) => 'x'.repeat(n);

describe('[Administracion][Menor][Fast] Formularios de la administración (RF-076 a RF-078)', () => {
  it('institución: nombre hasta 120; código modular de exactamente 7 dígitos; región hasta 60', async () => {
    expect(await errores(CrearInstitucionRequestDto, { nombre: x(120) })).toEqual([]);
    expect(await errores(CrearInstitucionRequestDto, { nombre: x(120), codigoModular: '1234567', region: x(60) })).toEqual([]);
    expect(await errores(CrearInstitucionRequestDto, { nombre: x(121), codigoModular: '123456', region: x(61) })).toEqual(['codigoModular', 'nombre', 'region']);
    expect(await errores(CrearInstitucionRequestDto, { nombre: 'IE', codigoModular: '12345678' })).toEqual(['codigoModular']);
    expect(await errores(CrearInstitucionRequestDto, { nombre: 'IE', codigoModular: '12345a7' })).toEqual(['codigoModular']);
    expect(await errores(CrearInstitucionRequestDto, {})).toEqual(['nombre']);
  });

  it('el código modular inválido avisa en español', async () => {
    const [error] = await validate(plainToInstance(CrearInstitucionRequestDto, { nombre: 'IE', codigoModular: '1' }));
    expect(Object.values(error?.constraints ?? {})).toContain('El código modular tiene 7 dígitos');
  });

  it('estado de institución: solo ACTIVA o SUSPENDIDA', async () => {
    expect(await errores(EstadoInstitucionRequestDto, { estado: 'ACTIVA' })).toEqual([]);
    expect(await errores(EstadoInstitucionRequestDto, { estado: 'SUSPENDIDA' })).toEqual([]);
    expect(await errores(EstadoInstitucionRequestDto, { estado: 'ELIMINADA' })).toEqual(['estado']);
  });

  it('alta de docente: nombre hasta 120 y un correo válido de hasta 254', async () => {
    expect(await errores(AltaDocenteRequestDto, { nombre: x(120), email: 'rosa@ejemplo.pe' })).toEqual([]);
    expect(await errores(AltaDocenteRequestDto, { nombre: x(121), email: 'no-es-correo' })).toEqual(['email', 'nombre']);
    // Valor límite del largo: 254 caracteres pasa; 256, no (ambos con forma de correo válida).
    expect(await errores(AltaDocenteRequestDto, { nombre: 'Rosa', email: `${x(64)}@${x(63)}.${x(63)}.${x(58)}.pe` })).toEqual([]);
    expect(await errores(AltaDocenteRequestDto, { nombre: 'Rosa', email: `${x(64)}@${x(63)}.${x(63)}.${x(60)}.pe` })).toEqual(['email']);
    const [error] = await validate(plainToInstance(AltaDocenteRequestDto, { nombre: 'Rosa', email: 'mal' }));
    expect(Object.values(error?.constraints ?? {})).toContain('Escribe un correo válido');
  });

  it('filtro de docentes: texto hasta 80 y un estado conocido (ambos opcionales)', async () => {
    expect(await errores(FiltroDocentesRequestDto, {})).toEqual([]);
    expect(await errores(FiltroDocentesRequestDto, { texto: x(80), estado: 'PENDIENTE_VERIFICACION' })).toEqual([]);
    expect(await errores(FiltroDocentesRequestDto, { texto: x(81), estado: 'BORRADA' })).toEqual(['estado', 'texto']);
  });

  it('consulta de auditoría: todo opcional y cada campo con su largo máximo', async () => {
    expect(await errores(ConsultaAuditoriaRequestDto, {})).toEqual([]);
    const limites = { desde: 40, hasta: 40, accion: 60, actorId: 40, recursoTipo: 40, recursoId: 80, antesDe: 80 };
    const justos = Object.fromEntries(Object.entries(limites).map(([k, n]) => [k, x(n)]));
    const pasados = Object.fromEntries(Object.entries(limites).map(([k, n]) => [k, x(n + 1)]));
    expect(await errores(ConsultaAuditoriaRequestDto, justos)).toEqual([]);
    expect(await errores(ConsultaAuditoriaRequestDto, pasados)).toEqual(Object.keys(limites).sort());
    expect(await errores(ConsultaAuditoriaRequestDto, { desde: 20261201 })).toEqual(['desde']);
  });

  it('parámetros de gamificación: las 5 secciones deben ser objetos', async () => {
    const completo = { puntos: {}, antiFarming: {}, nivelLector: {}, respuestasAbiertas: {}, insignias: {} };
    expect(await errores(ParametrosGamificacionRequestDto, completo)).toEqual([]);
    expect(await errores(ParametrosGamificacionRequestDto, { ...completo, puntos: 5, insignias: 'todas' })).toEqual(['insignias', 'puntos']);
    expect(await errores(ParametrosGamificacionRequestDto, {})).toEqual(['antiFarming', 'insignias', 'nivelLector', 'puntos', 'respuestasAbiertas']);
  });
});
