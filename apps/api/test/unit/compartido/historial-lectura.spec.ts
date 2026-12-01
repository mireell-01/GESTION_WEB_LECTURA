import { describe, expect, it, vi } from 'vitest';

import { HISTORIAL_LECTURA, SesionDeHistorial } from '../../../src/modules/shared-kernel/application/historial-lectura';
import { RegistroHistorialLecturaDelegado } from '../../../src/modules/shared-kernel/infrastructure/registros-integracion';

/**
 * Nivel 1 — historial-lectura.ts: lo que el seguimiento docente (RF-064) ve de las sesiones de lectura de un niño, sin
 * depender de Lectura. Sin Lectura registrada no hay sesiones; el límite pedido llega tal cual.
 */
const sesion: SesionDeHistorial = {
  sesionId: 's-1', lecturaId: 'l-1', titulo: 'El zorro', estado: 'FINALIZADA', esRepeticion: false,
  iniciadaEn: new Date('2026-10-20T15:00:00Z'), ultimaActividadEn: new Date('2026-10-20T15:10:00Z'), finalizadaEn: new Date('2026-10-20T15:10:00Z'),
  respuestas: [],
};

describe('[Compartido][Menor][Fast] Historial de lecturas para el seguimiento docente (RF-064)', () => {
  it('se inyecta con su propio símbolo', () => {
    expect(HISTORIAL_LECTURA.description).toBe('HISTORIAL_LECTURA');
  });

  it('sin Lectura registrada, el niño no tiene sesiones', async () => {
    expect(await new RegistroHistorialLecturaDelegado().historialDe('e-1', 10)).toEqual([]);
  });

  it('con Lectura registrada, pide las últimas sesiones de ese niño con el límite indicado', async () => {
    const delegado = new RegistroHistorialLecturaDelegado();
    const lectura = { historialDe: vi.fn(async () => [sesion]) };
    delegado.registrar(lectura);
    expect(await delegado.historialDe('e-1', 5)).toEqual([sesion]);
    expect(lectura.historialDe).toHaveBeenCalledWith('e-1', 5);
  });
});
