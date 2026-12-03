import { RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { describe, expect, it, vi } from 'vitest';

import type { CasosUsoProgreso } from '../../../../src/modules/progreso/application/casos-uso-progreso';
import { PerfilLectorController } from '../../../../src/modules/progreso/interface/http/perfil-lector.controller';
import { ROLES_PERMITIDOS, UsuarioAutenticado } from '../../../../src/modules/shared-kernel/public-api';

/**
 * Nivel 1 — perfil-lector.controller.ts: solo el propio estudiante ve su perfil lector y sus recomendaciones (RF-052 a
 * RF-055, RN-17): el id sale de su sesión, nunca de la URL.
 */
const ruta = (metodo: 'perfil' | 'recomendaciones') => {
  const fn = PerfilLectorController.prototype[metodo];
  return `${RequestMethod[Reflect.getMetadata(METHOD_METADATA, fn) as number]} ${Reflect.getMetadata(PATH_METADATA, PerfilLectorController) as string}/${Reflect.getMetadata(PATH_METADATA, fn) as string}`;
};
const nino: UsuarioAutenticado = { sub: 'nino-1', rol: 'ESTUDIANTE', mfa: false, sid: 's' };

describe('[Progreso][Core][Fast] PerfilLectorController', () => {
  it('todo el controlador es solo para estudiantes', () => {
    expect(Reflect.getMetadata(ROLES_PERMITIDOS, PerfilLectorController)).toEqual(['ESTUDIANTE']);
  });

  it('expone GET yo/perfil-lector y GET yo/recomendaciones', () => {
    expect(ruta('perfil')).toBe('GET yo/perfil-lector');
    expect(ruta('recomendaciones')).toBe('GET yo/recomendaciones');
  });

  it('pide el perfil y las recomendaciones del estudiante de la sesión', async () => {
    const progreso = { perfil: { perfil: vi.fn(async () => 'perfil') }, recomendaciones: { recomendaciones: vi.fn(async () => ['r']) } };
    const ctrl = new PerfilLectorController(progreso as unknown as CasosUsoProgreso);
    expect(await ctrl.perfil(nino)).toBe('perfil');
    expect(await ctrl.recomendaciones(nino)).toEqual(['r']);
    expect(progreso.perfil.perfil).toHaveBeenCalledWith('nino-1');
    expect(progreso.recomendaciones.recomendaciones).toHaveBeenCalledWith('nino-1');
  });
});
