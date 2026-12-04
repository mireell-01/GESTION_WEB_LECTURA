import { describe, expect, expectTypeOf, it } from 'vitest';

import type {
  AutenticarAdultoInput,
  PerfilFamiliaVista,
  RegistrarCuentaInput,
  Reloj,
  SesionEmitida,
} from '../../../../src/modules/iam/application/dto/iam.dto';
import { vistaPerfil } from '../../../../src/modules/iam/application/services/perfiles';
import { ObtenerUsuarioActualUseCase } from '../../../../src/modules/iam/application/use-cases/obtener-usuario-actual.use-case';
import { crearEntorno, cuentaActiva, perfilEstudiante } from '../dobles';

/**
 * Nivel 1 — dto/iam.dto.ts: la forma de lo que IAM entrega. Se comprueba en tiempo de compilación (tipos) y con lo
 * que producen de verdad quienes los llenan: nadie agrega un campo de más (un hash, un token) sin que se note.
 */
describe('[IAM][Core][Fast] Forma de los datos de IAM', () => {
  it('los tipos: solo docentes y familias se registran; el código MFA es opcional; el reloj da fechas', () => {
    expectTypeOf<RegistrarCuentaInput['rol']>().toEqualTypeOf<'DOCENTE' | 'FAMILIAR'>();
    expectTypeOf<AutenticarAdultoInput['codigoMfa']>().toEqualTypeOf<string | undefined>();
    expectTypeOf<PerfilFamiliaVista['relacion']>().toEqualTypeOf<'RESPONSABLE' | 'VINCULADO'>();
    expectTypeOf<ReturnType<Reloj>>().toEqualTypeOf<Date>();
  });

  it('la sesión emitida trae exactamente sus 6 campos (el refresh token se separa después, hacia la cookie)', async () => {
    const e = crearEntorno();
    const sesion: SesionEmitida = await e.emisor.abrir({ sujetoId: 'cuenta-1', rol: 'FAMILIAR', mfa: false });
    expect(Object.keys(sesion).sort()).toEqual(['accessToken', 'expiraEnMin', 'refreshToken', 'requiereConfigurarMfa', 'rol', 'rutaInicial']);
  });

  it('la vista del perfil nunca lleva el hash del PIN y sus fechas van como texto ISO', async () => {
    const e = crearEntorno();
    const perfil = await perfilEstudiante(e, 'familia-1');
    const vista = vistaPerfil(perfil, e.reloj.ahora());
    expect(Object.keys(vista).sort()).toEqual(['activo', 'alias', 'anioNacimiento', 'avatar', 'bloqueadoHasta', 'creadoEn', 'id', 'mesNacimiento', 'rangoEdad']);
    expect(vista.creadoEn).toBe(e.reloj.ahora().toISOString());
    expect(vista.bloqueadoHasta).toBeNull();
  });

  it('el usuario actual: el adulto trae nombre y correo; el estudiante, alias y avatar; nunca ambos', async () => {
    const e = crearEntorno();
    const caso = new ObtenerUsuarioActualUseCase(e.cuentas, e.perfiles, e.reloj.ahora);
    const adulto = await cuentaActiva(e);
    const nino = await perfilEstudiante(e, adulto.id);
    const vistaAdulto = await caso.ejecutar({ sub: adulto.id, rol: 'FAMILIAR', mfa: false, sid: 's' });
    const vistaNino = await caso.ejecutar({ sub: nino.id, rol: 'ESTUDIANTE', mfa: false, sid: 's' });
    expect(Object.keys(vistaAdulto).sort()).toEqual(['email', 'id', 'mfa', 'mfaHabilitado', 'nombre', 'rol']);
    expect(Object.keys(vistaNino).sort()).toEqual(['alias', 'avatar', 'id', 'mfa', 'rangoEdad', 'rol']);
  });
});
