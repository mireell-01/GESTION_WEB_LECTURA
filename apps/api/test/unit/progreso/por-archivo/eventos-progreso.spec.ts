import { describe, expect, it } from 'vitest';

import { EVENTOS_PROGRESO } from '../../../../src/modules/progreso/domain/events/eventos-progreso';
import { EVENTOS_INTEGRACION } from '../../../../src/modules/shared-kernel/public-api';

/**
 * Nivel 1 — eventos-progreso.ts: los nombres de los eventos de Progreso. Los que escuchan Aventura y Gamificación son
 * los mismos del shared-kernel: si uno cambiara de nombre, los mundos no se desbloquearían ni llegarían los +50 (RN-11).
 */
describe('[Progreso][Core][Fast] Eventos de Progreso', () => {
  it('maestría actualizada y nivel subido son los eventos de integración que escuchan los demás', () => {
    expect(EVENTOS_PROGRESO.MAESTRIA_ACTUALIZADA).toBe(EVENTOS_INTEGRACION.MAESTRIA_ACTUALIZADA);
    expect(EVENTOS_PROGRESO.NIVEL_SUBIDO).toBe(EVENTOS_INTEGRACION.MAESTRIA_NIVEL_SUBIDO);
  });

  it('todos llevan el prefijo del módulo y no se repiten', () => {
    const nombres = Object.values(EVENTOS_PROGRESO);
    expect(nombres.every((n) => n.startsWith('progreso.'))).toBe(true);
    expect(new Set(nombres).size).toBe(nombres.length);
    expect(EVENTOS_PROGRESO.PERFIL_INICIADO).toBe('progreso.PerfilLectorIniciado');
  });
});
