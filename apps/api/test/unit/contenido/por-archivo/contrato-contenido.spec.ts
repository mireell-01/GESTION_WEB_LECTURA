import { describe, expect, it } from 'vitest';

import * as contrato from '../../../../src/modules/contenido/application/dto/contrato-contenido';
import { MAX_ACTIVIDADES } from '../../../../src/modules/contenido/domain/services/actividades';
import { MAX_NODOS } from '../../../../src/modules/contenido/domain/services/grafo-historia';
import { MAX_BYTES_AUDIO } from '../../../../src/modules/contenido/domain/services/politica-recursos';
import { MAX_CARACTERES_TEXTO } from '../../../../src/modules/contenido/domain/services/segmentador';
import { HABILIDADES, RANGOS_EDAD, TIPOS_TEXTO } from '../../../../src/modules/contenido/domain/value-objects/metadatos-lectura';

/**
 * Nivel 1 — dto/contrato-contenido.ts: la capa interface valida con los MISMOS límites del dominio (no copias que
 * puedan quedar desactualizadas), sin importar el dominio directamente.
 */
describe('[Contenido][Menor][Fast] Contrato entre la API y el dominio de Contenido', () => {
  it('expone exactamente los límites y listas del dominio', () => {
    expect(contrato.MAX_ACTIVIDADES).toBe(MAX_ACTIVIDADES);
    expect(contrato.MAX_NODOS).toBe(MAX_NODOS);
    expect(contrato.MAX_CARACTERES_TEXTO).toBe(MAX_CARACTERES_TEXTO);
    expect(contrato.MAX_BYTES_AUDIO).toBe(MAX_BYTES_AUDIO);
    expect(contrato.HABILIDADES).toBe(HABILIDADES);
    expect(contrato.RANGOS_EDAD).toBe(RANGOS_EDAD);
    expect(contrato.TIPOS_TEXTO).toBe(TIPOS_TEXTO);
  });

  it('no expone nada más', () => {
    expect(Object.keys(contrato).sort()).toEqual(['HABILIDADES', 'MAX_ACTIVIDADES', 'MAX_BYTES_AUDIO', 'MAX_CARACTERES_TEXTO', 'MAX_NODOS', 'RANGOS_EDAD', 'TIPOS_TEXTO']);
  });

  it('los límites son números positivos y las listas no están vacías', () => {
    for (const limite of [MAX_ACTIVIDADES, MAX_NODOS, MAX_CARACTERES_TEXTO, MAX_BYTES_AUDIO]) expect(limite).toBeGreaterThan(0);
    expect([HABILIDADES.length, RANGOS_EDAD.length, TIPOS_TEXTO.length]).toEqual([5, 3, 9]);
  });
});
