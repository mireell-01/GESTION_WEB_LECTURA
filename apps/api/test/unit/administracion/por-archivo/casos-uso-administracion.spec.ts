import { describe, expect, it } from 'vitest';

import { CASOS_USO_ADMINISTRACION } from '../../../../src/modules/administracion/application/casos-uso-administracion';
import { RegistrarAuditoriaUseCase } from '../../../../src/modules/administracion/application/use-cases/registrar-auditoria.use-case';
import { AuditoriaUseCase, DocentesAdminUseCase, InstitucionesAdminUseCase, ParametrosGamificacionUseCase } from '../../../../src/modules/administracion/application/use-cases/plataforma.use-cases';
import { crearCasosUsoAdministracion } from '../../../../src/modules/administracion/infrastructure/administracion.providers';
import type { EscuelaFacade } from '../../../../src/modules/escuela/public-api';
import type { GamificacionFacade } from '../../../../src/modules/gamificacion/public-api';
import type { IamFacade } from '../../../../src/modules/iam/public-api';
import type { PrismaService } from '../../../../src/modules/shared-kernel/public-api';

/** Nivel 1 — casos-uso-administracion.ts: el catálogo que recibe el controlador; si alguien agrega o quita uno, se nota. */
const crear = () => crearCasosUsoAdministracion({} as PrismaService, {} as IamFacade, {} as EscuelaFacade, {} as GamificacionFacade);

describe('[Administracion][Menor][Fast] Catálogo de casos de uso de Administración', () => {
  it('se inyecta con un símbolo propio', () => {
    expect(typeof CASOS_USO_ADMINISTRACION).toBe('symbol');
    expect(CASOS_USO_ADMINISTRACION.description).toBe('CASOS_USO_ADMINISTRACION');
  });

  it('el ensamblado entrega exactamente docentes, instituciones, parámetros y auditoría (consultar y registrar)', () => {
    const casos = crear();
    expect(Object.keys(casos).sort()).toEqual(['auditoria', 'docentes', 'instituciones', 'parametros', 'registrarAuditoria']);
    expect(casos.docentes).toBeInstanceOf(DocentesAdminUseCase);
    expect(casos.instituciones).toBeInstanceOf(InstitucionesAdminUseCase);
    expect(casos.parametros).toBeInstanceOf(ParametrosGamificacionUseCase);
    expect(casos.auditoria).toBeInstanceOf(AuditoriaUseCase);
    expect(casos.registrarAuditoria).toBeInstanceOf(RegistrarAuditoriaUseCase);
  });
});
