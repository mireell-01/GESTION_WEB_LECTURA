import { join, resolve } from 'node:path';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { CASOS_USO_CONTENIDO, CasosUsoContenido } from '../../../../src/modules/contenido/application/casos-uso-contenido';
import { ContenidoFacade } from '../../../../src/modules/contenido/application/contenido.facade';
import { AutoriaUseCase } from '../../../../src/modules/contenido/application/use-cases/autoria.use-case';
import { BibliotecaUseCase } from '../../../../src/modules/contenido/application/use-cases/biblioteca.use-case';
import { PublicacionUseCase } from '../../../../src/modules/contenido/application/use-cases/publicacion.use-case';
import { RecursosUseCase } from '../../../../src/modules/contenido/application/use-cases/recursos.use-case';
import { CatalogoLecturas } from '../../../../src/modules/contenido/infrastructure/catalogo-lecturas';
import { contenidoProviders, crearCasosUsoContenido } from '../../../../src/modules/contenido/infrastructure/contenido.providers';
import { IamFacade } from '../../../../src/modules/iam/public-api';
import { BUS_EVENTOS, BusEventos, NIVEL_LECTOR, PrismaService, ResolutorNivelLector } from '../../../../src/modules/shared-kernel/public-api';

/**
 * Nivel 1 — contenido.providers.ts: el ensamblado de Contenido (composition root). Sin un secreto largo no se firman
 * subidas (la API no arranca con uno débil); la carpeta de archivos sale de ALMACEN_DIR.
 */
const SECRETO = 'secreto-de-pruebas-con-mas-de-32-caracteres!!';
const crear = () => crearCasosUsoContenido({} as PrismaService, {} as BusEventos, {} as IamFacade, {} as ResolutorNivelLector);
const carpetaDe = (casos: CasosUsoContenido) => (casos.recursos as unknown as { almacen: { base: string } }).almacen.base;

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('[Contenido][Menor][Fast] Ensamblado del módulo Contenido', () => {
  it('crea cada caso de uso y la fachada sin tocar la base al arrancar', () => {
    vi.stubEnv('JWT_SECRET', SECRETO);
    const casos = crear();
    expect(casos.autoria).toBeInstanceOf(AutoriaUseCase);
    expect(casos.publicacion).toBeInstanceOf(PublicacionUseCase);
    expect(casos.recursos).toBeInstanceOf(RecursosUseCase);
    expect(casos.biblioteca).toBeInstanceOf(BibliotecaUseCase);
    expect(casos.facade).toBeInstanceOf(ContenidoFacade);
  });

  it('sin JWT_SECRET (o con uno corto) no arranca: las subidas no se firmarían de forma segura', () => {
    vi.stubEnv('JWT_SECRET', '');
    expect(crear).toThrow(/32/);
    vi.stubEnv('JWT_SECRET', 'corto');
    expect(crear).toThrow(/32/);
  });

  it('guarda los archivos en ALMACEN_DIR; si no se define, en ./almacen', () => {
    vi.stubEnv('JWT_SECRET', SECRETO);
    vi.stubEnv('ALMACEN_DIR', join('datos', 'archivos'));
    expect(carpetaDe(crear())).toBe(resolve('datos', 'archivos'));
    vi.stubEnv('ALMACEN_DIR', undefined as unknown as string);
    expect(carpetaDe(crear())).toBe(resolve(process.cwd(), 'almacen'));
  });

  it('registra los casos de uso, el catálogo y la fachada en NestJS', () => {
    const tokens = contenidoProviders.map((p) => (typeof p === 'function' ? p : (p as { provide: unknown }).provide));
    expect(tokens).toEqual([CASOS_USO_CONTENIDO, CatalogoLecturas, ContenidoFacade]);
    const casos = contenidoProviders[0] as { inject: unknown[] };
    expect(casos.inject).toEqual([PrismaService, BUS_EVENTOS, IamFacade, NIVEL_LECTOR]);
  });

  it('la fachada que se inyecta es la misma del ensamblado', () => {
    const proveedor = contenidoProviders[2] as { useFactory: (c: CasosUsoContenido) => ContenidoFacade; inject: unknown[] };
    const facade = new ContenidoFacade({} as never);
    expect(proveedor.useFactory({ facade } as CasosUsoContenido)).toBe(facade);
    expect(proveedor.inject).toEqual([CASOS_USO_CONTENIDO]);
  });
});
