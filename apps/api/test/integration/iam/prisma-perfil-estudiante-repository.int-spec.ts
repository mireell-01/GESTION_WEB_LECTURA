import { afterAll, beforeAll, describe } from 'vitest';

import { PrismaPerfilEstudianteRepository } from '../../../src/modules/iam/infrastructure/persistence/prisma-perfil-estudiante-repository';
import { PrismaService } from '../../../src/modules/shared-kernel/public-api';
import { contratoPerfilEstudianteRepository, duenosEnBase } from '../../support/contratos-iam';
import { vaciarBase } from '../setup/app';

/**
 * Nivel 2 — prisma-perfil-estudiante-repository.ts contra PostgreSQL real: cumple el mismo contrato del puerto PerfilEstudianteRepository que el
 * doble en memoria (perfiles por familia en orden de creación, sin los eliminados).
 */
const prisma = new PrismaService();

beforeAll(async () => {
  await prisma.$connect();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('[IAM][Menor][Slow] Contrato de PerfilEstudianteRepository con PostgreSQL', () => {
  contratoPerfilEstudianteRepository(async () => {
    await vaciarBase(prisma);
    return { repo: new PrismaPerfilEstudianteRepository(prisma), duenos: duenosEnBase(prisma) };
  });
});
