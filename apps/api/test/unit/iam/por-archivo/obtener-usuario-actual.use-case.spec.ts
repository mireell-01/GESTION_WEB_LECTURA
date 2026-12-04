import { describe, expect, it } from 'vitest';

import { ObtenerUsuarioActualUseCase } from '../../../../src/modules/iam/application/use-cases/obtener-usuario-actual.use-case';
import { NoEncontradoError } from '../../../../src/modules/shared-kernel/public-api';
import { crearEntorno, cuentaActiva, perfilEstudiante } from '../dobles';

/**
 * Nivel 1 — obtener-usuario-actual.use-case.ts: lo mínimo para saludar a quien entró.
 * Partición: estudiante (alias y avatar, sin correo) · adulto (nombre, correo y MFA) · sujeto inexistente.
 */
describe('[IAM][Core][Fast] ObtenerUsuarioActual', () => {
  it('a un estudiante le devuelve alias, avatar y rango de edad, nunca datos de adultos', async () => {
    const e = crearEntorno();
    const cuenta = await cuentaActiva(e);
    const perfil = await perfilEstudiante(e, cuenta.id, { alias: 'Diego', avatar: 'leon' });
    const caso = new ObtenerUsuarioActualUseCase(e.cuentas, e.perfiles, e.reloj.ahora);
    const yo = await caso.ejecutar({ sub: perfil.id, rol: 'ESTUDIANTE', mfa: true, sid: 's' });
    expect(yo).toEqual({ id: perfil.id, rol: 'ESTUDIANTE', mfa: false, alias: 'Diego', avatar: 'leon', rangoEdad: 'R2' });
  });

  it('a un adulto le devuelve nombre, correo y si tiene MFA', async () => {
    const e = crearEntorno();
    const cuenta = await cuentaActiva(e, { rol: 'DOCENTE', email: 'doc@lectoaventura.test' });
    const yo = await new ObtenerUsuarioActualUseCase(e.cuentas, e.perfiles, e.reloj.ahora).ejecutar({
      sub: cuenta.id,
      rol: 'DOCENTE',
      mfa: false,
      sid: 's',
    });
    expect(yo).toMatchObject({ nombre: 'Ana Ríos', email: 'doc@lectoaventura.test', mfa: false, mfaHabilitado: false });
  });

  it.each(['ESTUDIANTE', 'FAMILIAR'] as const)('si el %s ya no existe responde "no encontrado"', async (rol) => {
    const e = crearEntorno();
    const caso = new ObtenerUsuarioActualUseCase(e.cuentas, e.perfiles, e.reloj.ahora);
    await expect(caso.ejecutar({ sub: 'nadie', rol, mfa: false, sid: 's' })).rejects.toBeInstanceOf(NoEncontradoError);
  });
});
