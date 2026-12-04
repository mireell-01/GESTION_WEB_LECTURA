import { describe, expect, it } from 'vitest';

import { EVENTOS_GAMIFICACION } from '../../../../src/modules/gamificacion/domain/events/eventos-gamificacion';

/** Nivel 1 — eventos-gamificacion.ts: los nombres que quedan en el outbox (SAD §6); la auditoría escucha la publicación de parámetros. */
describe('[Gamificacion][Menor][Fast] Eventos de Gamificación', () => {
  it('cinco eventos con el prefijo del módulo y sin repetir', () => {
    const nombres = Object.values(EVENTOS_GAMIFICACION);
    expect(nombres).toHaveLength(5);
    expect(nombres.every((n) => n.startsWith('gamificacion.'))).toBe(true);
    expect(new Set(nombres).size).toBe(5);
  });

  it('cada nombre es el acordado (cambiarlo rompe a quien escucha)', () => {
    expect(EVENTOS_GAMIFICACION).toEqual({
      NIVEL_LECTOR_SUBIDO: 'gamificacion.NivelLectorSubido',
      INSIGNIA_OTORGADA: 'gamificacion.InsigniaOtorgada',
      RETO_COMPLETADO: 'gamificacion.RetoDelDiaCompletado',
      RECOMPENSA_CANJEADA: 'gamificacion.RecompensaCanjeada',
      PARAMETROS_PUBLICADOS: 'gamificacion.ParametrosPublicados',
    });
  });
});
