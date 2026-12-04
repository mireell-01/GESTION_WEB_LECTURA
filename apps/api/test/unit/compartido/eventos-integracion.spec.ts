import { describe, expect, it } from 'vitest';

import { EVENTOS_DIAGNOSTICO } from '../../../src/modules/diagnostico/domain/events/eventos-diagnostico';
import { EVENTOS_LECTURA } from '../../../src/modules/lectura/domain/events/eventos-lectura';
import { EVENTOS_PROGRESO } from '../../../src/modules/progreso/domain/events/eventos-progreso';
import { EVENTOS_INTEGRACION } from '../../../src/modules/shared-kernel/application/eventos-integracion';

/**
 * Nivel 1 — eventos-integracion.ts: el contrato de nombres entre quien publica un evento y quien lo escucha. Si un
 * módulo cambiara el nombre que publica, los demás dejarían de enterarse en silencio (sin puntos, sin desbloqueos).
 */
const NOMBRES = Object.values(EVENTOS_INTEGRACION);
const EMISORES: Record<string, readonly string[]> = {
  diagnostico: Object.values(EVENTOS_DIAGNOSTICO),
  lectura: Object.values(EVENTOS_LECTURA),
  progreso: Object.values(EVENTOS_PROGRESO),
};

describe('[Compartido][Core][Fast] Contrato de nombres de los eventos de integración', () => {
  it('cada nombre es «módulo.EventoEnPasado» y ninguno se repite', () => {
    for (const nombre of NOMBRES) expect(nombre).toMatch(/^[a-z]+\.[A-Z][A-Za-z]+$/);
    expect(new Set(NOMBRES).size).toBe(NOMBRES.length);
  });

  it('el módulo que publica cada evento usa exactamente ese nombre', () => {
    for (const nombre of NOMBRES) {
      const modulo = nombre.split('.')[0]!;
      expect(EMISORES[modulo], `nadie publica ${nombre}`).toContain(nombre);
    }
  });

  it('son los 7 eventos que esperan Aventura, Progreso y Gamificación', () => {
    expect(Object.keys(EVENTOS_INTEGRACION).sort()).toEqual([
      'DIAGNOSTICO_FINALIZADO', 'ITEM_RESPONDIDO', 'MAESTRIA_ACTUALIZADA', 'MAESTRIA_NIVEL_SUBIDO', 'RESPUESTA_ABIERTA_VALORADA',
      'SESION_LECTURA_FINALIZADA', 'SESION_LECTURA_INICIADA',
    ]);
  });
});
