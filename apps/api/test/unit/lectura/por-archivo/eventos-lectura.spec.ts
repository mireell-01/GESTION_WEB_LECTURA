import { describe, expect, it } from 'vitest';

import { EVENTOS_LECTURA } from '../../../../src/modules/lectura/domain/events/eventos-lectura';
import { EVENTOS_INTEGRACION } from '../../../../src/modules/shared-kernel/public-api';

/**
 * Nivel 1 — eventos-lectura.ts (SAD §6): cuatro son los eventos de integración que escuchan Aventura, Progreso y
 * Gamificación (si cambiaran, nadie se enteraría); el abandono queda para la auditoría.
 */
describe('[Lectura][Menor][Fast] Eventos de Lectura', () => {
  it('los de integración son exactamente los del shared-kernel', () => {
    expect(EVENTOS_LECTURA.INICIADA).toBe(EVENTOS_INTEGRACION.SESION_LECTURA_INICIADA);
    expect(EVENTOS_LECTURA.ITEM_RESPONDIDO).toBe(EVENTOS_INTEGRACION.ITEM_RESPONDIDO);
    expect(EVENTOS_LECTURA.FINALIZADA).toBe(EVENTOS_INTEGRACION.SESION_LECTURA_FINALIZADA);
    expect(EVENTOS_LECTURA.RESPUESTA_VALORADA).toBe(EVENTOS_INTEGRACION.RESPUESTA_ABIERTA_VALORADA);
  });

  it('el abandono es propio del módulo; los cinco son distintos', () => {
    expect(EVENTOS_LECTURA.ABANDONADA).toBe('lectura.SesionLecturaAbandonada');
    expect(new Set(Object.values(EVENTOS_LECTURA)).size).toBe(5);
  });
});
