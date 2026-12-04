import { afterAll, beforeAll, describe } from 'vitest';

import { PrismaAventuraRepository } from '../../../src/modules/aventura/infrastructure/persistence/prisma-aventura-repository';
import { PrismaService } from '../../../src/modules/shared-kernel/public-api';
import { contratoAventuraRepository } from '../../support/contratos-aventura';
import { vaciarBase } from '../setup/app';

/**
 * Nivel 2 — prisma-aventura-repository.ts contra PostgreSQL real: cumple el mismo contrato que el doble en memoria, con
 * los 5 mundos sembrados por la migración y la restricción única (diferible) de la posición de cada misión.
 */
const prisma = new PrismaService();

beforeAll(async () => {
  await prisma.$connect();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('[Aventura][Core][Slow] Contrato de AventuraRepository con PostgreSQL', () => {
  contratoAventuraRepository(async () => {
    await vaciarBase(prisma);
    return { repo: new PrismaAventuraRepository(prisma) };
  });
});
