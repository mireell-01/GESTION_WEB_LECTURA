import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import {
  PrismaBancoItems,
  PrismaDiagnosticoRepository,
} from '../../../src/modules/diagnostico/infrastructure/persistence/prisma-diagnostico-repository';
import { PrismaService } from '../../../src/modules/shared-kernel/public-api';
import { contratoBancoItems, contratoDiagnosticoRepository } from '../../support/contratos-diagnostico';
import { vaciarBase } from '../setup/app';

/**
 * Nivel 2 — prisma-diagnostico-repository.ts contra PostgreSQL real: el mismo contrato que los dobles, con el banco
 * sembrado por la migración, el índice único parcial (un reto sin terminar por niño) y el único por niño/tipo/secuencia.
 */
const prisma = new PrismaService();

beforeAll(async () => {
  await prisma.$connect();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('[Diagnostico][Core][Slow] Contrato de DiagnosticoRepository con PostgreSQL', () => {
  contratoDiagnosticoRepository(async () => {
    await vaciarBase(prisma);
    return { repo: new PrismaDiagnosticoRepository(prisma), banco: new PrismaBancoItems(prisma) };
  });
});

describe('[Diagnostico][Core][Slow] Contrato de BancoItems con el banco sembrado', () => {
  contratoBancoItems(async () => ({ banco: new PrismaBancoItems(prisma) }));

  /** La base real, contando cuántas veces se consulta el banco (y fallando la primera vez si se pide). */
  const contando = (fallarPrimera = false) => {
    let fallar = fallarPrimera;
    const findMany = vi.fn((args: Parameters<PrismaService['bancoItemDiagnostico']['findMany']>[0]) => {
      if (fallar) {
        fallar = false;
        return Promise.reject(new Error('conexión perdida'));
      }
      return prisma.bancoItemDiagnostico.findMany(args);
    });
    return { findMany, banco: new PrismaBancoItems({ bancoItemDiagnostico: { findMany } } as unknown as PrismaService) };
  };

  it('el banco se lee una vez por edad y forma (cambia solo con una migración)', async () => {
    const { findMany, banco } = contando();
    const [a, b] = await Promise.all([banco.items('R2', 'A'), banco.items('R2', 'A')]);
    expect(a).toBe(b);
    await banco.items('R2', 'B');
    expect(findMany).toHaveBeenCalledTimes(2);
    expect(findMany).toHaveBeenCalledWith({ where: { rangoEdad: 'R2', forma: 'B', activo: true } });
  });

  it('si la lectura del banco falla, el siguiente pedido lo intenta de nuevo', async () => {
    const { findMany, banco } = contando(true);
    await expect(banco.items('R1', 'A')).rejects.toThrow('conexión perdida');
    expect(await banco.items('R1', 'A')).toHaveLength(10);
    expect(findMany).toHaveBeenCalledTimes(2);
  });
});
