import { MiddlewareConsumer, RequestMethod } from '@nestjs/common';
import { MODULE_METADATA } from '@nestjs/common/constants';
import { describe, expect, it, vi } from 'vitest';

import { ContenidoFacade } from '../../../../src/modules/contenido/application/contenido.facade';
import { ContenidoModule } from '../../../../src/modules/contenido/contenido.module';
import { contenidoProviders } from '../../../../src/modules/contenido/infrastructure/contenido.providers';
import { BackofficeLecturasController } from '../../../../src/modules/contenido/interface/http/backoffice-lecturas.controller';
import { BibliotecaController } from '../../../../src/modules/contenido/interface/http/biblioteca.controller';
import { IamModule } from '../../../../src/modules/iam/public-api';

/**
 * Nivel 1 — contenido.module.ts: depende solo de IAM, publica sus 2 controladores, exporta únicamente su fachada, y el
 * archivo subido llega en binario solo a su ruta firmada (RF-023).
 */
const meta = (clave: string) => Reflect.getMetadata(clave, ContenidoModule);

describe('[Contenido][Menor][Fast] ContenidoModule: dependencias y lo que expone', () => {
  it('importa solo IAM', () => {
    expect(meta(MODULE_METADATA.IMPORTS)).toEqual([IamModule]);
  });

  it('registra sus controladores y sus proveedores', () => {
    expect(meta(MODULE_METADATA.CONTROLLERS)).toEqual([BackofficeLecturasController, BibliotecaController]);
    expect(meta(MODULE_METADATA.PROVIDERS)).toEqual(contenidoProviders);
  });

  it('exporta únicamente la fachada', () => {
    expect(meta(MODULE_METADATA.EXPORTS)).toEqual([ContenidoFacade]);
  });

  it('el cuerpo en binario se acepta solo en PUT de la URL firmada del archivo', () => {
    const forRoutes = vi.fn();
    const consumer = { apply: vi.fn(() => ({ forRoutes })) };
    new ContenidoModule().configure(consumer as unknown as MiddlewareConsumer);
    expect(consumer.apply).toHaveBeenCalledWith(expect.any(Function));
    expect(forRoutes).toHaveBeenCalledWith({ path: 'backoffice/recursos/:id/archivo', method: RequestMethod.PUT });
  });
});
