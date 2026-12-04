import { afterEach, describe, expect, it, vi } from 'vitest';

import { CASOS_USO_LECTURA, CasosUsoLectura } from '../../../../src/modules/lectura/application/casos-uso-lectura';
import { AvanceLecturasRegistro, crearCasosUsoLectura, lecturaProviders } from '../../../../src/modules/lectura/infrastructure/lectura.providers';
import { ContenidoFacade } from '../../../../src/modules/contenido/public-api';
import { EscuelaFacade } from '../../../../src/modules/escuela/public-api';
import { IamFacade } from '../../../../src/modules/iam/public-api';
import {
  RegistroAvanceLecturasDelegado,
  RegistroHistorialLecturaDelegado,
  RegistroLecturasRealizadasDelegado,
  RegistroPreguntaEnCursoDelegado,
  RegistroRespuestasAbiertasDelegado,
} from '../../../../src/modules/shared-kernel/infrastructure/registros-integracion';
import { BUS_EVENTOS, BusEventos, NoEncontradoError, PrismaService } from '../../../../src/modules/shared-kernel/public-api';

/**
 * Nivel 1 — lectura.providers.ts: los casos de uso con la base real y las fachadas de IAM, Escuela y Contenido; y lo que
 * Lectura registra para Aventura (avance), el Pasaporte (realizadas), el detalle docente (historial) y el asistente.
 */
const UUID = '0192f000-0000-7000-8000-0000000000a1';

afterEach(() => {
  vi.useRealTimers();
});

describe('[Lectura][Menor][Fast] Proveedores de Lectura', () => {
  it('registra los casos de uso con sus cinco dependencias y el registro de integración', () => {
    expect(lecturaProviders).toEqual([
      { provide: CASOS_USO_LECTURA, useFactory: crearCasosUsoLectura, inject: [PrismaService, BUS_EVENTOS, IamFacade, EscuelaFacade, ContenidoFacade] },
      AvanceLecturasRegistro,
    ]);
  });

  it('el ensamblado pregunta a Contenido por la versión publicada y a Escuela por el aula del docente', async () => {
    const prisma = { sesionLectura: { findFirst: vi.fn(async () => null) } };
    const contenido = { versionPublicadaId: vi.fn(async () => null) };
    const escuela = { aula: vi.fn(async () => ({ id: 'aula-1', nombre: '4.° A', docenteId: 'otra' })) };
    const casos = crearCasosUsoLectura(prisma as unknown as PrismaService, {} as BusEventos, {} as IamFacade, escuela as unknown as EscuelaFacade, contenido as unknown as ContenidoFacade);
    await expect(casos.sesiones.iniciar('nino-1', { lecturaId: UUID })).rejects.toBeInstanceOf(NoEncontradoError);
    expect(contenido.versionPublicadaId).toHaveBeenCalledWith(UUID);
    await expect(casos.revision.respuestas('docente-1', 'aula-1')).rejects.toBeInstanceOf(NoEncontradoError);
    expect(escuela.aula).toHaveBeenCalledWith('aula-1');
  });

  it('registra avance (activas de los últimos 7 días), realizadas, historial, pregunta en curso y respuestas abiertas', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-10T12:00:00.000Z'));
    const prisma = {
      sesionLectura: {
        findMany: vi.fn(async () => [{ lecturaId: UUID, estado: 'EN_CURSO' }]),
        groupBy: vi.fn(async () => [{ lecturaId: UUID, _min: { finalizadaEn: new Date('2026-12-01T00:00:00Z') } }]),
      },
    };
    const casos = {
      historial: { historialDe: vi.fn(async () => ['historial']) },
      asistencia: { preguntaDe: vi.fn(async () => 'pregunta'), respuestaParaDocente: vi.fn(async () => 'abierta') },
    };
    const [avance, realizadas, historial, pregunta, abiertas] = [
      new RegistroAvanceLecturasDelegado(), new RegistroLecturasRealizadasDelegado(), new RegistroHistorialLecturaDelegado(),
      new RegistroPreguntaEnCursoDelegado(), new RegistroRespuestasAbiertasDelegado(),
    ];
    new AvanceLecturasRegistro(prisma as unknown as PrismaService, avance, realizadas, historial, pregunta, abiertas, casos as unknown as CasosUsoLectura).onModuleInit();

    expect(Object.fromEntries(await avance.avanceDe('nino-1', [UUID]))).toEqual({ [UUID]: 'EN_CURSO' });
    const filtro = (prisma.sesionLectura.findMany.mock.calls[0] as unknown as [{ where: { OR: [unknown, { ultimaActividadEn: { gte: Date } }] } }])[0].where;
    expect(filtro.OR[1].ultimaActividadEn.gte).toEqual(new Date('2026-12-03T12:00:00.000Z'));
    expect(await realizadas.realizadasDe('nino-1')).toEqual([{ lecturaId: UUID, finalizadaEn: new Date('2026-12-01T00:00:00Z') }]);
    expect(await historial.historialDe('nino-1', 3)).toEqual(['historial']);
    expect(casos.historial.historialDe).toHaveBeenCalledWith('nino-1', 3);
    expect(await pregunta.preguntaDe('nino-1', 's-1')).toBe('pregunta');
    expect(casos.asistencia.preguntaDe).toHaveBeenCalledWith('nino-1', 's-1');
    expect(await abiertas.respuestaParaDocente('docente-1', 'r-1')).toBe('abierta');
    expect(casos.asistencia.respuestaParaDocente).toHaveBeenCalledWith('docente-1', 'r-1');
  });
});
