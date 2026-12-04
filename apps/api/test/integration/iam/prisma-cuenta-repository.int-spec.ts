import { afterAll, beforeAll, describe } from 'vitest';

import { PrismaCuentaRepository } from '../../../src/modules/iam/infrastructure/persistence/prisma-cuenta-repository';
import { PrismaService } from '../../../src/modules/shared-kernel/public-api';
import { contratoCuentaRepository, duenosEnBase } from '../../support/contratos-iam';
import { vaciarBase } from '../setup/app';

/**
 * Nivel 2 — prisma-cuenta-repository.ts contra PostgreSQL real: cumple el mismo contrato del puerto CuentaRepository que el
 * doble en memoria (correo único, Google, filtros y orden del listado de cuentas).
 */
const prisma = new PrismaService();

beforeAll(async () => {
  await prisma.$connect();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('[IAM][Core][Slow] Contrato de CuentaRepository con PostgreSQL', () => {
  contratoCuentaRepository(async () => {
    await vaciarBase(prisma);
    return { repo: new PrismaCuentaRepository(prisma), duenos: duenosEnBase(prisma) };
  });
});
