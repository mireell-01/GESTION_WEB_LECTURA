import { describe, expect, it } from 'vitest';

import { CASOS_USO_DIAGNOSTICO } from '../../../../src/modules/diagnostico/application/casos-uso-diagnostico';
import { ReevaluacionesUseCase } from '../../../../src/modules/diagnostico/application/use-cases/reevaluaciones.use-case';
import { RetoUseCase } from '../../../../src/modules/diagnostico/application/use-cases/reto.use-case';
import { crearCasosUsoDiagnostico } from '../../../../src/modules/diagnostico/infrastructure/diagnostico.providers';
import type { EscuelaFacade } from '../../../../src/modules/escuela/public-api';
import type { IamFacade } from '../../../../src/modules/iam/public-api';
import type { BusEventos, PrismaService } from '../../../../src/modules/shared-kernel/public-api';

/** Nivel 1 — casos-uso-diagnostico.ts: el catálogo que reciben los dos controladores. */
describe('[Diagnostico][Menor][Fast] Catálogo de casos de uso del Diagnóstico', () => {
  it('se inyecta con un símbolo propio', () => {
    expect(typeof CASOS_USO_DIAGNOSTICO).toBe('symbol');
    expect(CASOS_USO_DIAGNOSTICO.description).toBe('CASOS_USO_DIAGNOSTICO');
  });

  it('el ensamblado entrega el reto del niño y las reevaluaciones del docente', () => {
    const casos = crearCasosUsoDiagnostico({} as PrismaService, {} as BusEventos, {} as IamFacade, {} as EscuelaFacade);
    expect(Object.keys(casos).sort()).toEqual(['reevaluaciones', 'reto']);
    expect(casos.reto).toBeInstanceOf(RetoUseCase);
    expect(casos.reevaluaciones).toBeInstanceOf(ReevaluacionesUseCase);
  });
});
