import { describe, expect, it, vi } from 'vitest';

import { CASOS_USO_ASISTENTE } from '../../../../src/modules/asistente/application/casos-uso-asistente';
import { mediar } from '../../../../src/modules/asistente/domain/services/mediacion-socratica';
import { asistenteProviders, crearCasosUsoAsistente } from '../../../../src/modules/asistente/infrastructure/asistente.providers';
import { RetencionAsistente } from '../../../../src/modules/asistente/infrastructure/retencion-asistente';
import { EscuelaFacade } from '../../../../src/modules/escuela/public-api';
import { IamFacade } from '../../../../src/modules/iam/public-api';
import {
  NoEncontradoError,
  PREGUNTA_EN_CURSO,
  PrismaService,
  RESPUESTAS_ABIERTAS,
  uuidV7,
} from '../../../../src/modules/shared-kernel/public-api';
import { preguntaEnCurso } from '../dobles';

/**
 * Nivel 1 — asistente.providers.ts: el composition root del asistente. Une los casos de uso con PostgreSQL, con IAM y
 * Escuela (por anticorrupción), con la pregunta en pantalla y las respuestas abiertas de Lectura, con ids UUID v7 y
 * con el mediador sin conexión como motor.
 */
type ConProvide = { provide: unknown; useFactory?: unknown; inject?: unknown[] };
const UUID_V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const sinRespuestas = { respuestaParaDocente: async () => null };
const sinPreguntas = { preguntaDe: async () => null };

function crear(prisma: object, iam: object = {}, escuela: object = {}) {
  return crearCasosUsoAsistente(prisma as PrismaService, iam as IamFacade, escuela as EscuelaFacade, sinPreguntas, sinRespuestas);
}

describe('[Asistente][Menor][Fast] Ensamblado del módulo Asistente', () => {
  it('registra los casos de uso y la limpieza de 30 días', () => {
    const tokens = asistenteProviders.map((p) => (typeof p === 'function' ? p : (p as ConProvide).provide));
    expect(tokens).toEqual([CASOS_USO_ASISTENTE, RetencionAsistente]);
    expect(asistenteProviders[0]).toMatchObject({
      useFactory: crearCasosUsoAsistente,
      inject: [PrismaService, IamFacade, EscuelaFacade, PREGUNTA_EN_CURSO, RESPUESTAS_ABIERTAS],
    });
  });

  it('la familia decide por IAM: solo la que creó el perfil, no la vinculada', async () => {
    const NINO = uuidV7();
    const iam = {
      hijosDeFamilia: vi.fn(async (cuenta: string) => [{ id: NINO, relacion: cuenta === 'familia-1' ? 'RESPONSABLE' : 'VINCULADO' }]),
    };
    const prisma = { activacionAsistente: { findUnique: vi.fn(async (_args: unknown) => ({ activo: true })) } };
    const casos = crear(prisma, iam);
    expect(await casos.activacion.deFamilia('familia-1', NINO)).toEqual({ estudianteId: NINO, activo: true });
    expect(prisma.activacionAsistente.findUnique).toHaveBeenCalledWith({ where: { estudianteId: NINO } });
    await expect(casos.activacion.deFamilia('familia-2', NINO)).rejects.toBeInstanceOf(NoEncontradoError);
  });

  it('la docente decide por Escuela, con solo el alias y el avatar que da IAM', async () => {
    const [AULA, A, B] = [uuidV7(), uuidV7(), uuidV7()];
    const escuela = {
      aula: vi.fn(async (id: string) => ({ id, docenteId: 'docente-1' })),
      estudiantesDeAula: vi.fn(async () => [A, B]),
    };
    const iam = {
      resumenEstudiantes: vi.fn(async (ids: string[]) => ids.map((id) => ({ id, alias: id === A ? 'Zoe' : 'Ana', avatar: 'llama', fechaNacimiento: '2019-05-01' }))),
    };
    const prisma = { activacionAsistente: { findMany: vi.fn(async (_args: unknown) => [{ estudianteId: A, activo: true }]) } };
    const casos = crear(prisma, iam, escuela);
    expect(await casos.activacion.deAula('docente-1', AULA)).toEqual({
      aulaId: AULA,
      estudiantes: [
        { estudianteId: B, alias: 'Ana', avatar: 'llama', activo: false },
        { estudianteId: A, alias: 'Zoe', avatar: 'llama', activo: true },
      ],
    });
    await expect(casos.activacion.deAula('docente-2', AULA)).rejects.toBeInstanceOf(NoEncontradoError);
    await expect(casos.activacion.deAula('docente-1', 'no-es-uuid')).rejects.toBeInstanceOf(NoEncontradoError);
    expect(escuela.aula).toHaveBeenCalledTimes(2);
  });

  it('el niño conversa con la pregunta que da Lectura; se guarda en PostgreSQL con id UUID v7', async () => {
    const [NINO, SESION] = [uuidV7(), uuidV7()];
    const tx = {
      conversacion: { updateMany: vi.fn(async (_args: unknown) => ({ count: 1 })) },
      turno: { createMany: vi.fn(async (_args: unknown) => ({ count: 2 })) },
    };
    const prisma = {
      activacionAsistente: { findUnique: vi.fn(async () => ({ activo: true })) },
      conversacion: { findUnique: vi.fn(async () => null), create: vi.fn(async (_args: unknown) => ({})) },
      $transaction: vi.fn(async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx)),
    };
    const pregunta = preguntaEnCurso({ sesionId: SESION });
    const preguntas = { preguntaDe: vi.fn(async () => pregunta) };
    const casos = crearCasosUsoAsistente(prisma as unknown as PrismaService, {} as IamFacade, {} as EscuelaFacade, preguntas, sinRespuestas);

    const r = await casos.conversar.conversar(NINO, SESION, { atajo: 'DONDE_BUSCO' });
    const contexto = { titulo: pregunta.titulo, rangoEdad: pregunta.rangoEdad, fase: pregunta.fase, pregunta: pregunta.pregunta };
    expect(r).toEqual({ texto: mediar(contexto, 'DONDE_BUSCO', null, 1), restantes: 9, filtrado: false, cerrada: false });
    expect(preguntas.preguntaDe).toHaveBeenCalledWith(NINO, SESION);
    expect(prisma.conversacion.create.mock.calls[0]?.[0]).toMatchObject({ data: { id: expect.stringMatching(UUID_V7), estudianteId: NINO, sesionLecturaId: SESION } });
    expect(tx.turno.createMany).toHaveBeenCalledTimes(1);
  });

  it('el borrador sale de las respuestas abiertas; la retención borra en PostgreSQL', async () => {
    const respuestas = { respuestaParaDocente: vi.fn(async () => null) };
    const prisma = { conversacion: { deleteMany: vi.fn(async (_args: unknown) => ({ count: 2 })) } };
    const casos = crearCasosUsoAsistente(prisma as unknown as PrismaService, {} as IamFacade, {} as EscuelaFacade, sinPreguntas, respuestas);
    await expect(casos.borrador.borrador('docente-1', 'resp-1')).rejects.toBeInstanceOf(NoEncontradoError);
    expect(respuestas.respuestaParaDocente).toHaveBeenCalledWith('docente-1', 'resp-1');
    const ahora = new Date('2026-12-03T00:00:00Z');
    expect(await casos.retencion.borrarVencidas(ahora)).toBe(2);
    expect(prisma.conversacion.deleteMany).toHaveBeenCalledWith({ where: { expiraEn: { lt: ahora } } });
  });
});
