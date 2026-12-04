import { RequestMethod } from '@nestjs/common';
import { HTTP_CODE_METADATA, METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import type { Response } from 'express';
import { describe, expect, it, vi } from 'vitest';

import type { CasosUsoIam } from '../../../../src/modules/iam/application/casos-uso-iam';
import type { IngresoEstudianteRequestDto } from '../../../../src/modules/iam/interface/dto/iam.request.dto';
import { AccesoEstudianteController } from '../../../../src/modules/iam/interface/http/acceso-estudiante.controller';
import { ES_PUBLICO, LIMITE_TASA, PERMITE_SIN_MFA, ReglaLimiteTasa, ROLES_PERMITIDOS } from '../../../../src/modules/shared-kernel/public-api';

/**
 * Nivel 1 — acceso-estudiante.controller.ts: el ingreso del niño desde una tablet activada (RF-007, RF-008, RN-04,
 * CR-01). Es público pero con límite de intentos por IP y por tablet (RNF-019), y la sesión del estudiante queda en
 * una cookie que se borra al cerrar el navegador.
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

function preparar() {
  const iam = {
    contextoIngreso: { deDispositivo: vi.fn(async () => ({ perfiles: [] })) },
    autenticarEstudiante: {
      ejecutar: vi.fn(async () => ({ accessToken: 'a', refreshToken: 'r-est', expiraEnMin: 10, rol: 'ESTUDIANTE', rutaInicial: '/aventura', requiereConfigurarMfa: false })),
    },
  };
  return { iam, ctrl: new AccesoEstudianteController(iam as unknown as CasosUsoIam) };
}

describe('[IAM][Core][Fast] AccesoEstudianteController (RN-04, CR-01)', () => {
  it('las dos rutas son públicas, con su verbo y código', () => {
    expect(ruta(AccesoEstudianteController, 'contextoDispositivo')).toMatchObject({ verbo: 'GET', path: 'contexto-dispositivo', publico: true });
    expect(ruta(AccesoEstudianteController, 'login')).toMatchObject({ verbo: 'POST', path: 'login', codigo: 200, publico: true });
  });

  it('RNF-019: 30 por minuto por IP y, al ingresar, también por tablet', () => {
    expect(ruta(AccesoEstudianteController, 'contextoDispositivo').limites).toEqual([{ nombre: 'contexto-dispositivo', maximoPorMinuto: 30, por: 'ip' }]);
    expect(ruta(AccesoEstudianteController, 'login').limites).toEqual([
      { nombre: 'ingreso-estudiante-ip', maximoPorMinuto: 30, por: 'ip' },
      { nombre: 'ingreso-estudiante-tablet', maximoPorMinuto: 30, por: { campoCuerpo: 'tokenDispositivo' } },
    ]);
  });

  it('los avatares salen del token de la tablet (cabecera x-dispositivo), aunque no venga', async () => {
    const { iam, ctrl } = preparar();
    await ctrl.contextoDispositivo('token-tablet');
    await ctrl.contextoDispositivo(undefined);
    expect(iam.contextoIngreso.deDispositivo.mock.calls).toEqual([['token-tablet'], [undefined]]);
  });

  it('el ingreso pasa solo perfil, PIN y tablet; la cookie es de sesión y el refresh token no va en el cuerpo', async () => {
    const { iam, ctrl } = preparar();
    const r = { cookie: vi.fn() };
    const dto = { perfilId: 'p-1', pin: '2580', tokenDispositivo: 'token-tablet-de-20-caracteres', rol: 'ADMIN_PLATAFORMA' } as IngresoEstudianteRequestDto;
    const cuerpo = await ctrl.login(dto, r as unknown as Response);
    expect(iam.autenticarEstudiante.ejecutar).toHaveBeenCalledWith({ perfilId: 'p-1', pin: '2580', tokenDispositivo: 'token-tablet-de-20-caracteres' });
    expect(r.cookie.mock.calls[0]?.[2]).toMatchObject({ maxAge: undefined, httpOnly: true, sameSite: 'strict' });
    expect(cuerpo).not.toHaveProperty('refreshToken');
  });
});
