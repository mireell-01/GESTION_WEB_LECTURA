import { afterAll, beforeAll, describe } from 'vitest';

import { PrismaVinculoRepository } from '../../../src/modules/iam/infrastructure/persistence/prisma-vinculo-repository';
import { PrismaService } from '../../../src/modules/shared-kernel/public-api';
import { contratoVinculoRepository, duenosEnBase } from '../../support/contratos-iam';
import { vaciarBase } from '../setup/app';

/**
 * Nivel 2 — prisma-vinculo-repository.ts contra PostgreSQL real: cumple el mismo contrato del puerto VinculoRepository que el
 * doble en memoria (vínculos de familiares sin duplicados y en orden de vinculación).
 */
const prisma = new PrismaService();

beforeAll(async () => {
  await prisma.$connect();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('[IAM][Menor][Slow] Contrato de VinculoRepository con PostgreSQL', () => {
  contratoVinculoRepository(async () => {
    await vaciarBase(prisma);
    return { repo: new PrismaVinculoRepository(prisma), duenos: duenosEnBase(prisma) };
  });
});
