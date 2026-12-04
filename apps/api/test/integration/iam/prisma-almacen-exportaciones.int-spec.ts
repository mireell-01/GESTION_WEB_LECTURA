import { afterAll, beforeAll, describe } from 'vitest';

import { PrismaAlmacenExportaciones } from '../../../src/modules/iam/infrastructure/persistence/prisma-almacen-exportaciones';
import { PrismaService } from '../../../src/modules/shared-kernel/public-api';
import { contratoAlmacenExportaciones, duenosEnBase } from '../../support/contratos-iam';
import { vaciarBase } from '../setup/app';

/**
 * Nivel 2 — prisma-almacen-exportaciones.ts contra PostgreSQL real: cumple el mismo contrato del puerto AlmacenExportaciones que el
 * doble en memoria (archivos JSON y PDF de la exportación y su vencimiento).
 */
const prisma = new PrismaService();

beforeAll(async () => {
  await prisma.$connect();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('[IAM][Menor][Slow] Contrato de AlmacenExportaciones con PostgreSQL', () => {
  contratoAlmacenExportaciones(async () => {
    await vaciarBase(prisma);
    return { repo: new PrismaAlmacenExportaciones(prisma), duenos: duenosEnBase(prisma) };
  });
});
