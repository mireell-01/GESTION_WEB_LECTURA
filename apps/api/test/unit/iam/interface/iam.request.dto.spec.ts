import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { describe, expect, it } from 'vitest';

import {
  ActualizarPerfilRequestDto,
  AutenticarAdultoRequestDto,
  CodigoMfaRequestDto,
  CodigoRequestDto,
  ConsentimientoParentalRequestDto,
  CrearPerfilRequestDto,
  IngresoEstudianteRequestDto,
  RecuperarContrasenaRequestDto,
  ReenviarVerificacionRequestDto,
  RegistrarCuentaRequestDto,
  RestablecerContrasenaRequestDto,
  RestablecerPinRequestDto,
  VincularDispositivoRequestDto,
} from '../../../../src/modules/iam/interface/dto/iam.request.dto';

/**
 * Nivel 1 — iam.request.dto.ts: la primera puerta de la API de IAM (caja negra con partición de equivalencia y
 * valores límite). Devuelve los campos con error; vacío si todo está bien. Las reglas de negocio (contraseña filtrada,
 * edad, avatar) las revisa el dominio después.
 */
async function errores<T extends object>(clase: new () => T, datos: object): Promise<string[]> {
  return (await validate(plainToInstance(clase, datos))).map((e) => e.property).sort();
}
async function mensajes<T extends object>(clase: new () => T, datos: object): Promise<string[]> {
  return (await validate(plainToInstance(clase, datos))).flatMap((e) => Object.values(e.constraints ?? {}));
}

const registro = { nombre: 'Ana Ríos', email: 'ana@colegio.pe', contrasena: 'Lectura-Segura-2026', rol: 'FAMILIAR' };

describe('[IAM][Core][Fast] Registro de cuenta adulta (RF-001)', () => {
  it('datos completos pasan, como docente o como familiar', async () => {
    expect(await errores(RegistrarCuentaRequestDto, registro)).toEqual([]);
    expect(await errores(RegistrarCuentaRequestDto, { ...registro, rol: 'DOCENTE' })).toEqual([]);
  });

  it.each([
    ['nombre de 1 letra', { nombre: 'A' }, 'nombre'],
    ['nombre de 121', { nombre: 'a'.repeat(121) }, 'nombre'],
    ['correo sin arroba', { email: 'ana.colegio.pe' }, 'email'],
    ['contraseña de 9', { contrasena: 'a'.repeat(9) }, 'contrasena'],
    ['contraseña de 129', { contrasena: 'a'.repeat(129) }, 'contrasena'],
    ['rol de administración (nadie se registra como admin)', { rol: 'ADMIN_PLATAFORMA' }, 'rol'],
    ['rol estudiante (los niños no tienen cuenta)', { rol: 'ESTUDIANTE' }, 'rol'],
  ])('rechaza %s', async (_caso, cambio, campo) => {
    expect(await errores(RegistrarCuentaRequestDto, { ...registro, ...cambio })).toEqual([campo]);
  });

  it.each([
    ['nombre de 2', { nombre: 'Al' }],
    ['nombre de 120', { nombre: 'a'.repeat(120) }],
    ['contraseña de 10', { contrasena: 'a'.repeat(10) }],
    ['contraseña de 128', { contrasena: 'a'.repeat(128) }],
  ])('acepta el límite: %s', async (_caso, cambio) => {
    expect(await errores(RegistrarCuentaRequestDto, { ...registro, ...cambio })).toEqual([]);
  });

  it('los mensajes de error están en español', async () => {
    expect(await mensajes(RegistrarCuentaRequestDto, { ...registro, email: 'x', rol: 'OTRO' })).toEqual(
      expect.arrayContaining(['Escribe un correo electrónico válido', 'Elige si eres docente o familiar']),
    );
    // También el nombre: vacío, de una letra o demasiado largo (antes salía en inglés).
    for (const nombre of ['', 'A']) {
      expect(await mensajes(RegistrarCuentaRequestDto, { ...registro, nombre }), String(nombre)).toEqual(['Escribe tu nombre y apellido']);
    }
    expect(await mensajes(RegistrarCuentaRequestDto, { ...registro, nombre: 'a'.repeat(121) })).toEqual(['El nombre puede tener hasta 120 caracteres']);
  });
});

