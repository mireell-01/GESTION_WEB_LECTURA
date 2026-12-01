import { describe, expect, it, vi } from 'vitest';

import { AVANCE_LECTURAS, DIAGNOSTICO_INICIAL, MAESTRIA_LECTOR, MISION_EN_CURSO } from '../../../src/modules/shared-kernel/application/progreso-lector';
import {
  RegistroAvanceLecturasDelegado,
  RegistroDiagnosticoInicialDelegado,
  RegistroMaestriaDelegado,
  RegistroMisionEnCursoDelegado,
} from '../../../src/modules/shared-kernel/infrastructure/registros-integracion';

/**
 * Nivel 1 — progreso-lector.ts: los puertos con que Aventura y Progreso se preguntan cosas sin depender uno del otro
 * (diagnóstico inicial, maestría, avance de lecturas y misión en curso). Cada delegado tiene un valor neutro mientras
 * el módulo que responde no está registrado.
 */
describe('[Compartido][Menor][Fast] Puertos del progreso del lector', () => {
  it('cada puerto se inyecta con su propio símbolo', () => {
    expect([DIAGNOSTICO_INICIAL, MAESTRIA_LECTOR, AVANCE_LECTURAS, MISION_EN_CURSO].map((s) => s.description)).toEqual([
      'DIAGNOSTICO_INICIAL', 'MAESTRIA_LECTOR', 'AVANCE_LECTURAS', 'MISION_EN_CURSO',
    ]);
  });

  it('diagnóstico inicial: sin el Módulo 5 responde SIN_MODULO; con él, su resultado', async () => {
    const delegado = new RegistroDiagnosticoInicialDelegado();
    expect(await delegado.resultadoDe('e-1')).toEqual({ estado: 'SIN_MODULO' });
    const diagnostico = { resultadoDe: vi.fn(async () => ({ estado: 'PENDIENTE' as const })) };
    delegado.registrar(diagnostico as never);
    expect(await delegado.resultadoDe('e-1')).toEqual({ estado: 'PENDIENTE' });
    expect(diagnostico.resultadoDe).toHaveBeenCalledWith('e-1');
  });

  it('maestría: sin el Módulo 7 aún no se conoce; con él, la de ese estudiante', async () => {
    const delegado = new RegistroMaestriaDelegado();
    expect(await delegado.maestriasDe('e-1')).toBeNull();
    delegado.registrar({ maestriasDe: async (id) => (id === 'e-1' ? { INF: 72 } : null) });
    expect(await delegado.maestriasDe('e-1')).toEqual({ INF: 72 });
  });

  it('avance de lecturas: sin el Módulo 6 ninguna está empezada; una lista vacía no consulta', async () => {
    const delegado = new RegistroAvanceLecturasDelegado();
    expect(await delegado.avanceDe('e-1', ['l-1'])).toEqual(new Map());
    const lectura = { avanceDe: vi.fn(async () => new Map([['l-1', 'EN_CURSO' as const]])) };
    delegado.registrar(lectura);
    expect(await delegado.avanceDe('e-1', [])).toEqual(new Map());
    expect(lectura.avanceDe).not.toHaveBeenCalled();
    expect(await delegado.avanceDe('e-1', ['l-1'])).toEqual(new Map([['l-1', 'EN_CURSO']]));
  });

  it('misión en curso: sin Aventura no hay nada que recomendar', async () => {
    const delegado = new RegistroMisionEnCursoDelegado();
    expect(await delegado.lecturaSiguiente('e-1')).toBeNull();
    const siguiente = { lecturaId: 'l-2' };
    delegado.registrar({ lecturaSiguiente: async () => siguiente as never });
    expect(await delegado.lecturaSiguiente('e-1')).toBe(siguiente);
  });
});
