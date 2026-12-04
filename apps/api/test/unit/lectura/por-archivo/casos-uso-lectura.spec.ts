import { describe, expect, it } from 'vitest';

import { CASOS_USO_LECTURA } from '../../../../src/modules/lectura/application/casos-uso-lectura';
import { AsistenciaLecturaUseCase } from '../../../../src/modules/lectura/application/use-cases/asistencia.use-case';
import { HistorialUseCase } from '../../../../src/modules/lectura/application/use-cases/historial.use-case';
import { RevisionUseCase } from '../../../../src/modules/lectura/application/use-cases/revision.use-case';
import { SesionesUseCase } from '../../../../src/modules/lectura/application/use-cases/sesiones.use-case';
import { crearCasosUsoLectura } from '../../../../src/modules/lectura/infrastructure/lectura.providers';
import type { ContenidoFacade } from '../../../../src/modules/contenido/public-api';
import type { EscuelaFacade } from '../../../../src/modules/escuela/public-api';
import type { IamFacade } from '../../../../src/modules/iam/public-api';
import type { BusEventos, PrismaService } from '../../../../src/modules/shared-kernel/public-api';

/** Nivel 1 — casos-uso-lectura.ts: el catálogo que reciben los controladores y los registros de integración. */
describe('[Lectura][Menor][Fast] Catálogo de casos de uso de Lectura', () => {
  it('se inyecta con un símbolo propio', () => {
    expect(typeof CASOS_USO_LECTURA).toBe('symbol');
    expect(CASOS_USO_LECTURA.description).toBe('CASOS_USO_LECTURA');
  });

  it('el ensamblado entrega sesiones, revisión, historial y asistencia', () => {
    const casos = crearCasosUsoLectura({} as PrismaService, {} as BusEventos, {} as IamFacade, {} as EscuelaFacade, {} as ContenidoFacade);
    expect(Object.keys(casos).sort()).toEqual(['asistencia', 'historial', 'revision', 'sesiones']);
    expect(casos.sesiones).toBeInstanceOf(SesionesUseCase);
    expect(casos.revision).toBeInstanceOf(RevisionUseCase);
    expect(casos.historial).toBeInstanceOf(HistorialUseCase);
    expect(casos.asistencia).toBeInstanceOf(AsistenciaLecturaUseCase);
  });
});
