import { afterAll, beforeAll, describe } from 'vitest';

import { PrismaLecturaRepository } from '../../../src/modules/contenido/infrastructure/persistence/prisma-lectura-repository';
import { PrismaService } from '../../../src/modules/shared-kernel/public-api';
import { contratoLecturaRepository } from '../../support/contratos-contenido';
import { vaciarBase } from '../setup/app';

/**
 * Nivel 2 — prisma-lectura-repository.ts contra PostgreSQL real: cumple el mismo contrato del puerto LecturaRepository
 * que el doble en memoria (borrador completo en una transacción, inmutabilidad fuera de borrador, filtros y cursor de
 * la biblioteca).
 */
const prisma = new PrismaService();

beforeAll(async () => {
  await prisma.$connect();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('[Contenido][Menor][Slow] Contrato de LecturaRepository con PostgreSQL', () => {
  contratoLecturaRepository(async () => {
    await vaciarBase(prisma);
    return { repo: new PrismaLecturaRepository(prisma) };
  });
});
