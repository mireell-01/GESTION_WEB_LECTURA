import { MODULE_METADATA } from '@nestjs/common/constants';
import { describe, expect, it } from 'vitest';

import { AventuraModule } from '../../../../src/modules/aventura/aventura.module';
import { aventuraProviders } from '../../../../src/modules/aventura/infrastructure/aventura.providers';
import { AventuraController } from '../../../../src/modules/aventura/interface/http/aventura.controller';
import { BackofficeMisionesController } from '../../../../src/modules/aventura/interface/http/backoffice-misiones.controller';
import { IamModule } from '../../../../src/modules/iam/public-api';

/** Nivel 1 — aventura.module.ts: depende solo de IAM; publica el mapa del niño y el backoffice de misiones. */
const meta = (clave: string) => Reflect.getMetadata(clave, AventuraModule);

describe('[Aventura][Menor][Fast] AventuraModule: dependencias y controladores', () => {
  it('importa solo IAM', () => {
    expect(meta(MODULE_METADATA.IMPORTS)).toEqual([IamModule]);
  });

  it('registra el controlador del niño y el del backoffice, con sus proveedores; no exporta nada', () => {
    expect(meta(MODULE_METADATA.CONTROLLERS)).toEqual([AventuraController, BackofficeMisionesController]);
    expect(meta(MODULE_METADATA.PROVIDERS)).toEqual(aventuraProviders);
    expect(meta(MODULE_METADATA.EXPORTS)).toBeUndefined();
  });
});
