import { describe, expect, expectTypeOf, it } from 'vitest';

import type {
  ActividadLectura,
  ContenidoLectura,
  ItemLectura,
  Modalidad,
  Momento,
  TipoActividad,
} from '../../../../src/modules/lectura/domain/value-objects/contenido-lectura';
import { lecturaDeEjemplo } from '../dobles';

/**
 * Nivel 1 — value-objects/contenido-lectura.ts (RN-14): lo que la sesión toma de una versión publicada e inmutable,
 * con las claves de respuesta que nunca salen del servidor.
 */
describe('[Lectura][Menor][Fast] Contenido de una lectura publicada', () => {
  it('momentos, tipos de actividad y modalidades', () => {
    expectTypeOf<Momento>().toEqualTypeOf<'ANTES' | 'DURANTE' | 'DESPUES'>();
    expectTypeOf<TipoActividad>().toEqualTypeOf<'PREDICCION' | 'SELECCION' | 'ESCRITURA' | 'ORDENAMIENTO' | 'EVIDENCIA' | 'DEFIENDE'>();
    expectTypeOf<Modalidad>().toEqualTypeOf<'SELECCION' | 'ESCRITURA' | 'ORDENAMIENTO' | 'EVIDENCIA' | 'VOZ'>();
    expectTypeOf<ItemLectura['pistas'][number]['nivel']>().toEqualTypeOf<'P1' | 'P2' | 'P3'>();
    expectTypeOf<ActividadLectura['oracionAnclajeId']>().toEqualTypeOf<string | null>();
  });

  it('la lectura de ejemplo es coherente: anclajes y evidencias apuntan a oraciones del texto', () => {
    const c: ContenidoLectura = lecturaDeEjemplo({ conHistoria: true });
    const oraciones = new Set(c.oraciones.map((o) => o.id));
    for (const a of c.actividades) {
      if (a.oracionAnclajeId) expect(oraciones.has(a.oracionAnclajeId)).toBe(true);
      for (const i of a.items) for (const id of i.clavesEvidencia) expect(oraciones.has(id)).toBe(true);
    }
    const claves = new Set(c.nodos.map((n) => n.clave));
    expect(c.nodos.flatMap((n) => n.opciones.map((o) => o.destino)).every((d) => claves.has(d))).toBe(true);
    expect(c.nodos.filter((n) => n.esInicio)).toHaveLength(1);
  });
});
