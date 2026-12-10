import { describe, expect, expectTypeOf, it } from 'vitest';

import {
  ReevaluacionEstudianteVista,
  vistaHabilidades,
  vistaItem,
  vistaResultado,
  vistaReto,
} from '../../../../src/modules/diagnostico/application/dto/diagnostico.dto';
import { Diagnostico } from '../../../../src/modules/diagnostico/domain/entities/diagnostico';
import type { ItemDiagnostico } from '../../../../src/modules/diagnostico/domain/entities/item-diagnostico';
import { generarBanco } from '../dobles';

/**
 * Nivel 1 — dto/diagnostico.dto.ts: lo que ve el niño (su reto, la pregunta en pantalla y su resultado con nombres y
 * etiquetas del CNEB) y lo que ve el docente en el panel de reevaluación.
 */
const AHORA = new Date('2026-12-02T15:00:00Z');
const banco = generarBanco('R1', 'A');

function terminado() {
  const d = Diagnostico.crearInicial({ id: 'd-1', estudianteId: 'nino-1', rangoEdad: 'R1' });
  d.comenzar(AHORA);
  for (let i = 0; i < 10; i++) {
    const item = d.siguiente(banco) as ItemDiagnostico;
    d.responder(banco, item.id, i < 5 ? 1 : 0, AHORA);
  }
  return { d, resultado: d.finalizar(banco, AHORA) };
}

describe('[Diagnostico][Menor][Fast] Vistas del Diagnóstico', () => {
  it('el reto: id, tipo, estado y cuántas lleva de cuántas', () => {
    const d = Diagnostico.crearInicial({ id: 'd-1', estudianteId: 'nino-1', rangoEdad: 'R2' });
    expect(vistaReto(d)).toEqual({ id: 'd-1', tipo: 'INICIAL', estado: 'NO_INICIADO', respondidos: 0, total: 15 });
  });

  it('la pregunta lleva su número (la siguiente a las respondidas) y una copia de las opciones', () => {
    const d = Diagnostico.crearInicial({ id: 'd-1', estudianteId: 'nino-1', rangoEdad: 'R1' });
    d.comenzar(AHORA);
    d.responder(banco, banco[0]!.id, 1, AHORA);
    const vista = vistaItem(banco[1]!, d);
    expect(vista).toMatchObject({ itemId: banco[1]!.id, numero: 2, total: 10, enunciado: banco[1]!.enunciado });
    vista.opciones.push('inventada');
    expect(banco[1]!.opciones).not.toContain('inventada');
  });

  it.each([
    ['R1', true],
    ['R2', false],
    ['R3', false],
  ] as const)('RF-050: en %s la lectura y la pregunta se escuchan = %s (igual que en las lecturas)', (rangoEdad, voz) => {
    const d = Diagnostico.crearInicial({ id: 'd-1', estudianteId: 'nino-1', rangoEdad });
    expect(vistaItem(banco[0]!, d).leerEnVozAlta).toBe(voz);
  });

  it('el resultado: las 5 habilidades en orden, con su nombre, nivel y etiqueta; sin nivel declarado con 2 preguntas', () => {
    const { d, resultado } = terminado();
    const habilidades = vistaHabilidades(resultado);
    expect(habilidades.map((h) => h.codigo)).toEqual(['LIT', 'INF', 'VOC', 'CRI', 'ARG']);
    expect(habilidades[0]).toEqual({ codigo: 'LIT', nombre: 'Comprensión literal', valor: 45, nivel: 'B', etiquetaNivel: 'En proceso', nivelDeclarado: null });
    expect(vistaResultado(d, resultado)).toEqual({ diagnosticoId: 'd-1', tipo: 'INICIAL', aciertos: 5, total: 10, habilidades });
  });

  it('el panel del docente: el inicial puede estar sin empezar; los cambios son por habilidad', () => {
    expectTypeOf<ReevaluacionEstudianteVista['inicial']['estado']>().toEqualTypeOf<'NO_INICIADO' | 'EN_CURSO' | 'PAUSADO' | 'FINALIZADO' | 'SIN_EMPEZAR'>();
    expectTypeOf<keyof NonNullable<ReevaluacionEstudianteVista['cambios']>>().toEqualTypeOf<'LIT' | 'INF' | 'VOC' | 'CRI' | 'ARG'>();
  });
});
