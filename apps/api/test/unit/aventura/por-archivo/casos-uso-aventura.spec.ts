import { describe, expect, it } from 'vitest';

import { CASOS_USO_AVENTURA } from '../../../../src/modules/aventura/application/casos-uso-aventura';
import { MapaUseCase } from '../../../../src/modules/aventura/application/use-cases/mapa.use-case';
import { MisionesBackofficeUseCase } from '../../../../src/modules/aventura/application/use-cases/misiones-backoffice.use-case';
import { ProgresoUseCase } from '../../../../src/modules/aventura/application/use-cases/progreso.use-case';
import { crearCasosUsoAventura } from '../../../../src/modules/aventura/infrastructure/aventura.providers';
import type { IamFacade } from '../../../../src/modules/iam/public-api';
import type {
  BusEventos,
  FuenteFichasLectura,
  PrismaService,
  ResolutorAvanceLecturas,
  ResolutorDiagnosticoInicial,
  ResolutorMaestria,
} from '../../../../src/modules/shared-kernel/public-api';

/** Nivel 1 — casos-uso-aventura.ts: el catálogo que reciben los controladores, las suscripciones y los registros. */
describe('[Aventura][Menor][Fast] Catálogo de casos de uso de Aventura', () => {
  it('se inyecta con un símbolo propio', () => {
    expect(typeof CASOS_USO_AVENTURA).toBe('symbol');
    expect(CASOS_USO_AVENTURA.description).toBe('CASOS_USO_AVENTURA');
  });

  it('el ensamblado entrega mapa, progreso y misiones', () => {
    const casos = crearCasosUsoAventura(
      {} as PrismaService, {} as BusEventos, {} as IamFacade, {} as ResolutorDiagnosticoInicial,
      {} as ResolutorMaestria, {} as ResolutorAvanceLecturas, {} as FuenteFichasLectura,
    );
    expect(Object.keys(casos).sort()).toEqual(['mapa', 'misiones', 'progreso']);
    expect(casos.mapa).toBeInstanceOf(MapaUseCase);
    expect(casos.progreso).toBeInstanceOf(ProgresoUseCase);
    expect(casos.misiones).toBeInstanceOf(MisionesBackofficeUseCase);
  });
});
