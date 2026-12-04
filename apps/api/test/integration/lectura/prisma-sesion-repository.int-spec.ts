import { afterAll, beforeAll, describe } from 'vitest';

import { PrismaSesionRepository } from '../../../src/modules/lectura/infrastructure/persistence/prisma-sesion-repository';
import { PrismaService } from '../../../src/modules/shared-kernel/public-api';
import { contratoSesionRepository } from '../../support/contratos-lectura';
import { vaciarBase } from '../setup/app';

/**
 * Nivel 2 — lectura/prisma-sesion-repository.ts contra PostgreSQL real: el mismo contrato que el doble, con el índice
 * único parcial (una sesión activa por niño y lectura), la clave única de cada envío y la transacción de guardar.
 */
const prisma = new PrismaService();

beforeAll(async () => {
  await prisma.$connect();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('[Lectura][Core][Slow] Contrato de SesionRepository con PostgreSQL', () => {
  contratoSesionRepository(async () => {
    await vaciarBase(prisma);
    return { repo: new PrismaSesionRepository(prisma) };
  });
});
