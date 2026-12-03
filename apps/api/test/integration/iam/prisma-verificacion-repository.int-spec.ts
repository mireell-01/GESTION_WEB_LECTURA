import { afterAll, beforeAll, describe } from 'vitest';

import { PrismaVerificacionRepository } from '../../../src/modules/iam/infrastructure/persistence/prisma-verificacion-repository';
import { PrismaService } from '../../../src/modules/shared-kernel/public-api';
import { contratoVerificacionRepository, duenosEnBase } from '../../support/contratos-iam';
import { vaciarBase } from '../setup/app';

/**
 * Nivel 2 — prisma-verificacion-repository.ts contra PostgreSQL real: cumple el mismo contrato del puerto VerificacionRepository que el
 * doble en memoria (enlaces de un solo uso por tipo, canje, recientes y reemplazo).
 */
const prisma = new PrismaService();

beforeAll(async () => {
  await prisma.$connect();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('[IAM][Core][Slow] Contrato de VerificacionRepository con PostgreSQL', () => {
  contratoVerificacionRepository(async () => {
    await vaciarBase(prisma);
    return { repo: new PrismaVerificacionRepository(prisma), duenos: duenosEnBase(prisma) };
  });
});
