import { describe, expect, it, vi } from 'vitest';

import { CASOS_USO_AVENTURA } from '../../../../src/modules/aventura/application/casos-uso-aventura';
import { aventuraProviders, crearCasosUsoAventura } from '../../../../src/modules/aventura/infrastructure/aventura.providers';
import { CatalogoMisiones } from '../../../../src/modules/aventura/infrastructure/catalogo-misiones';
import { MisionEnCursoRegistro, MundosCompletadosRegistro } from '../../../../src/modules/aventura/infrastructure/mision-en-curso-registro';
import { SuscripcionesAventura } from '../../../../src/modules/aventura/infrastructure/suscripciones-aventura';
import { IamFacade } from '../../../../src/modules/iam/public-api';
import {
  AVANCE_LECTURAS,
  BUS_EVENTOS,
  BusEventos,
  DIAGNOSTICO_INICIAL,
  FICHAS_LECTURA,
  FuenteFichasLectura,
  MAESTRIA_LECTOR,
  NoEncontradoError,
  PrismaService,
  ResolutorAvanceLecturas,
  ResolutorDiagnosticoInicial,
  ResolutorMaestria,
} from '../../../../src/modules/shared-kernel/public-api';

/**
 * Nivel 1 — aventura.providers.ts (composition root): los casos de uso usan la base real (Prisma), la edad de IAM y las
 * fichas de Contenidos; además se registran las suscripciones y los tres registros de integración.
 */
describe('[Aventura][Menor][Fast] Proveedores de Aventura', () => {
  it('registra los casos de uso con sus siete dependencias, las suscripciones y los registros', () => {
    const [casos, ...resto] = aventuraProviders;
    expect(casos).toMatchObject({
      provide: CASOS_USO_AVENTURA,
      useFactory: crearCasosUsoAventura,
      inject: [PrismaService, BUS_EVENTOS, IamFacade, DIAGNOSTICO_INICIAL, MAESTRIA_LECTOR, AVANCE_LECTURAS, FICHAS_LECTURA],
    });
    expect(resto).toEqual([SuscripcionesAventura, CatalogoMisiones, MisionEnCursoRegistro, MundosCompletadosRegistro]);
  });

  it('el ensamblado lee los mundos y las misiones de la base, la edad de IAM y las lecturas de Contenidos', async () => {
    const prisma = {
      mundo: { findMany: vi.fn(async () => [{ id: 'm-1', numero: 1, nombre: 'Bosque', descripcion: 'd', habilidadesFoco: ['LIT'] }]) },
      mision: { groupBy: vi.fn(async ({ where }: { where: { rangoEdad: string } }) => (where.rangoEdad === 'R2' ? [{ mundoId: 'm-1', _count: { _all: 4 } }] : [])) },
    };
    const iam = { resumenEstudiantes: vi.fn(async () => []) };
    const fichas = { publicadas: vi.fn(async () => [{ id: 'l-1', titulo: 'El zorro' }]) };
    const casos = crearCasosUsoAventura(
      prisma as unknown as PrismaService, {} as BusEventos, iam as unknown as IamFacade, {} as ResolutorDiagnosticoInicial,
      {} as ResolutorMaestria, {} as ResolutorAvanceLecturas, fichas as unknown as FuenteFichasLectura,
    );
    expect(await casos.misiones.mundos()).toEqual([
      { id: 'm-1', numero: 1, nombre: 'Bosque', descripcion: 'd', habilidadesFoco: ['LIT'], misionesPorEdad: { R1: 0, R2: 4, R3: 0 } },
    ]);
    await expect(casos.mapa.mapa('nino-1')).rejects.toBeInstanceOf(NoEncontradoError);
    expect(iam.resumenEstudiantes).toHaveBeenCalledWith(['nino-1']);
    expect(await casos.misiones.lecturasDisponibles('R1')).toEqual([{ id: 'l-1', titulo: 'El zorro' }]);
    expect(fichas.publicadas).toHaveBeenCalledWith('R1');
  });
});
