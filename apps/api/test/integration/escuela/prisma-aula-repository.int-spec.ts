import { afterAll, beforeAll, describe } from 'vitest';

import { PrismaAulaRepository } from '../../../src/modules/escuela/infrastructure/persistence/prisma-aula-repository';
import { PrismaService } from '../../../src/modules/shared-kernel/public-api';
import { contratoAulaRepository } from '../../support/contratos-escuela';
import { vaciarBase } from '../setup/app';

/**
 * Nivel 2 — prisma-aula-repository.ts contra PostgreSQL real: cumple el mismo contrato del puerto AulaRepository que el doble en
 * memoria de las pruebas unitarias (traducción ORM ↔ dominio, filtros y orden).
 */
const prisma = new PrismaService();

beforeAll(async () => {
  await prisma.$connect();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('[Escuela][Menor][Slow] Contrato de AulaRepository con PostgreSQL', () => {
  contratoAulaRepository(async () => {
    await vaciarBase(prisma);
    return { aulas: new PrismaAulaRepository(prisma) };
  });
});