describe('[IAM][Core][Fast] Ingreso, enlaces y MFA (RF-002 a RF-004, RF-011)', () => {
  it('ingreso del adulto: el código MFA es opcional, pero si viene tiene 6 números', async () => {
    const base = { email: 'ana@colegio.pe', contrasena: 'x' };
    expect(await errores(AutenticarAdultoRequestDto, base)).toEqual([]);
    expect(await errores(AutenticarAdultoRequestDto, { ...base, codigoMfa: '123456' })).toEqual([]);
    for (const codigoMfa of ['12345', '1234567', '12a456']) {
      expect(await errores(AutenticarAdultoRequestDto, { ...base, codigoMfa }), codigoMfa).toEqual(['codigoMfa']);
    }
    expect(await errores(AutenticarAdultoRequestDto, { ...base, contrasena: '' })).toEqual(['contrasena']);
    expect(await errores(AutenticarAdultoRequestDto, { ...base, contrasena: 'a'.repeat(129) })).toEqual(['contrasena']);
  });

  it('el código de un enlace tiene entre 10 y 200 caracteres', async () => {
    expect(await errores(CodigoRequestDto, { codigo: 'a'.repeat(10) })).toEqual([]);
    expect(await errores(CodigoRequestDto, { codigo: 'a'.repeat(200) })).toEqual([]);
    expect(await errores(CodigoRequestDto, { codigo: 'a'.repeat(9) })).toEqual(['codigo']);
    expect(await errores(CodigoRequestDto, { codigo: 'a'.repeat(201) })).toEqual(['codigo']);
  });

  it('recuperar y reenviar piden un correo válido', async () => {
    for (const clase of [RecuperarContrasenaRequestDto, ReenviarVerificacionRequestDto]) {
      expect(await errores(clase, { email: 'ana@colegio.pe' })).toEqual([]);
      expect(await errores(clase, { email: 'ana' })).toEqual(['email']);
      expect(await errores(clase, {})).toEqual(['email']);
    }
  });

  it('restablecer: código del enlace y contraseña nueva de 10 a 128', async () => {
    const base = { codigo: 'c'.repeat(43), contrasenaNueva: 'Otra-Segura-2026' };
    expect(await errores(RestablecerContrasenaRequestDto, base)).toEqual([]);
    expect(await errores(RestablecerContrasenaRequestDto, { ...base, contrasenaNueva: 'a'.repeat(9) })).toEqual(['contrasenaNueva']);
    expect(await errores(RestablecerContrasenaRequestDto, { ...base, codigo: 'corto' })).toEqual(['codigo']);
  });

  it('el código MFA tiene exactamente 6 números', async () => {
    expect(await errores(CodigoMfaRequestDto, { codigo: '000000' })).toEqual([]);
    for (const codigo of ['', '12345', '1234567', 'abcdef', ' 123456']) expect(await errores(CodigoMfaRequestDto, { codigo }), codigo).toEqual(['codigo']);
  });
});

describe('[IAM][Core][Fast] Consentimiento y perfiles de estudiante (RF-005 a RF-008)', () => {
  it('el consentimiento exige aceptar la política (true, no "true" ni 1) y el nombre de quien lo otorga', async () => {
    expect(await errores(ConsentimientoParentalRequestDto, { otorganteNombre: 'Ana Ríos', aceptaPolitica: true })).toEqual([]);
    for (const aceptaPolitica of [false, 'true', 1, undefined]) {
      expect(await errores(ConsentimientoParentalRequestDto, { otorganteNombre: 'Ana Ríos', aceptaPolitica }), String(aceptaPolitica)).toEqual(['aceptaPolitica']);
    }
    expect(await errores(ConsentimientoParentalRequestDto, { otorganteNombre: 'An', aceptaPolitica: true })).toEqual(['otorganteNombre']);
  });

  it('crear perfil: alias de 2 a 20, año y mes enteros y PIN de 4 números', async () => {
    const perfil = { alias: 'Lucía', anioNacimiento: 2018, mesNacimiento: 5, avatar: 'zorro', pin: '2580' };
    expect(await errores(CrearPerfilRequestDto, perfil)).toEqual([]);
    expect(await errores(CrearPerfilRequestDto, { ...perfil, alias: 'L' })).toEqual(['alias']);
    expect(await errores(CrearPerfilRequestDto, { ...perfil, alias: 'a'.repeat(21) })).toEqual(['alias']);
    expect(await errores(CrearPerfilRequestDto, { ...perfil, anioNacimiento: 2018.5, mesNacimiento: '5' })).toEqual(['anioNacimiento', 'mesNacimiento']);
    for (const pin of ['258', '25801', 'abcd']) expect(await errores(CrearPerfilRequestDto, { ...perfil, pin }), pin).toEqual(['pin']);
  });

  it('actualizar perfil: todo es opcional, pero lo que llega se valida', async () => {
    expect(await errores(ActualizarPerfilRequestDto, {})).toEqual([]);
    expect(await errores(ActualizarPerfilRequestDto, { alias: 'Lu', avatar: 'panda', activo: false })).toEqual([]);
    expect(await errores(ActualizarPerfilRequestDto, { alias: 'L', activo: 'no' })).toEqual(['activo', 'alias']);
  });

  it('restablecer PIN: 4 números', async () => {
    expect(await errores(RestablecerPinRequestDto, { pinNuevo: '0000' })).toEqual([]);
    expect(await errores(RestablecerPinRequestDto, { pinNuevo: '00000' })).toEqual(['pinNuevo']);
  });

  it('activar tablet: nombre de hasta 40 caracteres (vacío vale: se usa uno por defecto)', async () => {
    expect(await errores(VincularDispositivoRequestDto, { nombre: '' })).toEqual([]);
    expect(await errores(VincularDispositivoRequestDto, { nombre: 'a'.repeat(40) })).toEqual([]);
    expect(await errores(VincularDispositivoRequestDto, { nombre: 'a'.repeat(41) })).toEqual(['nombre']);
  });

  it('ingreso del estudiante: perfil, PIN de 4 números y el token de una tablet activada (20 o más)', async () => {
    const ingreso = { perfilId: 'p-1', pin: '2580', tokenDispositivo: 't'.repeat(20) };
    expect(await errores(IngresoEstudianteRequestDto, ingreso)).toEqual([]);
    expect(await errores(IngresoEstudianteRequestDto, { ...ingreso, tokenDispositivo: 't'.repeat(19) })).toEqual(['tokenDispositivo']);
    expect(await mensajes(IngresoEstudianteRequestDto, { ...ingreso, tokenDispositivo: undefined })).toContain('Esta tablet no está activada');
    expect(await errores(IngresoEstudianteRequestDto, { ...ingreso, pin: '25 80' })).toEqual(['pin']);
  });
});
