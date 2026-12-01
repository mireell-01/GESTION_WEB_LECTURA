import { describe, expect, it, vi } from 'vitest';

import { CONTEXTO_AULA, ResolutorContextoAula } from '../../../src/modules/shared-kernel/application/contexto-aula';
import { RegistroContextoAulaDelegado } from '../../../src/modules/shared-kernel/infrastructure/contexto-aula-registro';

/**
 * Nivel 1 — contexto-aula.ts (el puerto) y contexto-aula-registro.ts (su delegado): IAM pregunta por el aula de la
 * tablet (RF-007, CR-01) sin depender de Escuela. Sin Escuela registrada, ninguna aula es válida: nadie entra.
 */
function escuela(): ResolutorContextoAula & Record<keyof ResolutorContextoAula, ReturnType<typeof vi.fn>> {
  return {
    aulaActiva: vi.fn(async (id: string) => (id === 'a-1' ? { aulaId: 'a-1', nombre: '3.° B', docenteId: 'd-1' } : null)),
    estudiantesActivos: vi.fn(async () => ['e-1', 'e-2']),
    estaMatriculado: vi.fn(async (_a: string, e: string) => e === 'e-1'),
  };
}

describe('[Compartido][Core][Fast] Contexto del aula para el ingreso de los niños (RF-007, CR-01)', () => {
  it('se inyecta con su propio símbolo', () => {
    expect(CONTEXTO_AULA.description).toBe('CONTEXTO_AULA');
  });

  it('sin Escuela registrada, ninguna aula es válida y nadie está matriculado', async () => {
    const delegado = new RegistroContextoAulaDelegado();
    expect(await delegado.aulaActiva('a-1')).toBeNull();
    expect(await delegado.estudiantesActivos('a-1')).toEqual([]);
    expect(await delegado.estaMatriculado('a-1', 'e-1')).toBe(false);
  });

  it('con Escuela registrada, le pregunta a ella con los mismos datos', async () => {
    const delegado = new RegistroContextoAulaDelegado();
    const resolutor = escuela();
    delegado.registrar(resolutor);
    expect(await delegado.aulaActiva('a-1')).toEqual({ aulaId: 'a-1', nombre: '3.° B', docenteId: 'd-1' });
    expect(await delegado.estudiantesActivos('a-1')).toEqual(['e-1', 'e-2']);
    expect([await delegado.estaMatriculado('a-1', 'e-1'), await delegado.estaMatriculado('a-1', 'e-9')]).toEqual([true, false]);
    expect(resolutor.estaMatriculado).toHaveBeenCalledWith('a-1', 'e-9');
  });
});
