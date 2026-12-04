import { describe, expect, it } from 'vitest';

import { DatoLecturaInvalidoError } from '../../../../src/modules/contenido/domain/errors/errores-contenido';
import {
  construirGrafo,
  MAX_NODOS,
  MAX_OPCIONES,
  NodoNuevo,
  problemasDelGrafo,
} from '../../../../src/modules/contenido/domain/services/grafo-historia';

/**
 * Nivel 1 — grafo-historia.ts (RF-046, historias de "elige tu camino"): la historia debe empezar en un solo lugar,
 * terminar siempre en un final y no dar vueltas. Caja blanca de cada regla del grafo.
 */
let n = 0;
const id = () => `n-${++n}`;
const nodo = (clave: string, opciones: string[] = [], extra: Partial<NodoNuevo> = {}): NodoNuevo => ({
  clave,
  contenido: `Texto de ${clave}`,
  opciones: opciones.map((destino) => ({ texto: `Ir a ${destino}`, destino })),
  ...extra,
});

describe('[Contenido][Core][Fast] construirGrafo: datos de cada nodo', () => {
  it('arma los nodos limpiando espacios', () => {
    const [a] = construirGrafo([{ clave: ' inicio ', contenido: '  Había una vez  ', esInicio: true, opciones: [{ texto: ' Seguir ', destino: ' fin ' }] }, nodo('fin', [], { esFinal: true })], id);
    expect(a).toMatchObject({ clave: 'inicio', contenido: 'Había una vez', esInicio: true, esFinal: false, opciones: [{ texto: 'Seguir', destino: 'fin' }] });
  });

  it.each([
    ['más de 60 nodos', Array.from({ length: MAX_NODOS + 1 }, (_, i) => nodo(`n${i}`)), /hasta 60 nodos/],
    ['nombre vacío', [nodo(' ')], /nombre corto/],
    ['nombre repetido', [nodo('a'), nodo('a')], /mismo nombre/],
    ['texto muy corto', [{ clave: 'a', contenido: 'ab' }], /3 a 2000/],
    ['más de 3 decisiones', [nodo('a', ['b', 'b', 'b', 'b']), nodo('b')], /hasta 3 decisiones/],
    ['decisión sin texto', [{ clave: 'a', contenido: 'Texto', opciones: [{ texto: ' ', destino: 'a' }] }], /texto de cada decisión/],
    ['decisión a un nodo que no existe', [nodo('a', ['zzz'])], /no existe/],
  ])('rechaza %s', (_caso, nodos, mensaje) => {
    expect(MAX_OPCIONES).toBe(3);
    expect(() => construirGrafo(nodos, id)).toThrow(DatoLecturaInvalidoError);
    expect(() => construirGrafo(nodos, id)).toThrow(mensaje);
  });
});

describe('[Contenido][Core][Fast] problemasDelGrafo: una historia que siempre termina', () => {
  const grafo = (nodos: NodoNuevo[]) => problemasDelGrafo(construirGrafo(nodos, id));

  it('una historia bien hecha no tiene problemas (y una vacía tampoco)', () => {
    expect(grafo([nodo('inicio', ['a', 'b'], { esInicio: true }), nodo('a', ['fin']), nodo('b', [], { esFinal: true }), nodo('fin', [], { esFinal: true })])).toEqual([]);
    expect(problemasDelGrafo([])).toEqual([]);
  });

  it('exige exactamente un inicio y al menos un final', () => {
    expect(grafo([nodo('a', ['b']), nodo('b', ['a'])])).toEqual(expect.arrayContaining(['La historia debe tener exactamente un nodo de inicio', 'La historia necesita al menos un final']));
    expect(grafo([nodo('a', [], { esInicio: true, esFinal: true }), nodo('b', [], { esInicio: true, esFinal: true })])).toContain('La historia debe tener exactamente un nodo de inicio');
  });

  it('un final no tiene decisiones y un nodo intermedio necesita al menos una', () => {
    const p = grafo([nodo('inicio', ['fin'], { esInicio: true }), nodo('fin', ['inicio2'], { esFinal: true }), nodo('inicio2', [])]);
    expect(p).toContain('El final "fin" no debe tener decisiones');
    expect(p).toContain('El nodo "inicio2" necesita al menos una decisión o ser un final');
  });

  it('detecta nodos que se apuntan a sí mismos y ciclos', () => {
    expect(grafo([nodo('a', ['a', 'fin'], { esInicio: true }), nodo('fin', [], { esFinal: true })])).toContain('El nodo "a" no puede llevar a sí mismo');
    expect(grafo([nodo('a', ['b'], { esInicio: true }), nodo('b', ['c', 'fin']), nodo('c', ['b']), nodo('fin', [], { esFinal: true })]))
      .toContain('La historia tiene un ciclo: ninguna decisión puede volver a un nodo anterior');
  });

  it('detecta nodos a los que no se llega desde el inicio', () => {
    expect(grafo([nodo('inicio', ['fin'], { esInicio: true }), nodo('fin', [], { esFinal: true }), nodo('suelto', ['fin'])])).toContain('No se llega desde el inicio a: "suelto"');
  });

  it('detecta caminos que no terminan en un final', () => {
    expect(grafo([nodo('inicio', ['fin', 'callejon'], { esInicio: true }), nodo('fin', [], { esFinal: true }), nodo('callejon')]))
      .toContain('Desde estos nodos no se llega a un final: "inicio", "callejon"');
  });
});
