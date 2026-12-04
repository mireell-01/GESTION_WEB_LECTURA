import { describe, expect, expectTypeOf, it } from 'vitest';

import { EstudianteId, entityId, SesionId } from '../../../src/modules/shared-kernel/domain/ids/entity-id';

/**
 * Nivel 1 — entity-id.ts: identificadores con «marca» de tipo. En ejecución siguen siendo el mismo texto; al compilar,
 * TypeScript no deja pasar el id de una sesión donde se espera el de un estudiante.
 */
describe('[Compartido][Menor][Fast] Identificadores tipados', () => {
  it('en ejecución el id no cambia', () => {
    const id = entityId<'SesionId'>('s-1');
    expect(id).toBe('s-1');
    expect(typeof id).toBe('string');
  });

  it('al compilar, los ids de entidades distintas no se mezclan', () => {
    expectTypeOf<SesionId>().not.toEqualTypeOf<EstudianteId>();
    expectTypeOf(entityId<'SesionId'>('s-1')).toEqualTypeOf<SesionId>();
    expectTypeOf<SesionId>().toMatchTypeOf<string>();
  });
});
