import { HttpStatus, RequestMethod } from '@nestjs/common';
import { HTTP_CODE_METADATA, METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { describe, expect, it, vi } from 'vitest';

import type { CasosUsoDiagnostico } from '../../../../src/modules/diagnostico/application/casos-uso-diagnostico';
import { DiagnosticosController, ReevaluacionesController } from '../../../../src/modules/diagnostico/interface/http/diagnosticos.controller';
import { ROLES_PERMITIDOS, UsuarioAutenticado } from '../../../../src/modules/shared-kernel/public-api';

/**
 * Nivel 1 — diagnosticos.controller.ts: el reto es solo del propio estudiante (su id sale de la sesión); la
 * reevaluación, solo del docente.
 */
type Clase = typeof DiagnosticosController | typeof ReevaluacionesController;
const ruta = (clase: Clase, metodo: string) => {
  const fn = (clase.prototype as unknown as Record<string, object>)[metodo]!;
  const partes = [Reflect.getMetadata(PATH_METADATA, clase), Reflect.getMetadata(PATH_METADATA, fn)].filter((p) => p && p !== '/');
  return `${RequestMethod[Reflect.getMetadata(METHOD_METADATA, fn) as number]} ${partes.join('/')}`;
};
const codigo = (metodo: keyof DiagnosticosController) => Reflect.getMetadata(HTTP_CODE_METADATA, DiagnosticosController.prototype[metodo]);
const nino: UsuarioAutenticado = { sub: 'nino-1', rol: 'ESTUDIANTE', mfa: false, sid: 's' };
const docente: UsuarioAutenticado = { sub: 'docente-1', rol: 'DOCENTE', mfa: false, sid: 's' };

function preparar() {
  const reto = Object.fromEntries(['actual', 'comenzar', 'siguiente', 'responder', 'pausar', 'finalizar', 'resultado'].map((m) => [m, vi.fn(async () => m)]));
  const reevaluaciones = { asignar: vi.fn(async () => 'asignado'), resumen: vi.fn(async () => ['resumen']) };
  const casos = { reto, reevaluaciones } as unknown as CasosUsoDiagnostico;
  return { reto, reevaluaciones, ninos: new DiagnosticosController(casos), aulas: new ReevaluacionesController(casos) };
}

describe('[Diagnostico][Core][Fast] Controladores del Diagnóstico', () => {
  it('el reto es solo para estudiantes y la reevaluación solo para docentes', () => {
    expect(Reflect.getMetadata(ROLES_PERMITIDOS, DiagnosticosController)).toEqual(['ESTUDIANTE']);
    expect(Reflect.getMetadata(ROLES_PERMITIDOS, ReevaluacionesController)).toEqual(['DOCENTE']);
  });

  it('las rutas; responder, pausar y finalizar contestan 200 (no crean nada)', () => {
    expect(['actual', 'comenzar', 'siguiente', 'responder', 'pausar', 'finalizar', 'resultado'].map((m) => ruta(DiagnosticosController, m))).toEqual([
      'GET diagnosticos/actual',
      'POST diagnosticos',
      'GET diagnosticos/:id/siguiente-item',
      'POST diagnosticos/:id/respuestas',
      'POST diagnosticos/:id/pausar',
      'POST diagnosticos/:id/finalizar',
      'GET diagnosticos/:id/resultado',
    ]);
    expect([codigo('responder'), codigo('pausar'), codigo('finalizar')]).toEqual([HttpStatus.OK, HttpStatus.OK, HttpStatus.OK]);
    expect(codigo('comenzar')).toBeUndefined();
    expect(['asignar', 'resumen'].map((m) => ruta(ReevaluacionesController, m))).toEqual(['POST aulas/:id/reevaluaciones', 'GET aulas/:id/reevaluaciones']);
  });

  it('cada acción del reto usa el id del niño de la sesión', async () => {
    const { reto, ninos } = preparar();
    await ninos.actual(nino);
    await ninos.comenzar(nino);
    expect(await ninos.siguiente(nino, 'd-1')).toEqual({ item: 'siguiente' });
    await ninos.responder(nino, 'd-1', { itemId: 'i-1', indice: 2 });
    await ninos.pausar(nino, 'd-1');
    await ninos.finalizar(nino, 'd-1');
    await ninos.resultado(nino, 'd-1');
    expect(reto.actual).toHaveBeenCalledWith('nino-1');
    expect(reto.comenzar).toHaveBeenCalledWith('nino-1');
    expect(reto.responder).toHaveBeenCalledWith('nino-1', 'd-1', 'i-1', 2);
    for (const m of ['siguiente', 'pausar', 'finalizar', 'resultado']) expect(reto[m]).toHaveBeenCalledWith('nino-1', 'd-1');
  });

  it('la reevaluación lleva al docente de la sesión, el aula de la URL y la lista (o ninguna)', async () => {
    const { reevaluaciones, aulas } = preparar();
    await aulas.asignar(docente, 'aula-1', {});
    await aulas.asignar(docente, 'aula-1', { estudianteIds: ['n-1'] });
    expect(reevaluaciones.asignar.mock.calls).toEqual([
      [{ docenteId: 'docente-1', aulaId: 'aula-1', estudianteIds: undefined }],
      [{ docenteId: 'docente-1', aulaId: 'aula-1', estudianteIds: ['n-1'] }],
    ]);
    expect(await aulas.resumen(docente, 'aula-1')).toEqual(['resumen']);
    expect(reevaluaciones.resumen).toHaveBeenCalledWith('docente-1', 'aula-1');
  });
});
