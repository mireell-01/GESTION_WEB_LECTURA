import { describe, expect, it } from 'vitest';

import { EVENTOS_LECTURA } from '../../../../src/modules/lectura/domain/events/eventos-lectura';
import { ordenMostrado } from '../../../../src/modules/lectura/domain/services/correccion';
import { NoEncontradoError } from '../../../../src/modules/shared-kernel/public-api';
import { crearEntornoLectura, lecturaDeEjemplo } from '../dobles';

/**
 * Nivel 1 — sesiones.use-case.ts (RF-038 a RF-050): qué lecturas puede abrir el niño, qué se anuncia en cada paso (con
 * los datos que necesitan Aventura, Progreso y Gamificación) y el abandono a los 7 días.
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

describe('[Lectura][Core][Fast] Sesiones de lectura del estudiante', () => {
  it('no se abre: sin publicar, perfil desactivado, otra edad o asignación de otra lectura', async () => {
    const { e } = preparar();
    await expect(e.sesiones.iniciar(NINO, { lecturaId: 'no-publicada' })).rejects.toBeInstanceOf(NoEncontradoError);
    e.identidad.agregar('inactivo', 'Sol', 'R2', false);
    await expect(e.sesiones.iniciar('inactivo', { lecturaId: LECTURA })).rejects.toBeInstanceOf(NoEncontradoError);
    e.identidad.agregar('mayor', 'Leo', 'R3');
    e.escuela.asignaciones.push({ estudianteId: 'mayor', asignacionId: 'asig-1', lecturaId: 'otra-lectura' });
    await expect(e.sesiones.iniciar('mayor', { lecturaId: LECTURA })).rejects.toBeInstanceOf(NoEncontradoError);
    await expect(e.sesiones.iniciar('mayor', { lecturaId: LECTURA, asignacionId: 'asig-1' })).rejects.toBeInstanceOf(NoEncontradoError);
    expect(e.bus.publicados).toEqual([]);
  });

  it('asignada por su docente se abre aunque sea de otra edad, y se anuncia con la asignación y la versión', async () => {
    const { e } = preparar();
    e.identidad.agregar('mayor', 'Leo', 'R3');
    e.escuela.asignaciones.push({ estudianteId: 'mayor', asignacionId: 'asig-1', lecturaId: LECTURA });
    const v = await e.sesiones.iniciar('mayor', { lecturaId: LECTURA, asignacionId: 'asig-1' });
    expect(e.bus.publicados[0]).toMatchObject({
      nombreEvento: EVENTOS_LECTURA.INICIADA,
      agregadoId: v.id,
      datos: { estudianteId: 'mayor', lecturaId: LECTURA, sesionId: v.id, esRepeticion: false, versionLecturaId: 'version-killa-1', asignacionId: 'asig-1' },
    });
  });

  it('reenviar la misma respuesta no vuelve a guardar ni a anunciar', async () => {
    const { e, responder } = preparar();
    const s = await e.sesiones.iniciar(NINO, { lecturaId: LECTURA });
    await e.sesiones.predecir(NINO, s.id, { texto: 'Algo pasará' });
    await responder(s.id, 'it-antes', { indice: 0 }, 'clave-1');
    const [guardados, eventos] = [e.repo.guardados, e.bus.publicados.length];
    expect((await responder(s.id, 'it-antes', { indice: 0 }, 'clave-1')).resultado).toBe('CORRECTA');
    expect([e.repo.guardados, e.bus.publicados.length]).toEqual([guardados, eventos]);
  });

  it('la respuesta escrita se anuncia con sus palabras (puntos de esfuerzo) y sin puntaje hasta que la valoren', async () => {
    const { e, responder, avanzar } = preparar();
    const s = await e.sesiones.iniciar(NINO, { lecturaId: LECTURA });
    await e.sesiones.predecir(NINO, s.id, { texto: 'Algo pasará' });
    await avanzar(s.id, 'it-esc');
    await responder(s.id, 'it-esc', { texto: 'Le dolía la pata a Pancho' });
    expect(e.bus.publicados.at(-1)).toMatchObject({
      nombreEvento: EVENTOS_LECTURA.ITEM_RESPONDIDO,
      datos: { itemId: 'it-esc', habilidad: 'ARG', nivelDificultad: 2, esCorrecta: null, puntajeItem: null, palabras: 6, modalidad: 'ESCRITURA' },
    });
  });

  it('al terminar se anuncia con el resumen; las abiertas pasan a revisión solo si tiene docente', async () => {
    const { e, leerTodo } = preparar();
    const id = await leerTodo();
    expect(e.bus.publicados.at(-1)).toMatchObject({
      nombreEvento: EVENTOS_LECTURA.FINALIZADA,
      datos: { sesionId: id, esRepeticion: false, asignacionId: null, preguntas: 6, sinAyuda: 5, conPista: 0, conExplicacion: 0, abiertas: 1 },
    });
    expect((await e.repo.buscar(id))?.respuestaDe('it-esc')?.estado).toBe('ENVIADA');
  });

  it('volver tras 7 días sin actividad la cierra por abandono y lo anuncia', async () => {
    const { e } = preparar();
    const s = await e.sesiones.iniciar(NINO, { lecturaId: LECTURA });
    e.reloj.avanzarMin(7 * 24 * 60);
    expect((await e.sesiones.ver(NINO, s.id)).fase).toBe('ABANDONADA');
    expect(e.bus.publicados.at(-1)).toMatchObject({ nombreEvento: EVENTOS_LECTURA.ABANDONADA, datos: { sesionId: s.id, estudianteId: NINO } });
  });

  it('si la versión de la sesión ya no existe, la sesión no se puede mostrar', async () => {
    const { e } = preparar();
    const s = await e.sesiones.iniciar(NINO, { lecturaId: LECTURA });
    e.contenido.versiones.delete('version-killa-1');
    await expect(e.sesiones.ver(NINO, s.id)).rejects.toBeInstanceOf(NoEncontradoError);
  });
});
