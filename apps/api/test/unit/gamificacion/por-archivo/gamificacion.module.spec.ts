import { MODULE_METADATA } from '@nestjs/common/constants';
import { describe, expect, it } from 'vitest';

import { GamificacionFacade } from '../../../../src/modules/gamificacion/application/gamificacion.facade';
import { GamificacionModule } from '../../../../src/modules/gamificacion/gamificacion.module';
import { gamificacionProviders } from '../../../../src/modules/gamificacion/infrastructure/gamificacion.providers';
import { PasaporteController } from '../../../../src/modules/gamificacion/interface/http/pasaporte.controller';
import { EscuelaModule } from '../../../../src/modules/escuela/public-api';
import { IamModule } from '../../../../src/modules/iam/public-api';

/** Nivel 1 — gamificacion.module.ts: depende de IAM y Escuela; solo exporta su fachada (para Administración). */
const meta = (clave: string) => Reflect.getMetadata(clave, GamificacionModule);

describe('[Gamificacion][Menor][Fast] GamificacionModule: dependencias y lo que expone', () => {
  it('importa IAM y Escuela', () => {
    expect(meta(MODULE_METADATA.IMPORTS)).toEqual([IamModule, EscuelaModule]);
  });

  it('registra su controlador y proveedores, y exporta solo la fachada', () => {
    expect(meta(MODULE_METADATA.CONTROLLERS)).toEqual([PasaporteController]);
    expect(meta(MODULE_METADATA.PROVIDERS)).toEqual(gamificacionProviders);
    expect(meta(MODULE_METADATA.EXPORTS)).toEqual([GamificacionFacade]);
  });
});
