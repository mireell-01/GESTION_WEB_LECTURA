import { MODULE_METADATA } from '@nestjs/common/constants';
import { APP_GUARD } from '@nestjs/core';
import { describe, expect, it } from 'vitest';

import { IamFacade } from '../../../../src/modules/iam/application/iam.facade';
import { IamModule } from '../../../../src/modules/iam/iam.module';
import { iamProviders } from '../../../../src/modules/iam/infrastructure/iam.providers';
import { AccesoEstudianteController } from '../../../../src/modules/iam/interface/http/acceso-estudiante.controller';
import { AuthController } from '../../../../src/modules/iam/interface/http/auth.controller';
import { EstudiantesController } from '../../../../src/modules/iam/interface/http/estudiantes.controller';
import { DesarrolloController, ExportacionesController } from '../../../../src/modules/iam/interface/http/exportaciones.controller';
import { GoogleController, GoogleSimuladoController } from '../../../../src/modules/iam/interface/http/google.controller';
import { AutenticacionGuard, RolesGuard } from '../../../../src/modules/iam/interface/http/guards';
import { LimiteTasaGuard } from '../../../../src/modules/shared-kernel/public-api';

/**
 * Nivel 1 — iam.module.ts: IAM no depende de otros módulos, publica sus controladores, exporta solo su fachada y
 * registra para TODA la API los tres guardias, en este orden: límite de intentos (RNF-019), sesión obligatoria salvo
 * @Publico() y roles. Si alguien quitara uno, cualquier ruta quedaría abierta.
 */
const meta = (clave: string) => Reflect.getMetadata(clave, IamModule);

describe('[IAM][Core][Fast] IamModule: lo que registra y lo que expone', () => {
  it('no importa otros módulos (es la base de la que dependen los demás)', () => {
    expect(meta(MODULE_METADATA.IMPORTS)).toBeUndefined();
  });

  it('publica sus controladores', () => {
    expect(meta(MODULE_METADATA.CONTROLLERS)).toEqual([
      AuthController, GoogleController, EstudiantesController, AccesoEstudianteController, ExportacionesController, DesarrolloController, GoogleSimuladoController,
    ]);
  });

  it('los guardias globales van en orden: límite de intentos, sesión y roles', () => {
    const proveedores = meta(MODULE_METADATA.PROVIDERS) as unknown[];
    expect(proveedores.slice(0, iamProviders.length)).toEqual(iamProviders);
    expect(proveedores.slice(iamProviders.length)).toEqual([
      { provide: APP_GUARD, useClass: LimiteTasaGuard },
      { provide: APP_GUARD, useClass: AutenticacionGuard },
      { provide: APP_GUARD, useClass: RolesGuard },
    ]);
  });

  it('exporta únicamente la fachada', () => {
    expect(meta(MODULE_METADATA.EXPORTS)).toEqual([IamFacade]);
  });
});
