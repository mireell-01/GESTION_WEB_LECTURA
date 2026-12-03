import { describe, expect, it } from 'vitest';

import { CASOS_USO_GAMIFICACION } from '../../../../src/modules/gamificacion/application/casos-uso-gamificacion';
import { GamificacionFacade } from '../../../../src/modules/gamificacion/application/gamificacion.facade';
import { AparienciaUseCase } from '../../../../src/modules/gamificacion/application/use-cases/apariencia.use-case';
import { CopaLectoraUseCase } from '../../../../src/modules/gamificacion/application/use-cases/copa-lectora.use-case';
import { LogrosUseCase } from '../../../../src/modules/gamificacion/application/use-cases/logros.use-case';
import { PasaporteUseCase } from '../../../../src/modules/gamificacion/application/use-cases/pasaporte.use-case';
import { crearCasosUsoGamificacion } from '../../../../src/modules/gamificacion/infrastructure/gamificacion.providers';
import type { EscuelaFacade } from '../../../../src/modules/escuela/public-api';
import type { IamFacade } from '../../../../src/modules/iam/public-api';
import type {
  BusEventos,
  FuenteFichasLectura,
  PrismaService,
  ResolutorAvanceLecturas,
  ResolutorLecturasRealizadas,
  ResolutorMaestria,
  ResolutorMundosCompletados,
} from '../../../../src/modules/shared-kernel/public-api';

/** Nivel 1 — casos-uso-gamificacion.ts: el catálogo que reciben el controlador y las suscripciones. */
const crearConFalsos = (prisma = {} as PrismaService, iam = {} as IamFacade, escuela = {} as EscuelaFacade, bus = {} as BusEventos) =>
  crearCasosUsoGamificacion(
    prisma, bus, iam, {} as ResolutorMaestria, {} as FuenteFichasLectura, {} as ResolutorAvanceLecturas,
    {} as ResolutorLecturasRealizadas, {} as ResolutorMundosCompletados, escuela,
  );

describe('[Gamificacion][Menor][Fast] Catálogo de casos de uso de Gamificación', () => {
  it('se inyecta con un símbolo propio', () => {
    expect(typeof CASOS_USO_GAMIFICACION).toBe('symbol');
    expect(CASOS_USO_GAMIFICACION.description).toBe('CASOS_USO_GAMIFICACION');
  });

  it('el ensamblado entrega logros, pasaporte, apariencia, Copa y la fachada', () => {
    const casos = crearConFalsos();
    expect(Object.keys(casos).sort()).toEqual(['apariencia', 'copa', 'facade', 'logros', 'pasaporte']);
    expect(casos.logros).toBeInstanceOf(LogrosUseCase);
    expect(casos.pasaporte).toBeInstanceOf(PasaporteUseCase);
    expect(casos.apariencia).toBeInstanceOf(AparienciaUseCase);
    expect(casos.copa).toBeInstanceOf(CopaLectoraUseCase);
    expect(casos.facade).toBeInstanceOf(GamificacionFacade);
  });
});
