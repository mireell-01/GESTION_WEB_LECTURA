import { describe, expect, it, vi } from 'vitest';

import { RECOLECTOR_DATOS } from '../../../src/modules/shared-kernel/application/recolector-datos';
import { RecolectorDatosMemoria } from '../../../src/modules/shared-kernel/infrastructure/recolector-datos-memoria';

/**
 * Nivel 1 — recolector-datos.ts (el puerto) y recolector-datos-memoria.ts: arma la descarga de datos de un niño
 * (derecho de acceso, RF-012, Ley 29733) preguntando a cada módulo su parte, sin que IAM los conozca.
 */
describe('[Compartido][Core][Fast] Recolector de datos del estudiante (RF-012)', () => {
  it('se inyecta con su propio símbolo', () => {
    expect(RECOLECTOR_DATOS.description).toBe('RECOLECTOR_DATOS');
  });

  it('sin aportantes, no hay datos', async () => {
    expect(await new RecolectorDatosMemoria().recolectar('e-1')).toEqual({});
  });

  it('cada módulo aporta su sección, solo de ese estudiante', async () => {
    const recolector = new RecolectorDatosMemoria();
    const progreso = vi.fn(async (id: string) => ({ estudiante: id, lecturas: 3 }));
    recolector.registrar('progreso', progreso);
    recolector.registrar('escuela', async () => ({ aulas: ['3.° B'] }));
    expect(await recolector.recolectar('e-1')).toEqual({ progreso: { estudiante: 'e-1', lecturas: 3 }, escuela: { aulas: ['3.° B'] } });
    expect(progreso).toHaveBeenCalledWith('e-1');
  });

  it('registrar otra vez la misma sección la reemplaza', async () => {
    const recolector = new RecolectorDatosMemoria();
    recolector.registrar('progreso', async () => 'viejo');
    recolector.registrar('progreso', async () => 'nuevo');
    expect(await recolector.recolectar('e-1')).toEqual({ progreso: 'nuevo' });
  });

  it('si un módulo falla, la descarga falla entera (no se entrega incompleta sin avisar)', async () => {
    const recolector = new RecolectorDatosMemoria();
    recolector.registrar('progreso', async () => {
      throw new Error('sin conexión');
    });
    await expect(recolector.recolectar('e-1')).rejects.toThrow('sin conexión');
  });
});
