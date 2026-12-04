import { describe, expect, it } from 'vitest';

import {
  AsignacionDuplicadaError,
  AulaArchivadaError,
  AulaLlenaError,
  AulaSoloLecturaError,
  ContenidoNoDisponibleError,
  DatoAsignacionInvalidoError,
  DatoAulaInvalidoError,
  DatoMensajeInvalidoError,
  DemasiadasInvitacionesError,
  DemasiadosMensajesError,
  EstudianteRepetidoEnAulaError,
  FamiliaCompletaError,
  InstitucionInvalidaError,
  InstitucionRepetidaError,
  InstitucionSuspendidaError,
  InvitacionInvalidaError,
} from '../../../../src/modules/escuela/domain/errors/errores-escuela';
import { ErrorDeNegocio, TipoErrorNegocio } from '../../../../src/modules/shared-kernel/public-api';

/** Nivel 1 — errores-escuela.ts: tipo (código HTTP) y mensaje claro de cada error de Escuela. */
describe('[Escuela][Menor][Fast] Errores de Escuela', () => {
  it.each<[string, ErrorDeNegocio, TipoErrorNegocio, RegExp]>([
    ['dato de aula', new DatoAulaInvalidoError('Nombre corto'), 'VALIDACION', /^Nombre corto$/],
    ['aula archivada', new AulaArchivadaError(), 'CONFLICTO', /solo se puede consultar/],
    ['aula llena', new AulaLlenaError(45), 'CONFLICTO', /45 estudiantes/],
    ['estudiante repetido', new EstudianteRepetidoEnAulaError(), 'CONFLICTO', /alias y avatar/],
    ['dato de asignación', new DatoAsignacionInvalidoError('Fecha mal'), 'VALIDACION', /^Fecha mal$/],
    ['lectura no disponible', new ContenidoNoDisponibleError('LECTURA'), 'NO_ENCONTRADO', /Esa lectura/],
    ['misión no disponible', new ContenidoNoDisponibleError('MISION'), 'NO_ENCONTRADO', /Esa misión/],
    ['asignación duplicada', new AsignacionDuplicadaError(), 'CONFLICTO', /ya tiene esa lectura o misión/],
    ['invitación inválida', new InvitacionInvalidaError(), 'VALIDACION', /Pide uno nuevo a la docente/],
    ['demasiadas invitaciones', new DemasiadasInvitacionesError(3), 'CONFLICTO', /Ya hay 3 códigos/],
    ['familia completa', new FamiliaCompletaError('Mateo', 2), 'CONFLICTO', /Mateo ya tiene 2 familiares/],
    ['institución suspendida', new InstitucionSuspendidaError('IE 38001'), 'CONFLICTO', /«IE 38001» está suspendida/],
    ['aula en solo lectura', new AulaSoloLecturaError(), 'CONFLICTO', /solo lectura/],
    ['institución inválida', new InstitucionInvalidaError('Falta el nombre'), 'VALIDACION', /^Falta el nombre$/],
    ['institución repetida', new InstitucionRepetidaError('código modular'), 'CONFLICTO', /con ese código modular/],
    ['mensajito inválido', new DatoMensajeInvalidoError('Muy largo'), 'VALIDACION', /^Muy largo$/],
    ['demasiados mensajitos', new DemasiadosMensajesError(10), 'CONFLICTO', /Hoy ya enviaste 10 mensajitos/],
  ])('%s', (_caso, error, tipo, mensaje) => {
    expect(error).toBeInstanceOf(ErrorDeNegocio);
    expect(error.tipo).toBe(tipo);
    expect(error.message).toMatch(mensaje);
  });
});
