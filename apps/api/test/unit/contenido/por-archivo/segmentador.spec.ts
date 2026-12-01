import { describe, expect, it } from 'vitest';

import { DatoLecturaInvalidoError } from '../../../../src/modules/contenido/domain/errors/errores-contenido';
import {
  dividir,
  MAX_CARACTERES_TEXTO,
  MAX_ORACIONES,
  Oracion,
  parrafosDe,
  partirParrafo,
  segmentar,
  textoDe,
  unirConSiguiente,
} from '../../../../src/modules/contenido/domain/services/segmentador';

/**
 * Nivel 1 — segmentador.ts (RF-022): parte el texto de una lectura en párrafos y oraciones, que luego llevan las
 * preguntas de anclaje. Caja blanca de los casos difíciles del español: abreviaturas, iniciales, diálogos y cierres.
 */
let n = 0;
const nuevoId = () => `o-${++n}`;

describe('[Contenido][Core][Fast] Segmentador: párrafos y oraciones', () => {
  it('separa párrafos por saltos de línea y limpia espacios', () => {
    expect(parrafosDe('  Hola   mundo.\r\n\r\nOtro\tpárrafo.\n   \n')).toEqual(['Hola mundo.', 'Otro párrafo.']);
  });

  it('corta en punto, signos de exclamación e interrogación y puntos suspensivos', () => {
    expect(partirParrafo('Llovió. ¡Qué frío! ¿Vendrás? Quizá… Sí.')).toEqual(['Llovió.', '¡Qué frío!', '¿Vendrás?', 'Quizá…', 'Sí.']);
  });

  it('no corta en abreviaturas ni en iniciales de nombres', () => {
    expect(partirParrafo('El Sr. Pérez llegó. La Dra. Ríos también.')).toEqual(['El Sr. Pérez llegó.', 'La Dra. Ríos también.']);
    expect(partirParrafo('Lo escribió J. R. Ribeyro. Es bonito.')).toEqual(['Lo escribió J. R. Ribeyro.', 'Es bonito.']);
  });

  it('mantiene juntas las comillas o paréntesis de cierre y no corta si sigue minúscula', () => {
    expect(partirParrafo('Dijo: «¡Vamos!» Y se fue.')).toEqual(['Dijo: «¡Vamos!»', 'Y se fue.']);
    expect(partirParrafo('Eran las 3 p.m. cuando llegó.')).toEqual(['Eran las 3 p.m. cuando llegó.']);
  });

  it('un diálogo con raya empieza una oración nueva', () => {
    expect(partirParrafo('Llegó la llama. —Hola —dijo.')).toEqual(['Llegó la llama.', '—Hola —dijo.']);
  });

  it('textoDe arma de nuevo el texto: oraciones en orden y párrafos separados', () => {
    const oraciones: Oracion[] = [
      { id: 'b', orden: 2, parrafo: 1, texto: 'Dos.' },
      { id: 'a', orden: 1, parrafo: 1, texto: 'Uno.' },
      { id: 'c', orden: 3, parrafo: 2, texto: 'Tres.' },
    ];
    expect(textoDe(oraciones)).toBe('Uno. Dos.\n\nTres.');
  });
});

describe('[Contenido][Core][Fast] Segmentador: editar sin perder las preguntas ya ancladas', () => {
  it('al volver a segmentar, conserva el id de las oraciones que no cambiaron', () => {
    const antes = segmentar('Pancho no quiso comer. La niña lo cuidó.', [], nuevoId);
    const despues = segmentar('Pancho no quiso comer. La niña lo cuidó mucho. Sanó.', antes, nuevoId);
    expect(despues[0]!.id).toBe(antes[0]!.id);
    expect(despues.map((o) => o.texto)).toEqual(['Pancho no quiso comer.', 'La niña lo cuidó mucho.', 'Sanó.']);
    expect(despues.map((o) => o.orden)).toEqual([1, 2, 3]);
  });

  it('una oración que ya existía corta la automática aunque no termine en punto', () => {
    const previa: Oracion[] = [{ id: 'fija', orden: 1, parrafo: 1, texto: 'La llama caminó' }];
    const r = segmentar('Era de noche y la luna brillaba La llama caminó por el cerro.', previa, nuevoId);
    expect(r.map((o) => o.texto)).toEqual(['Era de noche y la luna brillaba', 'La llama caminó', 'por el cerro.']);
    expect(r[1]!.id).toBe('fija');
  });

  it('valores límite: 20 000 caracteres y 400 oraciones', () => {
    expect([MAX_CARACTERES_TEXTO, MAX_ORACIONES]).toEqual([20_000, 400]);
    expect(() => segmentar('a'.repeat(20_001), [], nuevoId)).toThrow(DatoLecturaInvalidoError);
    expect(segmentar('Sí. '.repeat(400).trim(), [], nuevoId)).toHaveLength(400);
    expect(() => segmentar('Sí. '.repeat(401).trim(), [], nuevoId)).toThrow('hasta 400 oraciones');
  });

  it('unir con la siguiente del mismo párrafo; no entre párrafos ni con una que no existe', () => {
    const o = segmentar('Uno. Dos.\nTres.', [], nuevoId);
    const { oraciones, absorbida } = unirConSiguiente(o, o[0]!.id);
    expect(oraciones.map((x) => x.texto)).toEqual(['Uno. Dos.', 'Tres.']);
    expect(absorbida).toBe(o[1]!.id);
    expect(() => unirConSiguiente(o, o[1]!.id)).toThrow('mismo párrafo');
    expect(() => unirConSiguiente(o, 'nada')).toThrow('no está en esta lectura');
  });

  it('dividir solo entre dos palabras', () => {
    const [o] = segmentar('La llama comió pasto.', [], nuevoId);
    const r = dividir([o!], o!.id, 8, nuevoId);
    expect(r.map((x) => [x.texto, x.orden])).toEqual([['La llama', 1], ['comió pasto.', 2]]);
    expect(() => dividir([o!], o!.id, 5, nuevoId)).toThrow('entre dos palabras');
    expect(() => dividir([o!], o!.id, 0, nuevoId)).toThrow('entre dos palabras');
    expect(() => dividir([o!], 'nada', 3, nuevoId)).toThrow('no está en esta lectura');
  });
});
