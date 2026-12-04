import { describe, expect, it, vi } from 'vitest';

import { CASOS_USO_GAMIFICACION, CasosUsoGamificacion } from '../../../../src/modules/gamificacion/application/casos-uso-gamificacion';
import { GamificacionFacade } from '../../../../src/modules/gamificacion/application/gamificacion.facade';
import { crearCasosUsoGamificacion, gamificacionProviders } from '../../../../src/modules/gamificacion/infrastructure/gamificacion.providers';
import { IntegracionGamificacion } from '../../../../src/modules/gamificacion/infrastructure/integracion-gamificacion';
import { EscuelaFacade } from '../../../../src/modules/escuela/public-api';
import { IamFacade } from '../../../../src/modules/iam/public-api';
import {
  AVANCE_LECTURAS,
  BUS_EVENTOS,
  BusEventos,
  FICHAS_LECTURA,
  FuenteFichasLectura,
  LECTURAS_REALIZADAS,
  MAESTRIA_LECTOR,
  MUNDOS_COMPLETADOS,
  PrismaService,
  ResolutorAvanceLecturas,
  ResolutorLecturasRealizadas,
  ResolutorMaestria,
  ResolutorMundosCompletados,
} from '../../../../src/modules/shared-kernel/public-api';

/**
 * Nivel 1 — gamificacion.providers.ts: el composition root. Une los casos de uso con PostgreSQL, IAM (solo niños
 * activos), Escuela (el aula activa, siempre la misma) y las fuentes de lectura; expone la fachada para Administración.
 */
type ConProvide = { provide: unknown; useFactory: (...a: unknown[]) => unknown; inject: unknown[] };
const proveedor = (token: unknown) => gamificacionProviders.find((p) => typeof p !== 'function' && (p as ConProvide).provide === token) as ConProvide;

function crear(iam: Partial<IamFacade>, escuela: Partial<EscuelaFacade>, prisma: object = {}) {
  return crearCasosUsoGamificacion(
    prisma as PrismaService, {} as BusEventos, iam as IamFacade, {} as ResolutorMaestria, {} as FuenteFichasLectura, {} as ResolutorAvanceLecturas,
    {} as ResolutorLecturasRealizadas, {} as ResolutorMundosCompletados, escuela as EscuelaFacade,
  );
}

describe('[Gamificacion][Menor][Fast] Ensamblado del módulo Gamificación', () => {
  it('registra los casos de uso, las suscripciones y la fachada', () => {
    const tokens = gamificacionProviders.map((p) => (typeof p === 'function' ? p : (p as ConProvide).provide));
    expect(tokens).toEqual([CASOS_USO_GAMIFICACION, IntegracionGamificacion, GamificacionFacade]);
    expect(proveedor(CASOS_USO_GAMIFICACION)).toMatchObject({
      useFactory: crearCasosUsoGamificacion,
      inject: [PrismaService, BUS_EVENTOS, IamFacade, MAESTRIA_LECTOR, FICHAS_LECTURA, AVANCE_LECTURAS, LECTURAS_REALIZADAS, MUNDOS_COMPLETADOS, EscuelaFacade],
    });
  });

  it('la fachada que se exporta es la misma del catálogo', () => {
    const facade = new GamificacionFacade({} as never);
    const fabrica = proveedor(GamificacionFacade);
    expect(fabrica.inject).toEqual([CASOS_USO_GAMIFICACION]);
    expect(fabrica.useFactory({ facade } as unknown as CasosUsoGamificacion)).toBe(facade);
  });

  it('IAM: un niño inactivo, o una falla al consultarlo, cuenta como que no existe', async () => {
    const resumen = { id: 'n1', alias: 'Puma', avatar: 'panda', rangoEdad: 'R2', activo: true };
    const iam = { resumenEstudiantes: vi.fn(async (ids: string[]) => (ids[0] === 'n1' ? [resumen] : [{ ...resumen, id: ids[0], activo: false }])) };
    const casos = crear(iam as unknown as IamFacade, {});
    await expect(casos.apariencia.ver('inactivo')).rejects.toThrow('Estudiante');
    iam.resumenEstudiantes.mockRejectedValueOnce(new Error('IAM caído'));
    await expect(casos.apariencia.ver('n1')).rejects.toThrow('Estudiante');
  });

  it('Escuela: compite en su aula activa (la primera por nombre); sin aula activa, no compite', async () => {
    const iam = { resumenEstudiantes: vi.fn(async (ids: string[]) => ids.map((id) => ({ id, alias: id, avatar: 'panda', rangoEdad: 'R2', activo: true }))) };
    const escuela = {
      aulasDeEstudiante: vi.fn(async () => [
        { id: 'a-2', nombre: 'Sol', estado: 'ACTIVA' },
        { id: 'a-1', nombre: 'Luna', estado: 'ACTIVA' },
        { id: 'a-0', nombre: 'Agua', estado: 'ARCHIVADA' },
      ]),
      estudiantesDeAula: vi.fn(async () => ['n1']),
    };
    // La base sin puntos, sin apariencias y sin recompensas: solo importa el aula.
    const prisma = { asientoPuntos: { groupBy: async () => [] }, apariencia: { findMany: async () => [] }, recompensa: { findMany: async () => [] } };
    const casos = crear(iam as unknown as IamFacade, escuela as unknown as EscuelaFacade, prisma);
    expect((await casos.copa.copa('n1')).aula).toBe('Luna');
    expect(escuela.estudiantesDeAula).toHaveBeenCalledWith('a-1');
    escuela.aulasDeEstudiante.mockResolvedValueOnce([{ id: 'a-0', nombre: 'Agua', estado: 'ARCHIVADA' }]);
    expect((await casos.copa.copa('n1')).enAula).toBe(false);
  });
});
