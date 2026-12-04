import { describe, expect, it, vi } from 'vitest';

import { CASOS_USO_DIAGNOSTICO } from '../../../../src/modules/diagnostico/application/casos-uso-diagnostico';
import { DiagnosticoInicialRegistro } from '../../../../src/modules/diagnostico/infrastructure/diagnostico-inicial-registro';
import { crearCasosUsoDiagnostico, diagnosticoProviders } from '../../../../src/modules/diagnostico/infrastructure/diagnostico.providers';
import { EscuelaFacade } from '../../../../src/modules/escuela/public-api';
import { IamFacade } from '../../../../src/modules/iam/public-api';
import { BUS_EVENTOS, BusEventos, NoEncontradoError, PrismaService } from '../../../../src/modules/shared-kernel/public-api';

/**
 * Nivel 1 — diagnostico.providers.ts (composition root): los casos de uso con la base real, IAM (la edad del niño) y
 * Escuela (solo las aulas del docente, RN-17); además se registra el reto inicial para Aventura.
 */
const aula = (docenteId: string, estado: 'ACTIVA' | 'ARCHIVADA') => ({ id: 'aula-1', nombre: '3.° B', docenteId, estado });

function preparar(escuela: Partial<Record<'aula' | 'estudiantesDeAula', unknown>>) {
  const prisma = { diagnostico: { findFirst: vi.fn(async () => null), findUnique: vi.fn(async () => null) } };
  const iam = { resumenEstudiantes: vi.fn(async () => [{ id: 'nino-1', alias: 'Puma', avatar: 'a', rangoEdad: 'R3', activo: false }]) };
  const casos = crearCasosUsoDiagnostico(prisma as unknown as PrismaService, {} as BusEventos, iam as unknown as IamFacade, escuela as unknown as EscuelaFacade);
  return { prisma, iam, casos };
}

describe('[Diagnostico][Menor][Fast] Proveedores del Diagnóstico', () => {
  it('registra los casos de uso con sus cuatro dependencias y el registro del reto inicial', () => {
    expect(diagnosticoProviders).toEqual([
      { provide: CASOS_USO_DIAGNOSTICO, useFactory: crearCasosUsoDiagnostico, inject: [PrismaService, BUS_EVENTOS, IamFacade, EscuelaFacade] },
      DiagnosticoInicialRegistro,
    ]);
  });

  it('el reto busca en la base y pregunta a IAM; un perfil desactivado no tiene reto', async () => {
    const { prisma, iam, casos } = preparar({});
    await expect(casos.reto.actual('nino-1')).rejects.toBeInstanceOf(NoEncontradoError);
    expect(prisma.diagnostico.findFirst).toHaveBeenCalled();
    expect(iam.resumenEstudiantes).toHaveBeenCalledWith(['nino-1']);
  });

  it('Escuela: el aula de otro docente, o una que falla al leerse, no existe para este docente', async () => {
    const ajena = preparar({ aula: vi.fn(async () => aula('otra-docente', 'ACTIVA')) });
    await expect(ajena.casos.reevaluaciones.resumen('docente-1', 'aula-1')).rejects.toBeInstanceOf(NoEncontradoError);
    const falla = preparar({ aula: vi.fn(async () => { throw new Error('id inválido'); }) });
    await expect(falla.casos.reevaluaciones.asignar({ docenteId: 'docente-1', aulaId: 'x' })).rejects.toBeInstanceOf(NoEncontradoError);
  });

  it('Escuela: un aula archivada del docente se reconoce como inactiva', async () => {
    const { casos } = preparar({ aula: vi.fn(async () => aula('docente-1', 'ARCHIVADA')), estudiantesDeAula: vi.fn(async () => []) });
    await expect(casos.reevaluaciones.asignar({ docenteId: 'docente-1', aulaId: 'aula-1' })).rejects.toMatchObject({ tipo: 'CONFLICTO' });
  });
});
