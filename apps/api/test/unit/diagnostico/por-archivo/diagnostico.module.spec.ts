import { MODULE_METADATA } from '@nestjs/common/constants';
import { describe, expect, it } from 'vitest';

import { DiagnosticoModule } from '../../../../src/modules/diagnostico/diagnostico.module';
import { diagnosticoProviders } from '../../../../src/modules/diagnostico/infrastructure/diagnostico.providers';
import { DiagnosticosController, ReevaluacionesController } from '../../../../src/modules/diagnostico/interface/http/diagnosticos.controller';
import { EscuelaModule } from '../../../../src/modules/escuela/public-api';
import { IamModule } from '../../../../src/modules/iam/public-api';

/** Nivel 1 — diagnostico.module.ts: depende de IAM y Escuela; el reto del niño y la reevaluación del docente. */
const meta = (clave: string) => Reflect.getMetadata(clave, DiagnosticoModule);

describe('[Diagnostico][Menor][Fast] DiagnosticoModule: dependencias y controladores', () => {
  it('importa IAM y Escuela', () => {
    expect(meta(MODULE_METADATA.IMPORTS)).toEqual([IamModule, EscuelaModule]);
  });

  it('registra sus dos controladores y proveedores; no exporta nada (Aventura lo consulta por el shared-kernel)', () => {
    expect(meta(MODULE_METADATA.CONTROLLERS)).toEqual([DiagnosticosController, ReevaluacionesController]);
    expect(meta(MODULE_METADATA.PROVIDERS)).toEqual(diagnosticoProviders);
    expect(meta(MODULE_METADATA.EXPORTS)).toBeUndefined();
  });
});
