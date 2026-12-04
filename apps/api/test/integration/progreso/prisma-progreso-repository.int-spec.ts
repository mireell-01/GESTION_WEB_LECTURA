import { afterAll, beforeAll, describe } from 'vitest';

import { PrismaPerfilRepository, PrismaRecomendacionRepository } from '../../../src/modules/progreso/infrastructure/persistence/prisma-progreso-repository';
import { PrismaService } from '../../../src/modules/shared-kernel/public-api';
import { contratoPerfilRepository, contratoRecomendacionRepository } from '../../support/contratos-progreso';
import { vaciarBase } from '../setup/app';

/**
 * Nivel 2 — prisma-progreso-repository.ts contra PostgreSQL real: cumple los mismos contratos que los dobles en memoria
 * (5 maestrías en una transacción, bloqueo optimista por versión, historial por origen y recomendaciones vigentes).
 */
const prisma = new PrismaService();

beforeAll(async () => {
  await prisma.$connect();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('[Progreso][Core][Slow] Contratos de persistencia de Progreso con PostgreSQL', () => {
  describe('PerfilRepository', () => {
    contratoPerfilRepository(async () => {
      await vaciarBase(prisma);
      return { repo: new PrismaPerfilRepository(prisma) };
    });
  });

  describe('RecomendacionRepository', () => {
    contratoRecomendacionRepository(async () => {
      await vaciarBase(prisma);
      return { repo: new PrismaRecomendacionRepository(prisma) };
    });
  });
});
