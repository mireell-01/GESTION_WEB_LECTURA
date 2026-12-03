import { afterAll, afterEach, beforeAll, describe } from 'vitest';

import { PrismaParametrosRepository } from '../../../src/modules/gamificacion/infrastructure/persistence/prisma-parametros-repository';
import { PrismaService } from '../../../src/modules/shared-kernel/public-api';
import { contratoParametrosRepository } from '../../support/contratos-gamificacion';

/**
 * Nivel 2 — prisma-parametros-repository.ts contra PostgreSQL real: versiones únicas aunque se publiquen a la vez
 * (reintenta con el número siguiente). Cada prueba deja solo la versión 1 sembrada, para no cambiar el juego de las demás.
 */
const prisma = new PrismaService();
const soloLaPrimera = () => prisma.parametroGamificacion.deleteMany({ where: { version: { gt: 1 } } });

beforeAll(async () => {
  await prisma.$connect();
});

afterEach(async () => {
  await soloLaPrimera();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('[Gamificacion][Menor][Slow] Contrato de ParametrosRepository con PostgreSQL', () => {
  contratoParametrosRepository(async () => {
    await soloLaPrimera();
    return { repo: new PrismaParametrosRepository(prisma) };
  });
});
