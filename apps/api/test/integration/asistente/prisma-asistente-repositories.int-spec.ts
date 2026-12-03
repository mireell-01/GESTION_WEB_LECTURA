import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  PrismaActivacionRepository,
  PrismaConversacionRepository,
} from '../../../src/modules/asistente/infrastructure/persistence/prisma-asistente-repositories';
import { PrismaService } from '../../../src/modules/shared-kernel/public-api';
import { contratoActivacionRepository, contratoConversacionRepository } from '../../support/contratos-asistente';
import { vaciarBase } from '../setup/app';

/**
 * Nivel 2 — prisma-asistente-repositories.ts contra PostgreSQL real: el mismo contrato que los dobles, con la
 * conversación única por sesión, la actualización condicional del intercambio y el borrado en cascada de los turnos.
 */
const prisma = new PrismaService();

beforeAll(async () => {
  await prisma.$connect();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('[Asistente][Core][Slow] Contrato de ConversacionRepository con PostgreSQL', () => {
  contratoConversacionRepository(async () => {
    await vaciarBase(prisma);
    return { repo: new PrismaConversacionRepository(prisma) };
  });

  it('un id que no es UUID no llega a la base: no hay conversación', async () => {
    expect(await new PrismaConversacionRepository(prisma).deSesion('no-es-uuid')).toBeNull();
  });
});

describe('[Asistente][Core][Slow] Contrato de ActivacionRepository con PostgreSQL', () => {
  contratoActivacionRepository(async () => {
    await vaciarBase(prisma);
    return { repo: new PrismaActivacionRepository(prisma) };
  });

  it('un id que no es UUID cuenta como desactivado', async () => {
    const repo = new PrismaActivacionRepository(prisma);
    expect(await repo.activo('no-es-uuid')).toBe(false);
    expect(await repo.estados(['no-es-uuid'])).toEqual(new Map());
  });
});
