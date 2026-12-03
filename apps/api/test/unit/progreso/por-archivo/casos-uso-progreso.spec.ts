import { describe, expect, it } from 'vitest';

import type { EscuelaFacade } from '../../../../src/modules/escuela/public-api';
import type { IamFacade } from '../../../../src/modules/iam/public-api';
import { CASOS_USO_PROGRESO } from '../../../../src/modules/progreso/application/casos-uso-progreso';
import { crearCasosUsoProgreso } from '../../../../src/modules/progreso/infrastructure/progreso.providers';
import type {
  BusEventos,
  FuenteFichasLectura,
  PrismaService,
  ResolutorAvanceLecturas,
  ResolutorDiagnosticoInicial,
  ResolutorMisionEnCurso,
} from '../../../../src/modules/shared-kernel/public-api';

/** Nivel 1 — casos-uso-progreso.ts: el catálogo que recibe el controlador; si alguien agrega o quita uno, se nota. */
const crear = () =>
  crearCasosUsoProgreso(
    {} as PrismaService, {} as BusEventos, {} as IamFacade, {} as EscuelaFacade,
    {} as ResolutorDiagnosticoInicial, {} as FuenteFichasLectura, {} as ResolutorAvanceLecturas, {} as ResolutorMisionEnCurso,
  );

describe('[Progreso][Menor][Fast] Catálogo de casos de uso de Progreso', () => {
  it('se inyecta con un símbolo propio', () => {
    expect(typeof CASOS_USO_PROGRESO).toBe('symbol');
    expect(CASOS_USO_PROGRESO.description).toBe('CASOS_USO_PROGRESO');
  });

  it('el ensamblado entrega exactamente el perfil y las recomendaciones', () => {
    expect(Object.keys(crear()).sort()).toEqual(['perfil', 'recomendaciones']);
  });
});
