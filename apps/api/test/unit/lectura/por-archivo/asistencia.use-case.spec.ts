import { describe, expect, it } from 'vitest';

import { ordenMostrado } from '../../../../src/modules/lectura/domain/services/correccion';
import { crearEntornoLectura, lecturaDeEjemplo } from '../dobles';

/**
 * Nivel 1 — asistencia.use-case.ts (RF-072 a RF-075, ADR-008): la pregunta en pantalla para el asistente, con el texto
 * ya leído; las claves van aparte, solo para que el filtro de salida no las diga. Y la respuesta abierta para la docente.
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

describe('[Lectura][Core][Fast] Lo que Lectura le pasa al asistente', () => {
  it('al predecir no hay pregunta ni texto ni claves', async () => {
    const { e } = preparar();
    const s = await e.sesiones.iniciar(NINO, { lecturaId: LECTURA });
    expect(await e.asistencia.preguntaDe(NINO, s.id)).toMatchObject({ fase: 'PREDICCION', textoVisible: [], pregunta: null, claves: [] });
  });

  it('durante la lectura: el texto hasta el anclaje, las pistas que le quedan y las claves sin repetir', async () => {
    const { e, responder, avanzar } = preparar();
    const s = await e.sesiones.iniciar(NINO, { lecturaId: LECTURA });
    await e.sesiones.predecir(NINO, s.id, { texto: 'Algo' });
    await avanzar(s.id, 'it-sel');
    await responder(s.id, 'it-sel', { indice: 0 });
    const p = await e.asistencia.preguntaDe(NINO, s.id);
    expect(p?.textoVisible).toHaveLength(3);
    expect(p?.pregunta).toMatchObject({ itemId: 'it-sel', esCerrada: true, multiple: false, duranteLaLectura: true, pistasRestantes: 2 });
    expect(p?.claves).toEqual(['Le dolía algo', 'Explicación de it-sel: vuelve al texto.']);
  });

  it('en el ordenamiento, los elementos en orden también son clave (decirlos sería la respuesta)', async () => {
    const { e, avanzar } = preparar();
    const s = await e.sesiones.iniciar(NINO, { lecturaId: LECTURA });
    await e.sesiones.predecir(NINO, s.id, { texto: 'Algo' });
    await avanzar(s.id, 'it-ord');
    const p = await e.asistencia.preguntaDe(NINO, s.id);
    expect(p?.pregunta).toMatchObject({ itemId: 'it-ord', duranteLaLectura: false });
    expect(p?.claves).toEqual(expect.arrayContaining(['No quiso comer', 'Vio la espina', 'Le quitó la espina']));
  });

  it('la sesión de otro niño o sin versión: nada', async () => {
    const { e } = preparar();
    const s = await e.sesiones.iniciar(NINO, { lecturaId: LECTURA });
    expect(await e.asistencia.preguntaDe('otro', s.id)).toBeNull();
    e.contenido.versiones.clear();
    expect(await e.asistencia.preguntaDe(NINO, s.id)).toBeNull();
  });

  it('para la docente: solo la respuesta abierta de su aula, con el texto completo; una cerrada, no', async () => {
    const { e, leerTodo } = preparar();
    e.escuela.aulas.set('aula-1', { docenteId: 'docente-1', nombre: '4.° A', estudiantes: [NINO] });
    const id = await leerTodo();
    const sesion = (await e.repo.buscar(id))!;
    const abierta = sesion.respuestaDe('it-esc')!;
    expect(await e.asistencia.respuestaParaDocente('docente-1', abierta.id)).toMatchObject({
      respuestaId: abierta.id, estudianteId: NINO, rangoEdad: 'R2', habilidad: 'ARG', minPalabras: 3, respuesta: 'Porque tenía una espina en la pata',
    });
    expect((await e.asistencia.respuestaParaDocente('docente-1', abierta.id))?.texto).toHaveLength(6);
    expect(await e.asistencia.respuestaParaDocente('docente-1', sesion.respuestaDe('it-sel')!.id)).toBeNull();
    expect(await e.asistencia.respuestaParaDocente('otra-docente', abierta.id)).toBeNull();
  });
});
