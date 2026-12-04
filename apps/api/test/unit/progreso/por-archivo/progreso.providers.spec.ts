import { describe, expect, it } from 'vitest';

import { EscuelaFacade } from '../../../../src/modules/escuela/public-api';
import { IamFacade } from '../../../../src/modules/iam/public-api';
import { CASOS_USO_PROGRESO } from '../../../../src/modules/progreso/application/casos-uso-progreso';
import { PerfilLectorUseCase } from '../../../../src/modules/progreso/application/use-cases/perfil-lector.use-case';
import { RecomendacionesUseCase } from '../../../../src/modules/progreso/application/use-cases/recomendaciones.use-case';
import { AsignacionesEscuela, IdentidadEstudiantesIam } from '../../../../src/modules/progreso/infrastructure/anticorrupcion';
import { IntegracionProgreso } from '../../../../src/modules/progreso/infrastructure/integracion-progreso';
import { PrismaPerfilRepository, PrismaRecomendacionRepository } from '../../../../src/modules/progreso/infrastructure/persistence/prisma-progreso-repository';
import { crearCasosUsoProgreso, progresoProviders } from '../../../../src/modules/progreso/infrastructure/progreso.providers';
import {
  AVANCE_LECTURAS,
  BUS_EVENTOS,
  BusEventos,
  DIAGNOSTICO_INICIAL,
  FICHAS_LECTURA,
  FuenteFichasLectura,
  MISION_EN_CURSO,
  PrismaService,
  ResolutorAvanceLecturas,
  ResolutorDiagnosticoInicial,
  ResolutorMisionEnCurso,
} from '../../../../src/modules/shared-kernel/public-api';

/**
 * Nivel 1 — progreso.providers.ts: el ensamblado de Progreso (composition root). Cada puerto con su adaptador, el mismo
 * perfil compartido por las recomendaciones, y la integración por eventos registrada en NestJS.
 */
const crear = () =>
  crearCasosUsoProgreso(
    {} as PrismaService, {} as BusEventos, {} as IamFacade, {} as EscuelaFacade,
    {} as ResolutorDiagnosticoInicial, {} as FuenteFichasLectura, {} as ResolutorAvanceLecturas, {} as ResolutorMisionEnCurso,
  );
const campo = <T>(objeto: object, nombre: string) => (objeto as Record<string, T>)[nombre] as T;

describe('[Progreso][Menor][Fast] Ensamblado del módulo Progreso', () => {
  it('cada caso de uso con sus adaptadores, sin tocar la base al arrancar', () => {
    const { perfil, recomendaciones } = crear();
    expect(perfil).toBeInstanceOf(PerfilLectorUseCase);
    expect(recomendaciones).toBeInstanceOf(RecomendacionesUseCase);
    expect(campo(perfil, 'repo')).toBeInstanceOf(PrismaPerfilRepository);
    expect(campo(perfil, 'identidad')).toBeInstanceOf(IdentidadEstudiantesIam);
    expect(campo(recomendaciones, 'repo')).toBeInstanceOf(PrismaRecomendacionRepository);
    expect(campo(recomendaciones, 'asignaciones')).toBeInstanceOf(AsignacionesEscuela);
  });

  it('las recomendaciones usan el mismo caso de uso del perfil (y la misma identidad)', () => {
    const { perfil, recomendaciones } = crear();
    expect(campo(recomendaciones, 'perfiles')).toBe(perfil);
    expect(campo(recomendaciones, 'identidad')).toBe(campo(perfil, 'identidad'));
  });

  it('registra los casos de uso con sus dependencias y la integración por eventos', () => {
    const [casos, integracion] = progresoProviders as [{ provide: unknown; useFactory: unknown; inject: unknown[] }, unknown];
    expect(casos.provide).toBe(CASOS_USO_PROGRESO);
    expect(casos.useFactory).toBe(crearCasosUsoProgreso);
    expect(casos.inject).toEqual([PrismaService, BUS_EVENTOS, IamFacade, EscuelaFacade, DIAGNOSTICO_INICIAL, FICHAS_LECTURA, AVANCE_LECTURAS, MISION_EN_CURSO]);
    expect(integracion).toBe(IntegracionProgreso);
  });
});
