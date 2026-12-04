import { describe, expect, it } from 'vitest';

import * as ids from '../../../src/modules/shared-kernel/domain/ids/index';
import { entityId } from '../../../src/modules/shared-kernel/domain/ids/entity-id';
import * as valores from '../../../src/modules/shared-kernel/domain/value-objects/index';
import * as fechaLima from '../../../src/modules/shared-kernel/domain/value-objects/fecha-lima';
import * as habilidad from '../../../src/modules/shared-kernel/domain/value-objects/habilidad';
import * as nivelCneb from '../../../src/modules/shared-kernel/domain/value-objects/nivel-cneb';
import * as rangoEdad from '../../../src/modules/shared-kernel/domain/value-objects/rango-edad';

/**
 * Nivel 1 — los index.ts del dominio compartido: cada barril re-exporta exactamente lo de sus archivos, con las mismas
 * referencias (no copias), y nada más.
 */
describe('[Compartido][Menor][Fast] Barriles del dominio compartido (index.ts)', () => {
  it('ids/index.ts expone los identificadores tipados', () => {
    expect(ids.entityId).toBe(entityId);
    expect(Object.keys(ids)).toEqual(['entityId']);
  });

  it('value-objects/index.ts expone habilidad, rango de edad, nivel CNEB y fecha de Lima', () => {
    const esperado = { ...habilidad, ...rangoEdad, ...nivelCneb, ...fechaLima };
    expect(Object.keys(valores).sort()).toEqual(Object.keys(esperado).sort());
    for (const [nombre, valor] of Object.entries(esperado)) expect((valores as Record<string, unknown>)[nombre], nombre).toBe(valor);
  });
});
