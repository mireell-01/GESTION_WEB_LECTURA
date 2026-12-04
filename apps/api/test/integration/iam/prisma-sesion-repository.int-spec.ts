import { afterAll, beforeAll, describe } from 'vitest';

import { PrismaSesionRepository } from '../../../src/modules/iam/infrastructure/persistence/prisma-sesion-repository';
import { PrismaService } from '../../../src/modules/shared-kernel/public-api';
import { contratoSesionRepository, duenosEnBase } from '../../support/contratos-iam';
import { vaciarBase } from '../setup/app';

/**
 * Nivel 2 — prisma-sesion-repository.ts contra PostgreSQL real: cumple el mismo contrato del puerto SesionRepository que el
 * doble en memoria (huella del refresh token, rotación, revocación y tokens ya usados).
 */
const prisma = new PrismaService();

beforeAll(async () => {
  await prisma.$connect();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('[IAM][Core][Slow] Contrato de SesionRepository con PostgreSQL', () => {
  contratoSesionRepository(async () => {
    await vaciarBase(prisma);
    return { repo: new PrismaSesionRepository(prisma), duenos: duenosEnBase(prisma) };
  });
});
