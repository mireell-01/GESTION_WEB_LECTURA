import { MODULE_METADATA } from '@nestjs/common/constants';
import { describe, expect, it } from 'vitest';

import { EscuelaModule } from '../../../../src/modules/escuela/public-api';
import { IamModule } from '../../../../src/modules/iam/public-api';
import { reportingProviders } from '../../../../src/modules/reporting/infrastructure/reporting.providers';
import { AcompanamientoFamiliarController } from '../../../../src/modules/reporting/interface/http/acompanamiento-familiar.controller';
import { DesarrolloReportesController } from '../../../../src/modules/reporting/interface/http/desarrollo-reportes.controller';
import { SeguimientoDocenteController } from '../../../../src/modules/reporting/interface/http/seguimiento-docente.controller';
import { ReportingModule } from '../../../../src/modules/reporting/reporting.module';

/** Nivel 1 — reporting.module.ts: depende de IAM y Escuela; Lectura y Contenido le llegan por el shared-kernel. */
const meta = (clave: string) => Reflect.getMetadata(clave, ReportingModule);

describe('[Reporting][Menor][Fast] ReportingModule: dependencias y controladores', () => {
  it('importa IAM y Escuela', () => {
    expect(meta(MODULE_METADATA.IMPORTS)).toEqual([IamModule, EscuelaModule]);
  });

  it('registra el seguimiento docente, el acompañamiento familiar y los trabajos de desarrollo; no exporta nada', () => {
    expect(meta(MODULE_METADATA.CONTROLLERS)).toEqual([SeguimientoDocenteController, AcompanamientoFamiliarController, DesarrolloReportesController]);
    expect(meta(MODULE_METADATA.PROVIDERS)).toEqual(reportingProviders);
    expect(meta(MODULE_METADATA.EXPORTS)).toBeUndefined();
  });
});
