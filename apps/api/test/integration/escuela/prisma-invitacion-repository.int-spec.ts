import { afterAll, beforeAll, describe } from 'vitest';

import { PrismaAulaRepository } from '../../../src/modules/escuela/infrastructure/persistence/prisma-aula-repository';
import { PrismaInvitacionRepository } from '../../../src/modules/escuela/infrastructure/persistence/prisma-invitacion-repository';
import { PrismaService } from '../../../src/modules/shared-kernel/public-api';
import { contratoInvitacionRepository } from '../../support/contratos-escuela';
import { vaciarBase } from '../setup/app';

/**
 * Nivel 2 — prisma-invitacion-repository.ts contra PostgreSQL real: cumple el mismo contrato del puerto InvitacionRepository que el doble en
 * memoria de las pruebas unitarias (traducción ORM ↔ dominio, filtros y orden).
 */
const prisma = new PrismaService();

beforeAll(async () => {
  await prisma.$connect();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('[Escuela][Menor][Slow] Contrato de InvitacionRepository con PostgreSQL', () => {
  contratoInvitacionRepository(async () => {
    await vaciarBase(prisma);
    return { invitaciones: new PrismaInvitacionRepository(prisma), aulas: new PrismaAulaRepository(prisma) };
  });
});
