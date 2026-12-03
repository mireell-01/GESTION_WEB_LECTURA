import { describe, expect, it } from 'vitest';

import { EVENTOS_DIAGNOSTICO } from '../../../../src/modules/diagnostico/domain/events/eventos-diagnostico';
import { EVENTOS_INTEGRACION } from '../../../../src/modules/shared-kernel/public-api';

/**
 * Nivel 1 — eventos-diagnostico.ts: DiagnosticoFinalizado es el mismo evento de integración que escuchan Aventura y
 * Progreso; los otros tres quedan para la auditoría.
 */
describe('[Diagnostico][Menor][Fast] Eventos del Diagnóstico', () => {
  it('cuatro eventos con el prefijo del módulo y sin repetir', () => {
    expect(EVENTOS_DIAGNOSTICO).toEqual({
      INICIADO: 'diagnostico.DiagnosticoIniciado',
      PAUSADO: 'diagnostico.DiagnosticoPausado',
      FINALIZADO: 'diagnostico.DiagnosticoFinalizado',
      REEVALUACION_ASIGNADA: 'diagnostico.ReevaluacionAsignada',
    });
    expect(new Set(Object.values(EVENTOS_DIAGNOSTICO)).size).toBe(4);
  });

  it('el de finalizar es exactamente el evento de integración (si cambiara, Aventura no posicionaría al niño)', () => {
    expect(EVENTOS_DIAGNOSTICO.FINALIZADO).toBe(EVENTOS_INTEGRACION.DIAGNOSTICO_FINALIZADO);
  });
});
