import { afterEach, describe, expect, it, vi } from 'vitest';

import type { EscuelaFacade } from '../../../../src/modules/escuela/public-api';
import type { IamFacade } from '../../../../src/modules/iam/public-api';
import { CASOS_USO_REPORTING } from '../../../../src/modules/reporting/application/casos-uso-reporting';
import { DetalleEstudianteUseCase } from '../../../../src/modules/reporting/application/use-cases/detalle-estudiante.use-case';
import { PanelAulaUseCase } from '../../../../src/modules/reporting/application/use-cases/panel-aula.use-case';
import { PanelHijoUseCase } from '../../../../src/modules/reporting/application/use-cases/panel-hijo.use-case';
import { PreferenciasFamiliaUseCase } from '../../../../src/modules/reporting/application/use-cases/preferencias-familia.use-case';
import { ReporteAulaUseCase } from '../../../../src/modules/reporting/application/use-cases/reporte-aula.use-case';
import { ResumenFamiliarUseCase } from '../../../../src/modules/reporting/application/use-cases/resumen-familiar.use-case';
import { ResumenSemanalUseCase } from '../../../../src/modules/reporting/application/use-cases/resumen-semanal.use-case';
import { PrismaReportesRepository } from '../../../../src/modules/reporting/infrastructure/persistence/prisma-reportes-repository';
import { crearCasosUsoReporting } from '../../../../src/modules/reporting/infrastructure/reporting.providers';
import type {
  FuenteFichasLectura,
  PrismaService,
  ResolutorHistorialLectura,
  ResolutorLecturasRealizadas,
} from '../../../../src/modules/shared-kernel/public-api';

/** Nivel 1 — casos-uso-reporting.ts: el catálogo del seguimiento docente y familiar que reciben los controladores. */
const crear = () =>
  crearCasosUsoReporting(
    {} as PrismaService,
    {} as EscuelaFacade,
    {} as IamFacade,
    {} as FuenteFichasLectura,
    {} as ResolutorHistorialLectura,
    {} as ResolutorLecturasRealizadas,
  );

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('[Reporting][Menor][Fast] Catálogo de casos de uso de Reporting', () => {
  it('se inyecta con un símbolo propio', () => {
    expect(typeof CASOS_USO_REPORTING).toBe('symbol');
    expect(CASOS_USO_REPORTING.description).toBe('CASOS_USO_REPORTING');
  });

  it('entrega el seguimiento docente, el acompañamiento familiar y el refresco de las vistas', () => {
    vi.stubEnv('JWT_SECRET', 'secreto-de-prueba-que-no-es-el-real');
    const casos = crear();
    expect(Object.keys(casos).sort()).toEqual(['detalle', 'panel', 'panelHijo', 'preferencias', 'reporte', 'resumen', 'resumenFamiliar', 'vistas']);
    expect(casos.panel).toBeInstanceOf(PanelAulaUseCase);
    expect(casos.detalle).toBeInstanceOf(DetalleEstudianteUseCase);
    expect(casos.reporte).toBeInstanceOf(ReporteAulaUseCase);
    expect(casos.resumen).toBeInstanceOf(ResumenSemanalUseCase);
    expect(casos.panelHijo).toBeInstanceOf(PanelHijoUseCase);
    expect(casos.preferencias).toBeInstanceOf(PreferenciasFamiliaUseCase);
    expect(casos.resumenFamiliar).toBeInstanceOf(ResumenFamiliarUseCase);
    expect(casos.vistas).toBeInstanceOf(PrismaReportesRepository);
  });

  it('sin JWT_SECRET no arranca: los enlaces de baja no se firman con una clave vacía', () => {
    vi.stubEnv('JWT_SECRET', '');
    expect(crear).toThrow('Falta el secreto para firmar los enlaces de baja');
  });
});
