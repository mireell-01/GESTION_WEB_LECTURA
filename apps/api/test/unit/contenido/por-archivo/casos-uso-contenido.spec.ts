import { afterEach, describe, expect, it, vi } from 'vitest';

import { CASOS_USO_CONTENIDO } from '../../../../src/modules/contenido/application/casos-uso-contenido';
import { crearCasosUsoContenido } from '../../../../src/modules/contenido/infrastructure/contenido.providers';
import { IamFacade } from '../../../../src/modules/iam/public-api';
import { BusEventos, PrismaService, ResolutorNivelLector } from '../../../../src/modules/shared-kernel/public-api';

/**
 * Nivel 1 — casos-uso-contenido.ts: el catálogo de casos de uso que los controladores reciben por inyección.
 * Si alguien agrega o quita uno, esta prueba lo hace visible.
 */
afterEach(() => {
  vi.unstubAllEnvs();
});

describe('[Contenido][Menor][Fast] Catálogo de casos de uso de Contenido', () => {
  it('se inyecta con un símbolo propio (no choca con otros módulos)', () => {
    expect(typeof CASOS_USO_CONTENIDO).toBe('symbol');
    expect(CASOS_USO_CONTENIDO.description).toBe('CASOS_USO_CONTENIDO');
  });

  it('el ensamblado entrega exactamente los casos de uso del catálogo', () => {
    vi.stubEnv('JWT_SECRET', 'secreto-de-pruebas-con-mas-de-32-caracteres!!');
    const casos = crearCasosUsoContenido({} as PrismaService, {} as BusEventos, {} as IamFacade, {} as ResolutorNivelLector);
    expect(Object.keys(casos).sort()).toEqual(['autoria', 'biblioteca', 'facade', 'publicacion', 'recursos']);
  });
});
