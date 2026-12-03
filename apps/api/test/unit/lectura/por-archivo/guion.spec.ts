import { describe, expect, it } from 'vitest';

import { CONSIGNA_PREDICCION, Guion, PREGUNTA_REFLEXION } from '../../../../src/modules/lectura/domain/services/guion';
import type { ContenidoLectura } from '../../../../src/modules/lectura/domain/value-objects/contenido-lectura';
import { lecturaDeEjemplo, ORACIONES } from '../dobles';

/** Nivel 1 — services/guion.ts (RF-038, RF-039, RF-044, RF-048): el orden de las actividades y cuánto texto se ve. */
describe('[Lectura][Core][Fast] Guion de la lectura', () => {
  it('las consignas fijas de predicción y reflexión', () => {
    expect(CONSIGNA_PREDICCION).toBe('Mira el título y la imagen. ¿De qué crees que tratará esta lectura?');
    expect(PREGUNTA_REFLEXION).toBe('¿Se parece lo que pensaste al principio a lo que pasó? ¿Qué te sorprendió?');
  });

  it('una actividad "durante" con un anclaje que no existe va al final de lo durante', () => {
    const c: ContenidoLectura = lecturaDeEjemplo();
    c.actividades = c.actividades.map((a) => (a.id === 'a-sel' ? { ...a, oracionAnclajeId: 'no-existe' } : a));
    const g = new Guion(c);
    expect(g.pasos.filter((p) => p.fase === 'LECTURA').map((p) => p.item.id)).toEqual(['it-evid', 'it-sel']);
    expect(g.paso('it-sel')?.hastaOracion).toBe(Number.MAX_SAFE_INTEGER);
  });

  it('la defensa defiende la última pregunta que no es defensa; sin pregunta anterior, no defiende nada', () => {
    const g = new Guion(lecturaDeEjemplo());
    expect(g.paso('it-def')?.defiende?.id).toBe('it-esc');
    const solo = lecturaDeEjemplo();
    solo.actividades = solo.actividades.filter((a) => a.tipo === 'DEFIENDE');
    expect(new Guion(solo).pasos.map((p) => [p.item.id, p.defiende])).toEqual([['it-def', null]]);
  });

  it('el texto: todo con null, o hasta un orden; las oraciones se buscan por id', () => {
    const g = new Guion(lecturaDeEjemplo());
    expect(g.oracionesHasta(null)).toEqual(ORACIONES);
    expect(g.oracionesHasta(2).map((o) => o.id)).toEqual(['o1', 'o2']);
    expect(g.oracionesHasta(0)).toEqual([]);
    expect(g.oracion('o5')?.texto).toBe('Con cuidado le quitó la espina.');
    expect(g.oracion('o9')).toBeUndefined();
  });

  it('la historia: sin nodos no es ramificada; con nodos se encuentran el inicio, por id y por clave', () => {
    expect(new Guion(lecturaDeEjemplo()).esRamificada).toBe(false);
    expect(new Guion(lecturaDeEjemplo()).nodoInicial()).toBeUndefined();
    const h = new Guion(lecturaDeEjemplo({ conHistoria: true }));
    expect(h.esRamificada).toBe(true);
    expect(h.nodoInicial()?.clave).toBe('inicio');
    expect(h.nodo('n-cerro')?.clave).toBe('cerro');
    expect(h.nodoPorClave('casa')?.id).toBe('n-casa');
    expect(h.nodoPorClave('mar')).toBeUndefined();
  });

  it('el desenlace con un nodo que no existe es el último párrafo', () => {
    const h = new Guion(lecturaDeEjemplo({ conHistoria: true }));
    expect(h.desenlace('n-perdido')).toBe('Con cuidado le quitó la espina. Pancho comió feliz y Killa sonrió.');
  });
});
