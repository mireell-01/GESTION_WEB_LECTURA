import { afterAll, beforeAll, describe } from 'vitest';

import { PrismaConsentimientoRepository } from '../../../src/modules/iam/infrastructure/persistence/prisma-consentimiento-repository';
import { PrismaService } from '../../../src/modules/shared-kernel/public-api';
import { contratoConsentimientoRepository, duenosEnBase } from '../../support/contratos-iam';
import { vaciarBase } from '../setup/app';

/**
 * Nivel 2 — prisma-consentimiento-repository.ts contra PostgreSQL real: cumple el mismo contrato del puerto ConsentimientoRepository que el
 * doble en memoria (consentimiento parental e institucional vigente más reciente).
 */
const prisma = new PrismaService();

beforeAll(async () => {
  await prisma.$connect();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('[IAM][Menor][Slow] Contrato de ConsentimientoRepository con PostgreSQL', () => {
  contratoConsentimientoRepository(async () => {
    await vaciarBase(prisma);
    return { repo: new PrismaConsentimientoRepository(prisma), duenos: duenosEnBase(prisma) };
  });
});
