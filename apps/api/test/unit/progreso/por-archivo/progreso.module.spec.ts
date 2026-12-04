import { MODULE_METADATA } from '@nestjs/common/constants';
import { describe, expect, it } from 'vitest';

import { EscuelaModule } from '../../../../src/modules/escuela/public-api';
import { IamModule } from '../../../../src/modules/iam/public-api';
import { progresoProviders } from '../../../../src/modules/progreso/infrastructure/progreso.providers';
import { PerfilLectorController } from '../../../../src/modules/progreso/interface/http/perfil-lector.controller';
import { ProgresoModule } from '../../../../src/modules/progreso/progreso.module';

/** Nivel 1 — progreso.module.ts: depende de IAM y Escuela, publica su controlador y no exporta nada (se integra por eventos). */
const meta = (clave: string) => Reflect.getMetadata(clave, ProgresoModule);

describe('[Progreso][Menor][Fast] ProgresoModule: dependencias y lo que expone', () => {
  it('importa IAM y Escuela', () => {
    expect(meta(MODULE_METADATA.IMPORTS)).toEqual([IamModule, EscuelaModule]);
  });

  it('registra su controlador y sus proveedores, y no exporta nada', () => {
    expect(meta(MODULE_METADATA.CONTROLLERS)).toEqual([PerfilLectorController]);
    expect(meta(MODULE_METADATA.PROVIDERS)).toEqual(progresoProviders);
    expect(meta(MODULE_METADATA.EXPORTS)).toBeUndefined();
  });
});
