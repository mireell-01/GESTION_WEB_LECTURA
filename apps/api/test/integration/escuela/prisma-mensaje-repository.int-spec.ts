import { afterAll, beforeAll, describe } from 'vitest';

import { PrismaAulaRepository } from '../../../src/modules/escuela/infrastructure/persistence/prisma-aula-repository';
import { PrismaMensajeRepository } from '../../../src/modules/escuela/infrastructure/persistence/prisma-mensaje-repository';
import { PrismaService } from '../../../src/modules/shared-kernel/public-api';
import { contratoMensajeRepository } from '../../support/contratos-escuela';
import { vaciarBase } from '../setup/app';

/**
 * Nivel 2 — prisma-mensaje-repository.ts contra PostgreSQL real: cumple el mismo contrato del puerto MensajeRepository que el doble en
 * memoria de las pruebas unitarias (traducción ORM ↔ dominio, filtros y orden).
 */
const prisma = new PrismaService();

beforeAll(async () => {
  await prisma.$connect();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('[Escuela][Menor][Slow] Contrato de MensajeRepository con PostgreSQL', () => {
  contratoMensajeRepository(async () => {
    await vaciarBase(prisma);
    return { mensajes: new PrismaMensajeRepository(prisma), aulas: new PrismaAulaRepository(prisma) };
  });
});
