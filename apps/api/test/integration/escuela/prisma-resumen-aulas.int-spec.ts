import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { Matricula } from '../../../src/modules/escuela/domain/entities/matricula';
import { PrismaAulaRepository } from '../../../src/modules/escuela/infrastructure/persistence/prisma-aula-repository';
import { PrismaMatriculaRepository } from '../../../src/modules/escuela/infrastructure/persistence/prisma-matricula-repository';
import { PrismaResumenAulas } from '../../../src/modules/escuela/infrastructure/persistence/prisma-resumen-aulas';
import { PrismaService, uuidV7 } from '../../../src/modules/shared-kernel/public-api';
import { AHORA_CONTRATO, aulaContrato } from '../../support/contratos-escuela';
import { vaciarBase } from '../setup/app';

/**
 * Nivel 2 — prisma-resumen-aulas.ts (puerto resumen-aulas, RF-076): cuántas aulas activas y estudiantes matriculados
 * tiene cada docente, para la vista de la administración. Contra PostgreSQL real.
 */
const prisma = new PrismaService();
const aulas = new PrismaAulaRepository(prisma);
const matriculas = new PrismaMatriculaRepository(prisma);
const resumen = new PrismaResumenAulas(prisma);

beforeAll(async () => {
  await prisma.$connect();
});

beforeEach(async () => {
  await vaciarBase(prisma);
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('[Escuela][Menor][Slow] Resumen de aulas por docente con PostgreSQL', () => {
  it('cuenta solo aulas activas y matrículas activas; quien no tiene aulas aparece en cero', async () => {
    const [ana, rosa, sinAulas] = [uuidV7(), uuidV7(), uuidV7()];
    const activa = aulaContrato(ana);
    const archivada = aulaContrato(ana);
    const deRosa = aulaContrato(rosa);
    for (const a of [activa, archivada, deRosa]) await aulas.guardar(a);
    archivada.archivar(AHORA_CONTRATO);
    await aulas.guardar(archivada);

    const matricular = (aulaId: string) => Matricula.crear({ id: uuidV7(), aulaId, estudianteId: uuidV7(), ahora: AHORA_CONTRATO });
    const retirada = matricular(activa.id);
    for (const m of [matricular(activa.id), matricular(activa.id), retirada, matricular(archivada.id), matricular(deRosa.id)]) await matriculas.guardar(m);
    retirada.retirar(AHORA_CONTRATO);
    await matriculas.guardar(retirada);

    const r = await resumen.porDocentes([ana, rosa, sinAulas]);
    expect(r.get(ana)).toEqual({ aulas: 1, estudiantes: 2 });
    expect(r.get(rosa)).toEqual({ aulas: 1, estudiantes: 1 });
    expect(r.get(sinAulas)).toEqual({ aulas: 0, estudiantes: 0 });
  });

  it('sin docentes devuelve un resumen vacío', async () => {
    expect((await resumen.porDocentes([])).size).toBe(0);
  });
});
