import { describe, expect, expectTypeOf, it, vi } from 'vitest';

import type { GestionCuentas, GestionEscuela, GestionGamificacion } from '../../../../src/modules/administracion/application/ports/plataforma.ports';
import { GestionCuentasIam, GestionEscuelaFacade, GestionGamificacionFacade } from '../../../../src/modules/administracion/infrastructure/anticorrupcion';
import type { EscuelaFacade } from '../../../../src/modules/escuela/public-api';
import type { GamificacionFacade } from '../../../../src/modules/gamificacion/public-api';
import type { DocenteAdministrado, IamFacade } from '../../../../src/modules/iam/public-api';
import { CuentasFalsas, EscuelaFalsa, GamificacionFalsa } from '../dobles';

/**
 * Nivel 1 — ports/plataforma.ports.ts: los tres puertos con los que Administración habla con IAM, Escuela y
 * Gamificación. Los cumplen los adaptadores reales (anticorrupción, que solo traducen nombres) y los dobles de prueba.
 */
const DOCENTE: DocenteAdministrado = { id: 'doc-1', nombre: 'Rosa', email: 'rosa@ejemplo.pe', estado: 'ACTIVA', creadoEn: '2026-11-01T00:00:00.000Z' };

describe('[Administracion][Menor][Fast] Puertos hacia IAM, Escuela y Gamificación', () => {
  it('los adaptadores reales y los dobles cumplen los tres puertos', () => {
    expectTypeOf<GestionCuentasIam>().toMatchTypeOf<GestionCuentas>();
    expectTypeOf<GestionEscuelaFacade>().toMatchTypeOf<GestionEscuela>();
    expectTypeOf<GestionGamificacionFacade>().toMatchTypeOf<GestionGamificacion>();
    expectTypeOf<CuentasFalsas>().toMatchTypeOf<GestionCuentas>();
    expectTypeOf<EscuelaFalsa>().toMatchTypeOf<GestionEscuela>();
    expectTypeOf<GamificacionFalsa>().toMatchTypeOf<GestionGamificacion>();
  });

  it('cuentas: cada operación pasa a IAM con quién la hizo; los actores llegan como mapa id → nombre y rol', async () => {
    const iam = {
      listarDocentes: vi.fn(async () => [DOCENTE]),
      docenteAdministrado: vi.fn(async () => DOCENTE),
      darDeAltaDocente: vi.fn(async () => DOCENTE),
      suspenderDocente: vi.fn(async () => ({ ...DOCENTE, estado: 'SUSPENDIDA' })),
      reactivarDocente: vi.fn(async () => DOCENTE),
      resumenCuentas: vi.fn(async () => [{ id: 'doc-1', nombre: 'Rosa', rol: 'DOCENTE', email: 'rosa@ejemplo.pe' }]),
    };
    const cuentas = new GestionCuentasIam(iam as unknown as IamFacade);
    expect(await cuentas.listarDocentes({ estado: 'ACTIVA' })).toEqual([DOCENTE]);
    expect(iam.listarDocentes).toHaveBeenCalledWith({ estado: 'ACTIVA' });
    await cuentas.docente('doc-1');
    expect(iam.docenteAdministrado).toHaveBeenCalledWith('doc-1');
    await cuentas.darDeAltaDocente({ nombre: 'Rosa', email: 'rosa@ejemplo.pe', adminId: 'adm' });
    expect(iam.darDeAltaDocente).toHaveBeenCalledWith({ nombre: 'Rosa', email: 'rosa@ejemplo.pe', adminId: 'adm' });
    expect((await cuentas.suspenderDocente('doc-1', 'adm')).estado).toBe('SUSPENDIDA');
    expect(iam.suspenderDocente).toHaveBeenCalledWith('doc-1', 'adm');
    await cuentas.reactivarDocente('doc-1', 'adm');
    expect(iam.reactivarDocente).toHaveBeenCalledWith('doc-1', 'adm');
    expect(await cuentas.actores(['doc-1'])).toEqual(new Map([['doc-1', { nombre: 'Rosa', rol: 'DOCENTE' }]]));
  });

  it('escuela: instituciones y aulas de cada docente', async () => {
    const aulas = new Map([['doc-1', { aulas: 2, estudiantes: 30 }]]);
    const escuela = {
      listarInstituciones: vi.fn(async () => []),
      crearInstitucion: vi.fn(async () => ({ id: 'inst-1' })),
      cambiarEstadoInstitucion: vi.fn(async () => ({ id: 'inst-1', estado: 'SUSPENDIDA' })),
      aulasDeDocentes: vi.fn(async () => aulas),
    };
    const gestion = new GestionEscuelaFacade(escuela as unknown as EscuelaFacade);
    expect(await gestion.listarInstituciones()).toEqual([]);
    await gestion.crearInstitucion({ nombre: 'IE 38001', codigoModular: '1234567', region: 'Ayacucho', adminId: 'adm' });
    expect(escuela.crearInstitucion).toHaveBeenCalledWith({ nombre: 'IE 38001', codigoModular: '1234567', region: 'Ayacucho', adminId: 'adm' });
    await gestion.cambiarEstadoInstitucion('inst-1', 'SUSPENDIDA', 'adm');
    expect(escuela.cambiarEstadoInstitucion).toHaveBeenCalledWith('inst-1', 'SUSPENDIDA', 'adm');
    expect(await gestion.aulasDeDocentes(['doc-1'])).toBe(aulas);
  });

  it('gamificación: parámetros vigentes, historial y publicar con quién lo hizo', async () => {
    const gamificacion = {
      parametrosVigentes: vi.fn(async () => ({ version: 3 })),
      historialParametros: vi.fn(async () => [{ version: 3 }]),
      publicarParametros: vi.fn(async () => ({ version: 4 })),
    };
    const gestion = new GestionGamificacionFacade(gamificacion as unknown as GamificacionFacade);
    expect(await gestion.vigentes()).toEqual({ version: 3 });
    expect(await gestion.historial()).toEqual([{ version: 3 }]);
    expect(await gestion.publicar({ puntos: {} }, 'adm')).toEqual({ version: 4 });
    expect(gamificacion.publicarParametros).toHaveBeenCalledWith({ puntos: {} }, 'adm');
  });
});
