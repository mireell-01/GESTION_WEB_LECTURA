import { describe, expect, it } from 'vitest';

import { RESPUESTA_SEGURA, revisarSalida } from '../../../../src/modules/asistente/domain/services/filtro-salida';

/**
 * Nivel 1 — filtro-salida.ts (RF-073, RN-16): la última barrera antes de que el niño lea al asistente. Bloquea si revela
 * la clave, si confirma una opción, si pide o trae datos personales o si tiene groserías; entonces dice la guía segura.
 */
const CLAVES = ['Le dolía algo', 'Pancho tenía una espina en la pata y por eso no quería comer.'];

describe('[Asistente][Core][Fast] Filtro de salida del asistente (RF-073)', () => {
  it('una guía que no revela nada pasa tal cual', () => {
    const guia = 'Vuelve a leer con calma la parte del texto que está antes de la pregunta.';
    expect(revisarSalida(guia, CLAVES)).toEqual({ texto: guia, bloqueado: false, motivo: null });
  });

  it.each([
    ['dice la clave tal cual', 'Fácil: le dolía algo.', 'CLAVE'],
    ['dice casi todas las palabras de una clave larga', 'Pancho no comía por la espina que tenía en su pata.', 'CLAVE'],
    ['señala una opción', 'Marca la b y listo.', 'CLAVE'],
    ['confirma la respuesta', 'La respuesta correcta es la segunda.', 'CLAVE'],
    ['pide datos personales', '¿Cómo te llamas?', 'DATOS_PERSONALES'],
    ['trae un correo', 'Escríbeme a ayuda@correo.pe', 'DATOS_PERSONALES'],
    ['trae un teléfono', 'Llama al 987654321', 'DATOS_PERSONALES'],
    ['tiene groserías', 'No seas tarado.', 'INAPROPIADO'],
  ])('bloquea si %s', (_caso, texto, motivo) => {
    expect(revisarSalida(texto, CLAVES)).toEqual({ texto: RESPUESTA_SEGURA, bloqueado: true, motivo });
  });

  it('una clave muy corta («Sí») solo cuenta si se confirma', () => {
    expect(revisarSalida('Sí, piensa otra vez.', ['Sí']).bloqueado).toBe(false);
    expect(revisarSalida('Sí, es correcta.', ['Sí']).motivo).toBe('CLAVE');
  });

  it('citar la pregunta que el niño ya tiene en pantalla no revela nada', () => {
    const enunciado = '¿Le dolía algo a Pancho?';
    const texto = `Lee otra vez la pregunta: «${enunciado}»`;
    expect(revisarSalida(texto, ['Le dolía algo'], enunciado)).toEqual({ texto, bloqueado: false, motivo: null });
    expect(revisarSalida(texto, ['Le dolía algo']).motivo).toBe('CLAVE');
    expect(revisarSalida(texto, ['Le dolía algo'], '   ').motivo).toBe('CLAVE');
  });

  it('la guía segura anima sin revelar nada', () => {
    expect(RESPUESTA_SEGURA).toMatch(/^Prefiero que lo descubras tú/);
    expect(revisarSalida(RESPUESTA_SEGURA, CLAVES).bloqueado).toBe(false);
  });
});
