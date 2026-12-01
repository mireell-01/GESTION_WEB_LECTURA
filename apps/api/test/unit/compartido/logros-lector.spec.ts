import { describe, expect, it, vi } from 'vitest';

import { LECTURAS_REALIZADAS, MUNDOS_COMPLETADOS } from '../../../src/modules/shared-kernel/application/logros-lector';
import { RegistroLecturasRealizadasDelegado, RegistroMundosCompletadosDelegado } from '../../../src/modules/shared-kernel/infrastructure/registros-integracion';

/**
 * Nivel 1 — logros-lector.ts: lo que el Pasaporte del Lector muestra de Lectura y Aventura (RF-059) sin depender de
 * ellos. Mientras no estén registrados, el niño aún no terminó lecturas ni mundos.
 */
describe('[Compartido][Menor][Fast] Logros del lector para el Pasaporte (RF-059)', () => {
  it('cada puerto se inyecta con su propio símbolo', () => {
    expect([LECTURAS_REALIZADAS.description, MUNDOS_COMPLETADOS.description]).toEqual(['LECTURAS_REALIZADAS', 'MUNDOS_COMPLETADOS']);
  });

  it('sin Lectura ni Aventura registradas, no hay logros', async () => {
    expect(await new RegistroLecturasRealizadasDelegado().realizadasDe('e-1')).toEqual([]);
    expect(await new RegistroMundosCompletadosDelegado().completadosDe('e-1')).toEqual([]);
  });

  it('registrados, preguntan por ese estudiante', async () => {
    const lecturas = new RegistroLecturasRealizadasDelegado();
    const mundos = new RegistroMundosCompletadosDelegado();
    const lectura = { realizadasDe: vi.fn(async () => [{ lecturaId: 'l-1' }] as never) };
    const aventura = { completadosDe: vi.fn(async () => [{ mundoId: 'm-1' }] as never) };
    lecturas.registrar(lectura);
    mundos.registrar(aventura);
    expect(await lecturas.realizadasDe('e-1')).toEqual([{ lecturaId: 'l-1' }]);
    expect(await mundos.completadosDe('e-1')).toEqual([{ mundoId: 'm-1' }]);
    expect(lectura.realizadasDe).toHaveBeenCalledWith('e-1');
    expect(aventura.completadosDe).toHaveBeenCalledWith('e-1');
  });
});
