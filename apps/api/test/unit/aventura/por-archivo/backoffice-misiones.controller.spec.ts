import { RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { describe, expect, it, vi } from 'vitest';

import type { CasosUsoAventura } from '../../../../src/modules/aventura/application/casos-uso-aventura';
import { BackofficeMisionesController } from '../../../../src/modules/aventura/interface/http/backoffice-misiones.controller';
import { ROLES_PERMITIDOS, UsuarioAutenticado } from '../../../../src/modules/shared-kernel/public-api';

/**
 * Nivel 1 — backoffice-misiones.controller.ts (RF-032): el editor arma y ordena misiones; el revisor solo mira los
 * mundos y sus misiones. Quién hizo el cambio sale de la sesión, nunca del cuerpo.
 */
type Metodo = 'mundos' | 'misiones' | 'lecturasDisponibles' | 'crear' | 'actualizar' | 'reordenar';
const fn = (m: Metodo) => BackofficeMisionesController.prototype[m];
const ruta = (m: Metodo) =>
  `${RequestMethod[Reflect.getMetadata(METHOD_METADATA, fn(m)) as number]} ${Reflect.getMetadata(PATH_METADATA, BackofficeMisionesController) as string}/${Reflect.getMetadata(PATH_METADATA, fn(m)) as string}`;
const roles = (m: Metodo) => Reflect.getMetadata(ROLES_PERMITIDOS, fn(m)) as string[];
const editor: UsuarioAutenticado = { sub: 'editor-1', rol: 'EDITOR', mfa: true, sid: 's' };

function preparar() {
  const misiones = {
    mundos: vi.fn(async () => ['mundos']),
    misiones: vi.fn(async () => ['misiones']),
    lecturasDisponibles: vi.fn(async () => ['lecturas']),
    crear: vi.fn(async () => 'creada'),
    actualizar: vi.fn(async () => 'actualizada'),
    reordenar: vi.fn(async () => ['ordenadas']),
  };
  return { misiones, ctrl: new BackofficeMisionesController({ misiones } as unknown as CasosUsoAventura) };
}

describe('[Aventura][Core][Fast] BackofficeMisionesController (RF-032)', () => {
  it('las seis rutas bajo backoffice', () => {
    expect((['mundos', 'misiones', 'lecturasDisponibles', 'crear', 'actualizar', 'reordenar'] as Metodo[]).map(ruta)).toEqual([
      'GET backoffice/mundos',
      'GET backoffice/mundos/:id/misiones',
      'GET backoffice/misiones/lecturas-disponibles',
      'POST backoffice/mundos/:id/misiones',
      'PUT backoffice/misiones/:id',
      'PUT backoffice/mundos/:id/orden',
    ]);
  });

  it('el revisor solo consulta; cambiar es solo del editor', () => {
    expect(roles('mundos')).toEqual(['EDITOR', 'REVISOR']);
    expect(roles('misiones')).toEqual(['EDITOR', 'REVISOR']);
    for (const m of ['lecturasDisponibles', 'crear', 'actualizar', 'reordenar'] as Metodo[]) expect(roles(m)).toEqual(['EDITOR']);
  });

  it('las consultas pasan el mundo y la edad', async () => {
    const { misiones, ctrl } = preparar();
    expect(await ctrl.mundos()).toEqual(['mundos']);
    expect(await ctrl.misiones('mundo-1', { edad: 'R2' })).toEqual(['misiones']);
    expect(await ctrl.lecturasDisponibles({ edad: 'R3' })).toEqual(['lecturas']);
    expect(misiones.misiones).toHaveBeenCalledWith('mundo-1', 'R2');
    expect(misiones.lecturasDisponibles).toHaveBeenCalledWith('R3');
  });

  it('crear y corregir llevan al editor de la sesión; sin descripción va vacía', async () => {
    const { misiones, ctrl } = preparar();
    await ctrl.crear(editor, 'mundo-1', { rangoEdad: 'R1', titulo: 'Primera', lecturaIds: ['l-1'] });
    expect(misiones.crear).toHaveBeenCalledWith({ editorId: 'editor-1', mundoId: 'mundo-1', rangoEdad: 'R1', titulo: 'Primera', descripcion: '', lecturaIds: ['l-1'] });
    await ctrl.actualizar(editor, 'm-1', { titulo: 'Corregida', descripcion: 'Con calma', lecturaIds: ['l-2'] });
    expect(misiones.actualizar).toHaveBeenCalledWith({ editorId: 'editor-1', misionId: 'm-1', titulo: 'Corregida', descripcion: 'Con calma', lecturaIds: ['l-2'] });
  });

  it('reordenar lleva el mundo de la URL, la edad y el nuevo orden', async () => {
    const { misiones, ctrl } = preparar();
    expect(await ctrl.reordenar(editor, 'mundo-2', { rangoEdad: 'R2', misionIds: ['b', 'a'] })).toEqual(['ordenadas']);
    expect(misiones.reordenar).toHaveBeenCalledWith({ editorId: 'editor-1', mundoId: 'mundo-2', rangoEdad: 'R2', misionIds: ['b', 'a'] });
  });
});
