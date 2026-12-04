import { describe, expect, it } from 'vitest';

import { EscuelaFacade } from '../../../../src/modules/escuela/public-api';
import { IamFacade } from '../../../../src/modules/iam/public-api';
import { CASOS_USO_REPORTING } from '../../../../src/modules/reporting/application/casos-uso-reporting';
import { crearCasosUsoReporting, reportingProviders } from '../../../../src/modules/reporting/infrastructure/reporting.providers';
import { TrabajosReporting } from '../../../../src/modules/reporting/infrastructure/trabajos-reporting';
import {
  FICHAS_LECTURA,
  HISTORIAL_LECTURA,
  LECTURAS_REALIZADAS,
  PrismaService,
} from '../../../../src/modules/shared-kernel/public-api';

/**
 * Nivel 1 — reporting.providers.ts: el composition root de Reporting. Une los casos de uso con PostgreSQL, con Escuela e
 * IAM por sus fachadas y con Lectura y Contenido por el shared-kernel; registra los trabajos (vistas y resúmenes).
 */
type ConProvide = { provide: unknown; useFactory?: unknown; inject?: unknown[] };

describe('[Reporting][Menor][Fast] Ensamblado del módulo Reporting', () => {
  it('registra los casos de uso y los trabajos programados', () => {
    const tokens = reportingProviders.map((p) => (typeof p === 'function' ? p : (p as ConProvide).provide));
    expect(tokens).toEqual([CASOS_USO_REPORTING, TrabajosReporting]);
  });

  it('los casos de uso reciben PostgreSQL, Escuela, IAM y lo que publica Lectura', () => {
    expect(reportingProviders[0]).toMatchObject({
      useFactory: crearCasosUsoReporting,
      inject: [PrismaService, EscuelaFacade, IamFacade, FICHAS_LECTURA, HISTORIAL_LECTURA, LECTURAS_REALIZADAS],
    });
  });
});
