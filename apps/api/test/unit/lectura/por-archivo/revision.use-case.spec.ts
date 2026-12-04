import { describe, expect, it } from 'vitest';

import { EVENTOS_LECTURA } from '../../../../src/modules/lectura/domain/events/eventos-lectura';
import { ordenMostrado } from '../../../../src/modules/lectura/domain/services/correccion';
import { NoEncontradoError } from '../../../../src/modules/shared-kernel/public-api';
import { crearEntornoLectura, lecturaDeEjemplo } from '../dobles';

/**
 * Nivel 1 — revision.use-case.ts (RF-051, RN-17, RN-19): la docente ve las respuestas abiertas de su aula y las valora;
 * la valoración se anuncia para que Progreso actualice la maestría.
 */

const NINO = 'nino-1';
const LECTURA = 'lectura-killa';
const BIEN = (sesionId: string): Record<string, object> => ({
  'it-antes': { indice: 0 },
  'it-sel': { indice: 1 },
  'it-evid': { oraciones: ['o4'] },
  'it-ord': { orden: [0, 1, 2].map((k) => ordenMostrado(3, `${sesionId}:it-ord`).indexOf(k)) },
  'it-esc': { texto: 'Porque tenía una espina en la pata' },
  'it-def': { indice: 0 },
});

function preparar() {
  const e = crearEntornoLectura();
  e.identidad.agregar(NINO, 'Mateo', 'R2');
  e.contenido.publicar(lecturaDeEjemplo());
  let clave = 0;
  const responder = (sesionId: string, itemId: string, entrada: object, idempotencyKey = `k-${++clave}`) =>
    e.sesiones.responder(NINO, sesionId, { itemId, idempotencyKey, ...entrada });
  /** Responde bien hasta (sin incluir) la pregunta indicada; sin indicarla, todo. */
  const avanzar = async (sesionId: string, hasta?: string) => {
    for (;;) {
      const v = await e.sesiones.ver(NINO, sesionId);
      if (!v.pregunta || v.pregunta.itemId === hasta) return v;
      await responder(sesionId, v.pregunta.itemId, BIEN(sesionId)[v.pregunta.itemId] as object);
    }
  };
  const leerTodo = async () => {
    const s = await e.sesiones.iniciar(NINO, { lecturaId: LECTURA });
    await e.sesiones.predecir(NINO, s.id, { texto: 'La llama se enfermará' });
    await avanzar(s.id);
    await e.sesiones.finalizar(NINO, s.id, 'Pensé que se enfermaba, pero era una espina');
    return s.id;
  };
  return { e, responder, avanzar, leerTodo };
}

function conAula() {
  const p = preparar();
  p.e.escuela.aulas.set('aula-1', { docenteId: 'docente-1', nombre: '4.° A', estudiantes: [NINO] });
  return p;
}

describe('[Lectura][Core][Fast] Revisión docente de respuestas abiertas (RF-051)', () => {
  it('solo su aula; un aula sin estudiantes no tiene nada', async () => {
    const { e } = conAula();
    await expect(e.revision.respuestas('otra-docente', 'aula-1')).rejects.toBeInstanceOf(NoEncontradoError);
    e.escuela.aulas.set('aula-vacia', { docenteId: 'docente-1', nombre: 'Vacía', estudiantes: [] });
    expect(await e.revision.respuestas('docente-1', 'aula-vacia')).toEqual([]);
  });

  it('si el perfil no aparece, el niño se muestra como «Estudiante»; si la versión ya no existe, se omite', async () => {
    const { e, leerTodo } = conAula();
    await leerTodo();
    e.identidad.perfilesPorId.clear();
    expect((await e.revision.respuestas('docente-1', 'aula-1'))[0]?.estudiante).toEqual({ id: NINO, alias: 'Estudiante', avatar: '' });
    e.contenido.versiones.clear();
    expect(await e.revision.respuestas('docente-1', 'aula-1')).toEqual([]);
  });

  it('valorar anuncia la habilidad, la dificultad, el nivel y el puntaje; después aparece entre las valoradas', async () => {
    const { e, leerTodo } = conAula();
    await leerTodo();
    const [pendiente] = await e.revision.respuestas('docente-1', 'aula-1');
    const vista = await e.revision.valorar('docente-1', pendiente!.respuestaId, { nivel: 3, comentario: 'Muy bien explicado' });
    expect(vista).toMatchObject({ estado: 'VALORADA', valoracion: { nivel: 3, comentario: 'Muy bien explicado' }, estudiante: { alias: 'Mateo' } });
    expect(e.bus.publicados.at(-1)).toMatchObject({
      nombreEvento: EVENTOS_LECTURA.RESPUESTA_VALORADA,
      agregadoId: pendiente!.respuestaId,
      datos: { estudianteId: NINO, itemId: 'it-esc', habilidad: 'ARG', nivelDificultad: 2, nivel: 3, puntajeItem: 1, docenteId: 'docente-1' },
    });
    expect(await e.revision.respuestas('docente-1', 'aula-1')).toEqual([]);
    expect((await e.revision.respuestas('docente-1', 'aula-1', 'VALORADA')).map((r) => r.respuestaId)).toEqual([pendiente!.respuestaId]);
  });

  it('una respuesta que no existe, de otra aula o cuya versión desapareció no se valora', async () => {
    const { e, leerTodo } = conAula();
    await leerTodo();
    const [pendiente] = await e.revision.respuestas('docente-1', 'aula-1');
    await expect(e.revision.valorar('docente-1', 'no-existe', { nivel: 2 })).rejects.toBeInstanceOf(NoEncontradoError);
    await expect(e.revision.valorar('otra-docente', pendiente!.respuestaId, { nivel: 2 })).rejects.toBeInstanceOf(NoEncontradoError);
    e.contenido.versiones.clear();
    await expect(e.revision.valorar('docente-1', pendiente!.respuestaId, { nivel: 2 })).rejects.toBeInstanceOf(NoEncontradoError);
  });
});
