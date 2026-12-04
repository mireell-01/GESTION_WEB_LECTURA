import { describe, expect, it, vi } from 'vitest';

import { NIVEL_LECTOR } from '../../../src/modules/shared-kernel/application/nivel-lector';
import { RegistroNivelLectorDelegado } from '../../../src/modules/shared-kernel/infrastructure/nivel-lector-registro';

/**
 * Nivel 1 — nivel-lector.ts (el puerto) y nivel-lector-registro.ts (su delegado): la biblioteca pregunta el nivel del
 * niño (RF-028) sin depender de Progreso. Mientras Progreso no esté, el nivel no se conoce (null) y se usa el de su edad.
 */
describe('[Compartido][Menor][Fast] Nivel lector del estudiante', () => {
  it('se inyecta con su propio símbolo', () => {
    expect(NIVEL_LECTOR.description).toBe('NIVEL_LECTOR');
  });

  it('sin Progreso registrado, el nivel aún no se conoce', async () => {
    expect(await new RegistroNivelLectorDelegado().nivelDe('e-1')).toBeNull();
  });

  it('con Progreso registrado, le pregunta por ese estudiante', async () => {
    const delegado = new RegistroNivelLectorDelegado();
    const progreso = { nivelDe: vi.fn(async () => 4) };
    delegado.registrar(progreso);
    expect(await delegado.nivelDe('e-1')).toBe(4);
    expect(progreso.nivelDe).toHaveBeenCalledWith('e-1');
  });

  it('si Progreso tampoco lo conoce, sigue siendo null', async () => {
    const delegado = new RegistroNivelLectorDelegado();
    delegado.registrar({ nivelDe: async () => null });
    expect(await delegado.nivelDe('e-1')).toBeNull();
  });
});
