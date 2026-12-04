import { RequestMethod } from '@nestjs/common';
import { HTTP_CODE_METADATA, METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import type { Request, Response } from 'express';
import { describe, expect, it, vi } from 'vitest';

import type { CasosUsoIam } from '../../../../src/modules/iam/application/casos-uso-iam';
import { AuthController } from '../../../../src/modules/iam/interface/http/auth.controller';
import { ES_PUBLICO, LIMITE_TASA, PERMITE_SIN_MFA, ReglaLimiteTasa, ROLES_PERMITIDOS, UsuarioAutenticado } from '../../../../src/modules/shared-kernel/public-api';

/**
 * Nivel 1 — auth.controller.ts: las rutas de cuentas adultas y sesiones (RF-001 a RF-004, RF-010, RF-011). Qué es
 * público, qué tiene límite de intentos (RNF-019), quién configura MFA, y que el controlador delega con el usuario de
 * la sesión y maneja la cookie del refresh token. Doble: casos de uso espía.
 */
const ruta = (clase: object, metodo: string) => {
  const fn = (clase as { prototype: Record<string, unknown> }).prototype[metodo] as object;
  return {
    verbo: RequestMethod[Reflect.getMetadata(METHOD_METADATA, fn) as number],
    path: Reflect.getMetadata(PATH_METADATA, fn) as string,
    codigo: Reflect.getMetadata(HTTP_CODE_METADATA, fn) as number | undefined,
    publico: Reflect.getMetadata(ES_PUBLICO, fn) === true,
    sinMfa: Reflect.getMetadata(PERMITE_SIN_MFA, fn) === true,
    roles: Reflect.getMetadata(ROLES_PERMITIDOS, fn) as string[] | undefined,
    limites: Reflect.getMetadata(LIMITE_TASA, fn) as ReglaLimiteTasa[] | undefined,
  };
};
const res = () => {
  const r = { cookie: vi.fn(), clearCookie: vi.fn(), setHeader: vi.fn(), status: vi.fn(), json: vi.fn(), end: vi.fn() };
  r.status.mockReturnValue(r);
  return r;
};
const SESION = { accessToken: 'a', refreshToken: 'r-nuevo', expiraEnMin: 30, rol: 'DOCENTE', rutaInicial: '/docente', requiereConfigurarMfa: false };

function preparar() {
  const espia = (valor: unknown = 'ok') => vi.fn(async () => valor);
  const iam = {
    registrarCuenta: { ejecutar: espia() }, verificarCorreo: { ejecutar: espia() }, reenviarVerificacion: { ejecutar: espia() },
    autenticarAdulto: { ejecutar: espia(SESION) }, renovarSesion: { ejecutar: espia(SESION) }, recuperarContrasena: { ejecutar: espia() },
    restablecerContrasena: { ejecutar: espia() }, iniciarMfa: { ejecutar: espia() }, configurarMfa: { ejecutar: espia(SESION) },
    cerrarSesion: { ejecutar: espia() }, obtenerUsuarioActual: { ejecutar: espia() },
  };
  return { iam, ctrl: new AuthController(iam as unknown as CasosUsoIam) };
}
const docente: UsuarioAutenticado = { sub: 'cuenta-1', rol: 'DOCENTE', mfa: false, sid: 'sesion-1' };

describe('[IAM][Core][Fast] AuthController: rutas, acceso y límites', () => {
  it('cada ruta con su verbo, dirección y código de respuesta', () => {
    const tabla = Object.fromEntries(
      ['registrar', 'verificarCorreo', 'reenviarVerificacion', 'login', 'refresh', 'recuperar', 'restablecer', 'configurarMfa', 'verificarMfa', 'logout', 'yo'].map((m) => {
        const r = ruta(AuthController, m);
        return [m, `${r.verbo} ${r.path} ${r.codigo ?? '-'}`];
      }),
    );
    expect(tabla).toEqual({
      registrar: 'POST registro -', verificarCorreo: 'POST verificar-correo 200', reenviarVerificacion: 'POST verificar-correo/reenviar 202',
      login: 'POST login 200', refresh: 'POST refresh -', recuperar: 'POST recuperar 202', restablecer: 'POST restablecer 200',
      configurarMfa: 'POST mfa/configurar 200', verificarMfa: 'POST mfa/verificar 200', logout: 'POST logout 200', yo: 'GET yo -',
    });
  });

  it('registro, verificación, ingreso, renovación y recuperación son públicos; lo demás pide sesión', () => {
    const publicas = ['registrar', 'verificarCorreo', 'reenviarVerificacion', 'login', 'refresh', 'recuperar', 'restablecer'];
    for (const m of publicas) expect(ruta(AuthController, m).publico, m).toBe(true);
    for (const m of ['configurarMfa', 'verificarMfa', 'logout', 'yo']) expect(ruta(AuthController, m).publico, m).toBe(false);
  });

  it('configurar MFA, salir y ver "yo" se permiten antes de completar MFA; solo adultos configuran MFA', () => {
    for (const m of ['configurarMfa', 'verificarMfa', 'logout', 'yo']) expect(ruta(AuthController, m).sinMfa, m).toBe(true);
    for (const m of ['configurarMfa', 'verificarMfa']) {
      expect(ruta(AuthController, m).roles, m).toEqual(['DOCENTE', 'FAMILIAR', 'EDITOR', 'REVISOR', 'ADMIN_PLATAFORMA']);
    }
    expect(ruta(AuthController, 'login').sinMfa).toBe(false);
  });

  it('RNF-019: límites de intentos por IP y, al reenviar el enlace, también por correo', () => {
    expect(ruta(AuthController, 'login').limites).toEqual([{ nombre: 'ingreso-adulto', maximoPorMinuto: 10, por: 'ip' }]);
    expect(ruta(AuthController, 'recuperar').limites).toEqual([{ nombre: 'recuperar-contrasena', maximoPorMinuto: 10, por: 'ip' }]);
    expect(ruta(AuthController, 'reenviarVerificacion').limites).toEqual([
      { nombre: 'reenviar-verificacion-ip', maximoPorMinuto: 5, por: 'ip' },
      { nombre: 'reenviar-verificacion-correo', maximoPorMinuto: 1, por: { campoCuerpo: 'email' } },
    ]);
  });
});

describe('[IAM][Core][Fast] AuthController: delegación y cookie del refresh token', () => {
  it('registro, verificación, reenvío, recuperación y restablecimiento pasan lo que llegó', async () => {
    const { iam, ctrl } = preparar();
    const registro = { nombre: 'Ana', email: 'ana@x.pe', contrasena: 'Lectura-Segura-2026', rol: 'FAMILIAR' as const };
    await ctrl.registrar(registro);
    await ctrl.verificarCorreo({ codigo: 'codigo-largo-1' });
    await ctrl.reenviarVerificacion({ email: 'ana@x.pe' });
    await ctrl.recuperar({ email: 'ana@x.pe' });
    await ctrl.restablecer({ codigo: 'codigo-largo-2', contrasenaNueva: 'Otra-Segura-2026' });
    expect(iam.registrarCuenta.ejecutar).toHaveBeenCalledWith(registro);
    expect(iam.verificarCorreo.ejecutar).toHaveBeenCalledWith('codigo-largo-1');
    expect(iam.reenviarVerificacion.ejecutar).toHaveBeenCalledWith('ana@x.pe');
    expect(iam.recuperarContrasena.ejecutar).toHaveBeenCalledWith('ana@x.pe');
    expect(iam.restablecerContrasena.ejecutar).toHaveBeenCalledWith({ codigo: 'codigo-largo-2', contrasenaNueva: 'Otra-Segura-2026' });
  });

  it('al ingresar, el refresh token va a la cookie y no al cuerpo', async () => {
    const { ctrl } = preparar();
    const r = res();
    const cuerpo = await ctrl.login({ email: 'ana@x.pe', contrasena: 'x' }, r as unknown as Response);
    expect(r.cookie).toHaveBeenCalledWith('la_refresh', 'r-nuevo', expect.objectContaining({ httpOnly: true }));
    expect(cuerpo).not.toHaveProperty('refreshToken');
  });

  it('renueva con la cookie (200 con la sesión, sin el refresh en el cuerpo); si falla, la borra y deja pasar el error', async () => {
    const { iam, ctrl } = preparar();
    const pedido = { headers: { cookie: 'la_refresh=r-viejo' } } as unknown as Request;
    const ok = res();
    await ctrl.refresh(pedido, ok as unknown as Response);
    expect(iam.renovarSesion.ejecutar).toHaveBeenCalledWith('r-viejo');
    expect(ok.status).toHaveBeenCalledWith(200);
    expect(ok.cookie).toHaveBeenCalledWith('la_refresh', 'r-nuevo', expect.objectContaining({ httpOnly: true }));
    const { refreshToken: _sinRefresh, ...cuerpo } = SESION;
    expect(ok.json).toHaveBeenCalledWith(cuerpo);

    iam.renovarSesion.ejecutar.mockRejectedValueOnce(new Error('reutilizado'));
    const r = res();
    await expect(ctrl.refresh(pedido, r as unknown as Response)).rejects.toThrow('reutilizado');
    expect(r.clearCookie).toHaveBeenCalledWith('la_refresh', expect.objectContaining({ path: '/api/v1/auth' }));
    expect(r.cookie).not.toHaveBeenCalled();
  });

  it('sin cookie no hay sesión que renovar: 204 sin contenido, sin llamar al caso de uso ni tocar cookies', async () => {
    const { iam, ctrl } = preparar();
    for (const pedido of [{ headers: {} }, { headers: { cookie: 'otra=1' } }]) {
      const r = res();
      await ctrl.refresh(pedido as unknown as Request, r as unknown as Response);
      expect(r.status).toHaveBeenCalledWith(204);
      expect(r.end).toHaveBeenCalled();
      expect(r.json).not.toHaveBeenCalled();
      expect(r.cookie).not.toHaveBeenCalled();
      expect(r.clearCookie).not.toHaveBeenCalled();
    }
    expect(iam.renovarSesion.ejecutar).not.toHaveBeenCalled();
  });

  it('MFA usa la cuenta y la sesión del token, no datos del cliente', async () => {
    const { iam, ctrl } = preparar();
    await ctrl.configurarMfa(docente);
    expect(iam.iniciarMfa.ejecutar).toHaveBeenCalledWith('cuenta-1');
    const r = res();
    await ctrl.verificarMfa(docente, { codigo: '123456' }, r as unknown as Response);
    expect(iam.configurarMfa.ejecutar).toHaveBeenCalledWith({ cuentaId: 'cuenta-1', sesionId: 'sesion-1', codigo: '123456' });
    expect(r.cookie).toHaveBeenCalledTimes(1);
  });

  it('salir borra la cookie y cierra la sesión del token; "yo" recibe el usuario autenticado', async () => {
    const { iam, ctrl } = preparar();
    const r = res();
    await ctrl.logout(docente, r as unknown as Response);
    expect(r.clearCookie).toHaveBeenCalled();
    expect(iam.cerrarSesion.ejecutar).toHaveBeenCalledWith('sesion-1');
    await ctrl.yo(docente);
    expect(iam.obtenerUsuarioActual.ejecutar).toHaveBeenCalledWith(docente);
  });
});
