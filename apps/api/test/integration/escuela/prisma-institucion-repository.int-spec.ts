import { afterAll, beforeAll, describe } from 'vitest';

import { PrismaAulaRepository } from '../../../src/modules/escuela/infrastructure/persistence/prisma-aula-repository';
import { PrismaInstitucionRepository } from '../../../src/modules/escuela/infrastructure/persistence/prisma-institucion-repository';
import { PrismaMatriculaRepository } from '../../../src/modules/escuela/infrastructure/persistence/prisma-matricula-repository';
import { PrismaService } from '../../../src/modules/shared-kernel/public-api';
import { contratoInstitucionRepository } from '../../support/contratos-escuela';
import { vaciarBase } from '../setup/app';

/**
 * Nivel 2 — prisma-institucion-repository.ts contra PostgreSQL real: cumple el mismo contrato del puerto InstitucionRepository que el doble en
 * memoria de las pruebas unitarias (traducción ORM ↔ dominio, filtros y orden).
 */
const prisma = new PrismaService();

beforeAll(async () => {
  await prisma.$connect();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('[Escuela][Menor][Slow] Contrato de InstitucionRepository con PostgreSQL', () => {
  contratoInstitucionRepository(async () => {
    await vaciarBase(prisma);
    return { instituciones: new PrismaInstitucionRepository(prisma), aulas: new PrismaAulaRepository(prisma), matriculas: new PrismaMatriculaRepository(prisma) };
  });
});
