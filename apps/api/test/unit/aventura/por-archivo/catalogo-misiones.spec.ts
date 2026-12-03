import { describe, expect, it, vi } from 'vitest';

import { CatalogoMisiones } from '../../../../src/modules/aventura/infrastructure/catalogo-misiones';
import { RegistroCatalogoAsignableMemoria } from '../../../../src/modules/shared-kernel/infrastructure/catalogo-asignable-registro';
import type { PrismaService } from '../../../../src/modules/shared-kernel/public-api';

/**
 * Nivel 1 — catalogo-misiones.ts (RF-018): la docente puede asignar misiones; cada una se describe con su mundo y la
 * edad para la que es. Solo lectura.
 */
const ID = '0192f000-0000-7000-8000-0000000000a1';
const fila = (rangoEdad: string) => ({ id: ID, titulo: 'El camino del cóndor', rangoEdad, mundo: { numero: 2, nombre: 'Valle de los cuentos' } });

function preparar(filas = [fila('R2')]) {
  const prisma = {
    mision: {
      findMany: vi.fn(async () => filas),
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => filas.find((f) => f.id === where.id) ?? null),
    },
  };
  const registro = new RegistroCatalogoAsignableMemoria();
  new CatalogoMisiones(prisma as unknown as PrismaService, registro).onModuleInit();
  return { prisma, registro };
}

describe('[Aventura][Core][Fast] Misiones en el catálogo asignable (RF-018)', () => {
  it('lista las misiones por mundo, edad y orden, con su detalle', async () => {
    const { prisma, registro } = preparar();
    expect(await registro.listar()).toEqual([{ id: ID, tipo: 'MISION', titulo: 'El camino del cóndor', detalle: 'Mundo 2 · Valle de los cuentos · 8–9 años' }]);
    expect(prisma.mision.findMany).toHaveBeenCalledWith({
      include: { mundo: true },
      orderBy: [{ mundo: { numero: 'asc' } }, { rangoEdad: 'asc' }, { orden: 'asc' }],
    });
  });

  it('las tres edades con su texto; una desconocida se muestra tal cual', async () => {
    for (const [rango, texto] of [['R1', '6–7 años'], ['R3', '10–12 años'], ['R9', 'R9']] as const) {
      expect((await preparar([fila(rango)]).registro.listar())[0]?.detalle).toBe(`Mundo 2 · Valle de los cuentos · ${texto}`);
    }
  });

  it('buscar: una que existe, una que no y un id que no es UUID (sin tocar la base)', async () => {
    const { prisma, registro } = preparar();
    expect(await registro.buscar('MISION', ID)).toMatchObject({ id: ID, tipo: 'MISION' });
    expect(await registro.buscar('MISION', '0192f000-0000-7000-8000-0000000000ff')).toBeNull();
    prisma.mision.findUnique.mockClear();
    expect(await registro.buscar('MISION', 'no-es-uuid')).toBeNull();
    expect(prisma.mision.findUnique).not.toHaveBeenCalled();
  });
});
