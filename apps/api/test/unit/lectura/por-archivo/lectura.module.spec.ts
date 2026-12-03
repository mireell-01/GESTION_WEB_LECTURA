import { MODULE_METADATA } from '@nestjs/common/constants';
import { describe, expect, it } from 'vitest';

import { lecturaProviders } from '../../../../src/modules/lectura/infrastructure/lectura.providers';
import { RespuestasAbiertasController, SesionesLecturaController, ValoracionesController } from '../../../../src/modules/lectura/interface/http/sesiones-lectura.controller';
import { LecturaModule } from '../../../../src/modules/lectura/lectura.module';
import { ContenidoModule } from '../../../../src/modules/contenido/public-api';
import { EscuelaModule } from '../../../../src/modules/escuela/public-api';
import { IamModule } from '../../../../src/modules/iam/public-api';

/** Nivel 1 — lectura.module.ts: depende de IAM, Escuela y Contenido; la sesión del niño y la revisión docente. */
const meta = (clave: string) => Reflect.getMetadata(clave, LecturaModule);

describe('[Lectura][Menor][Fast] LecturaModule: dependencias y controladores', () => {
  it('importa IAM, Escuela y Contenido', () => {
    expect(meta(MODULE_METADATA.IMPORTS)).toEqual([IamModule, EscuelaModule, ContenidoModule]);
  });

  it('registra sus tres controladores y proveedores; no exporta nada (los demás lo consultan por el shared-kernel)', () => {
    expect(meta(MODULE_METADATA.CONTROLLERS)).toEqual([SesionesLecturaController, RespuestasAbiertasController, ValoracionesController]);
    expect(meta(MODULE_METADATA.PROVIDERS)).toEqual(lecturaProviders);
    expect(meta(MODULE_METADATA.EXPORTS)).toBeUndefined();
  });
});
