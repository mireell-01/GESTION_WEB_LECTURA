import { describe, expect, it, vi } from 'vitest';

import { HistorialUseCase } from '../../../../src/modules/lectura/application/use-cases/historial.use-case';
import { ordenMostrado } from '../../../../src/modules/lectura/domain/services/correccion';
import { crearEntornoLectura, lecturaDeEjemplo } from '../dobles';

/**
 * Nivel 1 — historial.use-case.ts (RF-064): las últimas sesiones para el detalle docente, con cada respuesta dicha en
 * palabras, en el orden de la lectura, con las evidencias y las pistas (o la explicación) que recibió.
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

describe('[Lectura][Core][Fast] Historial de lectura para la docente (RF-064)', () => {
  it('cada respuesta en palabras y en el orden de la lectura', async () => {
    const { e, leerTodo } = preparar();
    await leerTodo();
    const [sesion] = await e.historial.historialDe(NINO, 5);
    expect(sesion).toMatchObject({ lecturaId: LECTURA, titulo: 'Killa y la llama', estado: 'FINALIZADA', esRepeticion: false });
    expect(sesion!.respuestas.map((r) => [r.itemId, r.respuesta])).toEqual([
      ['it-antes', expect.any(String)],
      ['it-sel', 'Le dolía algo'],
      ['it-evid', 'Killa vio que tenía una espina en la pata.'],
      ['it-ord', 'No quiso comer → Vio la espina → Le quitó la espina'],
      ['it-esc', 'Porque tenía una espina en la pata'],
      ['it-def', 'Porque lo dice el texto'],
    ]);
    expect(sesion!.respuestas[2]?.evidencias).toEqual(['Killa vio que tenía una espina en la pata.']);
  });

  it('las pistas con su texto y, si llegó, la explicación modelada', async () => {
    const { e, responder, avanzar } = preparar();
    const s = await e.sesiones.iniciar(NINO, { lecturaId: LECTURA });
    await e.sesiones.predecir(NINO, s.id, { texto: 'Algo' });
    await avanzar(s.id, 'it-sel');
    for (let k = 0; k < 4; k++) await responder(s.id, 'it-sel', { indice: 0 });
    const sel = (await e.historial.historialDe(NINO, 1))[0]!.respuestas.find((r) => r.itemId === 'it-sel')!;
    expect(sel).toMatchObject({ esCorrecta: false, pistasUsadas: 3, respuesta: 'Estaba feliz' });
    expect(sel.pistas).toEqual([
      { nivel: 'P1', texto: 'P1 de sel' },
      { nivel: 'P2', texto: 'P2 de sel' },
      { nivel: 'P3', texto: 'P3 de sel' },
      { nivel: 'EXPLICACION', texto: 'Explicación de it-sel: vuelve al texto.' },
    ]);
  });

  it('respeta el límite, omite sesiones sin versión y pide cada versión una sola vez', async () => {
    const { e, leerTodo } = preparar();
    await leerTodo();
    e.reloj.avanzarMin(1);
    await leerTodo();
    const version = vi.spyOn(e.contenido, 'version');
    const historial = new HistorialUseCase(e.repo, e.contenido);
    expect(await historial.historialDe(NINO, 1)).toHaveLength(1);
    version.mockClear();
    expect((await historial.historialDe(NINO, 5)).map((s) => s.esRepeticion)).toEqual([true, false]);
    expect(version).toHaveBeenCalledTimes(1);
    e.contenido.versiones.clear();
    expect(await historial.historialDe(NINO, 5)).toEqual([]);
  });
});
