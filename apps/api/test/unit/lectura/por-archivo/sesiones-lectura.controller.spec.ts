import { HttpStatus, RequestMethod } from '@nestjs/common';
import { HTTP_CODE_METADATA, METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { describe, expect, it, vi } from 'vitest';

import type { CasosUsoLectura } from '../../../../src/modules/lectura/application/casos-uso-lectura';
import { RespuestasAbiertasController, SesionesLecturaController, ValoracionesController } from '../../../../src/modules/lectura/interface/http/sesiones-lectura.controller';
import { ROLES_PERMITIDOS, UsuarioAutenticado } from '../../../../src/modules/shared-kernel/public-api';

/**
 * Nivel 1 — sesiones-lectura.controller.ts: la sesión es solo del propio estudiante (su id sale de la sesión); revisar
 * y valorar, solo de la docente.
 */
type Clase = typeof SesionesLecturaController | typeof RespuestasAbiertasController | typeof ValoracionesController;
const fn = (clase: Clase, metodo: string) => (clase.prototype as unknown as Record<string, object>)[metodo]!;
const ruta = (clase: Clase, metodo: string) => {
  const partes = [Reflect.getMetadata(PATH_METADATA, clase), Reflect.getMetadata(PATH_METADATA, fn(clase, metodo))].filter((p) => p && p !== '/');
  return `${RequestMethod[Reflect.getMetadata(METHOD_METADATA, fn(clase, metodo)) as number]} ${partes.join('/')}`;
};
const nino: UsuarioAutenticado = { sub: 'nino-1', rol: 'ESTUDIANTE', mfa: false, sid: 's' };
const docente: UsuarioAutenticado = { sub: 'docente-1', rol: 'DOCENTE', mfa: false, sid: 's' };

function preparar() {
  const sesiones = Object.fromEntries(['iniciar', 'ver', 'predecir', 'responder', 'pedirPista', 'decidir', 'finalizar'].map((m) => [m, vi.fn(async () => m)]));
  const revision = { respuestas: vi.fn(async () => ['abiertas']), valorar: vi.fn(async () => 'valorada') };
  const casos = { sesiones, revision } as unknown as CasosUsoLectura;
  return { sesiones, revision, ninos: new SesionesLecturaController(casos), aulas: new RespuestasAbiertasController(casos), valoraciones: new ValoracionesController(casos) };
}

describe('[Lectura][Core][Fast] Controladores de Lectura', () => {
  it('la sesión es de estudiantes; revisar y valorar, de docentes', () => {
    expect(Reflect.getMetadata(ROLES_PERMITIDOS, SesionesLecturaController)).toEqual(['ESTUDIANTE']);
    expect(Reflect.getMetadata(ROLES_PERMITIDOS, RespuestasAbiertasController)).toEqual(['DOCENTE']);
    expect(Reflect.getMetadata(ROLES_PERMITIDOS, ValoracionesController)).toEqual(['DOCENTE']);
  });

  it('las rutas; las acciones sobre una sesión que ya existe contestan 200', () => {
    const metodos = ['iniciar', 'ver', 'predecir', 'responder', 'pedirPista', 'decidir', 'finalizar'];
    expect(metodos.map((m) => ruta(SesionesLecturaController, m))).toEqual([
      'POST sesiones-lectura',
      'GET sesiones-lectura/:id',
      'PUT sesiones-lectura/:id/prediccion',
      'POST sesiones-lectura/:id/respuestas',
      'POST sesiones-lectura/:id/items/:itemId/pistas',
      'POST sesiones-lectura/:id/decisiones',
      'POST sesiones-lectura/:id/finalizar',
    ]);
    for (const m of ['responder', 'pedirPista', 'decidir', 'finalizar']) expect(Reflect.getMetadata(HTTP_CODE_METADATA, fn(SesionesLecturaController, m))).toBe(HttpStatus.OK);
    expect(Reflect.getMetadata(HTTP_CODE_METADATA, fn(SesionesLecturaController, 'iniciar'))).toBeUndefined();
    expect(ruta(RespuestasAbiertasController, 'listar')).toBe('GET aulas/:id/respuestas-abiertas');
    expect(ruta(ValoracionesController, 'valorar')).toBe('POST respuestas/:id/valoracion');
    expect(Reflect.getMetadata(HTTP_CODE_METADATA, fn(ValoracionesController, 'valorar'))).toBe(HttpStatus.OK);
  });

  it('cada acción del niño usa su id de la sesión', async () => {
    const { sesiones, ninos } = preparar();
    await ninos.iniciar(nino, { lecturaId: 'l-1' });
    await ninos.ver(nino, 's-1');
    await ninos.predecir(nino, 's-1', { texto: 'Algo' });
    await ninos.responder(nino, 's-1', { itemId: 'i-1', idempotencyKey: 'k-1', indice: 0 });
    await ninos.pedirPista(nino, 's-1', 'i-1');
    await ninos.decidir(nino, 's-1', { nodoId: 'n-1', opcion: 1 });
    await ninos.finalizar(nino, 's-1', { reflexion: 'Me gustó' });
    expect(sesiones.iniciar).toHaveBeenCalledWith('nino-1', { lecturaId: 'l-1' });
    expect(sesiones.ver).toHaveBeenCalledWith('nino-1', 's-1');
    expect(sesiones.predecir).toHaveBeenCalledWith('nino-1', 's-1', { texto: 'Algo' });
    expect(sesiones.responder).toHaveBeenCalledWith('nino-1', 's-1', { itemId: 'i-1', idempotencyKey: 'k-1', indice: 0 });
    expect(sesiones.pedirPista).toHaveBeenCalledWith('nino-1', 's-1', 'i-1');
    expect(sesiones.decidir).toHaveBeenCalledWith('nino-1', 's-1', { nodoId: 'n-1', opcion: 1 });
    expect(sesiones.finalizar).toHaveBeenCalledWith('nino-1', 's-1', 'Me gustó');
  });

  it('la docente lista por aula y estado, y valora con su id', async () => {
    const { revision, aulas, valoraciones } = preparar();
    expect(await aulas.listar(docente, 'aula-1', { estado: 'VALORADA' })).toEqual(['abiertas']);
    expect(revision.respuestas).toHaveBeenCalledWith('docente-1', 'aula-1', 'VALORADA');
    await aulas.listar(docente, 'aula-1', {});
    expect(revision.respuestas).toHaveBeenLastCalledWith('docente-1', 'aula-1', undefined);
    await valoraciones.valorar(docente, 'r-1', { nivel: 2, comentario: 'Bien' });
    expect(revision.valorar).toHaveBeenCalledWith('docente-1', 'r-1', { nivel: 2, comentario: 'Bien' });
  });
});
