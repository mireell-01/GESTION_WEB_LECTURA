import { MODULE_METADATA } from '@nestjs/common/constants';
import { describe, expect, it } from 'vitest';

import { EscuelaFacade } from '../../../../src/modules/escuela/application/escuela.facade';
import { EscuelaModule } from '../../../../src/modules/escuela/escuela.module';
import { escuelaProviders } from '../../../../src/modules/escuela/infrastructure/escuela.providers';
import { EscuelaController, InstitucionesDocenteController } from '../../../../src/modules/escuela/interface/http/escuela.controller';
import { FamiliaYEstudianteController } from '../../../../src/modules/escuela/interface/http/familia-y-estudiante.controller';
import { IamModule } from '../../../../src/modules/iam/public-api';

/**
 * Nivel 1 — escuela.module.ts: el módulo depende solo de IAM, publica sus 3 controladores y exporta únicamente su
 * fachada (lo demás queda privado del módulo).
 */
const meta = (clave: string) => Reflect.getMetadata(clave, EscuelaModule);

describe('[Escuela][Menor][Fast] EscuelaModule: dependencias y lo que expone', () => {
  it('importa solo IAM', () => {
    expect(meta(MODULE_METADATA.IMPORTS)).toEqual([IamModule]);
  });

  it('registra sus controladores y sus proveedores', () => {
    expect(meta(MODULE_METADATA.CONTROLLERS)).toEqual([EscuelaController, FamiliaYEstudianteController, InstitucionesDocenteController]);
    expect(meta(MODULE_METADATA.PROVIDERS)).toEqual(escuelaProviders);
  });

  it('exporta únicamente la fachada', () => {
    expect(meta(MODULE_METADATA.EXPORTS)).toEqual([EscuelaFacade]);
  });
});
