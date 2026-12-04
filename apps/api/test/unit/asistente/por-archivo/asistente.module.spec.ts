import { MODULE_METADATA } from '@nestjs/common/constants';
import { describe, expect, it } from 'vitest';

import { AsistenteModule } from '../../../../src/modules/asistente/asistente.module';
import { asistenteProviders } from '../../../../src/modules/asistente/infrastructure/asistente.providers';
import {
  ActivacionAsistenteController,
  AsistenteLecturaController,
  BorradorRetroalimentacionController,
} from '../../../../src/modules/asistente/interface/http/asistente.controller';
import { EscuelaModule } from '../../../../src/modules/escuela/public-api';
import { IamModule } from '../../../../src/modules/iam/public-api';

/** Nivel 1 — asistente.module.ts: depende de IAM y Escuela; Lectura le llega por el shared-kernel. */
const meta = (clave: string) => Reflect.getMetadata(clave, AsistenteModule);

describe('[Asistente][Menor][Fast] AsistenteModule: dependencias y controladores', () => {
  it('importa IAM y Escuela', () => {
    expect(meta(MODULE_METADATA.IMPORTS)).toEqual([IamModule, EscuelaModule]);
  });

  it('registra la conversación, la activación y el borrador; no exporta nada', () => {
    expect(meta(MODULE_METADATA.CONTROLLERS)).toEqual([AsistenteLecturaController, ActivacionAsistenteController, BorradorRetroalimentacionController]);
    expect(meta(MODULE_METADATA.PROVIDERS)).toEqual(asistenteProviders);
    expect(meta(MODULE_METADATA.EXPORTS)).toBeUndefined();
  });
});
