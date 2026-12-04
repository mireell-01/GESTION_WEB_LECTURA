import { MODULE_METADATA } from '@nestjs/common/constants';
import { describe, expect, it } from 'vitest';

import { AdministracionModule } from '../../../../src/modules/administracion/administracion.module';
import { administracionProviders } from '../../../../src/modules/administracion/infrastructure/administracion.providers';
import { AdministracionController } from '../../../../src/modules/administracion/interface/http/administracion.controller';
import { EscuelaModule } from '../../../../src/modules/escuela/public-api';
import { GamificacionModule } from '../../../../src/modules/gamificacion/public-api';
import { IamModule } from '../../../../src/modules/iam/public-api';

/** Nivel 1 — administracion.module.ts: usa IAM, Escuela y Gamificación por su public-api y no exporta nada. */
const meta = (clave: string) => Reflect.getMetadata(clave, AdministracionModule);

describe('[Administracion][Menor][Fast] AdministracionModule: dependencias y lo que expone', () => {
  it('importa IAM, Escuela y Gamificación', () => {
    expect(meta(MODULE_METADATA.IMPORTS)).toEqual([IamModule, EscuelaModule, GamificacionModule]);
  });

  it('registra su controlador y sus proveedores, y no exporta nada', () => {
    expect(meta(MODULE_METADATA.CONTROLLERS)).toEqual([AdministracionController]);
    expect(meta(MODULE_METADATA.PROVIDERS)).toEqual(administracionProviders);
    expect(meta(MODULE_METADATA.EXPORTS)).toBeUndefined();
  });
});
