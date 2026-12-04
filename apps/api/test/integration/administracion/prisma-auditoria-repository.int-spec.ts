import { afterAll, beforeAll, describe } from 'vitest';

import { PrismaAuditoriaRepository } from '../../../src/modules/administracion/infrastructure/persistence/prisma-auditoria-repository';
import { PrismaService } from '../../../src/modules/shared-kernel/public-api';
import { contratoAuditoriaRepository } from '../../support/contratos-administracion';
import { vaciarBase } from '../setup/app';

/**
 * Nivel 2 — prisma-auditoria-repository.ts contra PostgreSQL real: cumple el mismo contrato que el doble en memoria; el
 * trigger de la base no deja modificar y solo deja borrar lo de más de 2 años (RF-077).
 */
const prisma = new PrismaService();

beforeAll(async () => {
  await prisma.$connect();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('[Administracion][Core][Slow] Contrato de AuditoriaRepository con PostgreSQL', () => {
  contratoAuditoriaRepository(async () => {
    await vaciarBase(prisma);
    return { repo: new PrismaAuditoriaRepository(prisma) };
  });
});
