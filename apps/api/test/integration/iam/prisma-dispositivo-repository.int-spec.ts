import { afterAll, beforeAll, describe } from 'vitest';

import { PrismaDispositivoRepository } from '../../../src/modules/iam/infrastructure/persistence/prisma-dispositivo-repository';
import { PrismaService } from '../../../src/modules/shared-kernel/public-api';
import { contratoDispositivoRepository, duenosEnBase } from '../../support/contratos-iam';
import { vaciarBase } from '../setup/app';

/**
 * Nivel 2 — prisma-dispositivo-repository.ts contra PostgreSQL real: cumple el mismo contrato del puerto DispositivoRepository que el
 * doble en memoria (dispositivos por huella de token y su revocación).
 */
const prisma = new PrismaService();

beforeAll(async () => {
  await prisma.$connect();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('[IAM][Menor][Slow] Contrato de DispositivoRepository con PostgreSQL', () => {
  contratoDispositivoRepository(async () => {
    await vaciarBase(prisma);
    return { repo: new PrismaDispositivoRepository(prisma), duenos: duenosEnBase(prisma) };
  });
});
