import { afterAll, beforeAll, describe } from 'vitest';

import { PrismaGamificacionRepository } from '../../../src/modules/gamificacion/infrastructure/persistence/prisma-gamificacion-repository';
import { PrismaService } from '../../../src/modules/shared-kernel/public-api';
import { contratoGamificacionRepository } from '../../support/contratos-gamificacion';
import { vaciarBase } from '../setup/app';

/**
 * Nivel 2 — prisma-gamificacion-repository.ts contra PostgreSQL real: cumple el mismo contrato que el doble en memoria
 * (candado por niño, evento aplicado una vez, asiento único por origen y motivo, un reto por día, un canje por
 * recompensa), con el catálogo sembrado por la migración.
 */
const prisma = new PrismaService();

beforeAll(async () => {
  await prisma.$connect();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('[Gamificacion][Core][Slow] Contrato de GamificacionRepository con PostgreSQL', () => {
  contratoGamificacionRepository(async () => {
    await vaciarBase(prisma);
    return { repo: new PrismaGamificacionRepository(prisma) };
  });
});
