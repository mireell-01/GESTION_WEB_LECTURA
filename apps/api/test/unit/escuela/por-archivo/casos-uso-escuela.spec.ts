import { describe, expect, it } from 'vitest';

import { CASOS_USO_ESCUELA } from '../../../../src/modules/escuela/application/casos-uso-escuela';
import { crearCasosUsoEscuela } from '../../../../src/modules/escuela/infrastructure/escuela.providers';
import { IamFacade } from '../../../../src/modules/iam/public-api';
import { BusEventos, CatalogoAsignable, PrismaService } from '../../../../src/modules/shared-kernel/public-api';

/**
 * Nivel 1 — casos-uso-escuela.ts: el catálogo de casos de uso que los controladores reciben por inyección.
 * Si alguien agrega o quita uno, esta prueba lo hace visible.
 */
describe('[Escuela][Menor][Fast] Catálogo de casos de uso de Escuela', () => {
  it('se inyecta con un símbolo propio (no choca con otros módulos)', () => {
    expect(typeof CASOS_USO_ESCUELA).toBe('symbol');
    expect(CASOS_USO_ESCUELA.description).toBe('CASOS_USO_ESCUELA');
  });

  it('el ensamblado entrega exactamente los casos de uso del catálogo', () => {
    const casos = crearCasosUsoEscuela({} as PrismaService, {} as BusEventos, {} as IamFacade, {} as CatalogoAsignable);
    expect(Object.keys(casos).sort()).toEqual(
      [
        'crearAula', 'listarAulas', 'detalleAula', 'matricular', 'generarTarjetas', 'archivarAula', 'retirarEstudiante',
        'crearAsignacion', 'listarAsignaciones', 'cerrarAsignacion', 'catalogoDelAula', 'misionesDelDocente',
        'generarInvitacion', 'canjearInvitacion', 'mensajesDocente', 'mensajes', 'instituciones', 'aulas', 'matriculas',
        'asignaciones', 'facade',
      ].sort(),
    );
  });
});
