import { APP_INTERCEPTOR } from '@nestjs/core';
import { describe, expect, it, vi } from 'vitest';

import { CASOS_USO_ADMINISTRACION } from '../../../../src/modules/administracion/application/casos-uso-administracion';
import { administracionProviders, crearCasosUsoAdministracion } from '../../../../src/modules/administracion/infrastructure/administracion.providers';
import { AuditoriaAccesosInterceptor } from '../../../../src/modules/administracion/infrastructure/auditoria-accesos.interceptor';
import { AuditoriaSuscripciones } from '../../../../src/modules/administracion/infrastructure/auditoria-suscripciones';
import { RetencionAuditoria } from '../../../../src/modules/administracion/infrastructure/retencion-auditoria';
import { EscuelaFacade } from '../../../../src/modules/escuela/public-api';
import { GamificacionFacade } from '../../../../src/modules/gamificacion/public-api';
import { IamFacade } from '../../../../src/modules/iam/public-api';
import { PrismaService } from '../../../../src/modules/shared-kernel/public-api';

/**
 * Nivel 1 — administracion.providers.ts: el composition root de Administración. Une los casos de uso con las fachadas
 * de IAM, Escuela y Gamificación (por anticorrupción), la auditoría en PostgreSQL con ids UUID v7, el interceptor
 * global de accesos y la limpieza de 2 años.
 */
type ConProvide = { provide: unknown; useFactory?: unknown; inject?: unknown[]; useClass?: unknown };
const proveedor = (token: unknown) => administracionProviders.find((p) => typeof p !== 'function' && (p as ConProvide).provide === token) as ConProvide;

describe('[Administracion][Menor][Fast] Ensamblado del módulo Administración', () => {
  it('registra los casos de uso, las suscripciones, el interceptor global y la limpieza', () => {
    const tokens = administracionProviders.map((p) => (typeof p === 'function' ? p : (p as ConProvide).provide));
    expect(tokens).toEqual([CASOS_USO_ADMINISTRACION, AuditoriaSuscripciones, APP_INTERCEPTOR, RetencionAuditoria]);
    expect(proveedor(CASOS_USO_ADMINISTRACION)).toMatchObject({ useFactory: crearCasosUsoAdministracion, inject: [PrismaService, IamFacade, EscuelaFacade, GamificacionFacade] });
    expect(proveedor(APP_INTERCEPTOR).useClass).toBe(AuditoriaAccesosInterceptor);
  });

  it('los casos de uso hablan con cada fachada por su adaptador', async () => {
    const iam = {
      listarDocentes: vi.fn(async () => [{ id: 'doc-1', nombre: 'Rosa', email: 'r@e.pe', estado: 'SUSPENDIDA', creadoEn: '' }]),
      resumenCuentas: vi.fn(async () => []),
    };
    const escuela = { aulasDeDocentes: vi.fn(async () => new Map([['doc-1', { aulas: 1, estudiantes: 9 }]])), listarInstituciones: vi.fn(async () => []) };
    const gamificacion = { parametrosVigentes: vi.fn(async () => ({ version: 7 })) };
    const casos = crearCasosUsoAdministracion(
      {} as PrismaService, iam as unknown as IamFacade, escuela as unknown as EscuelaFacade, gamificacion as unknown as GamificacionFacade,
    );
    expect(await casos.docentes.listar({})).toEqual([expect.objectContaining({ id: 'doc-1', aulas: 1, aulasEnSoloLectura: true })]);
    expect(await casos.instituciones.listar()).toEqual([]);
    expect(await casos.parametros.vigentes()).toEqual({ version: 7 });
  });

  it('la auditoría se guarda en PostgreSQL con un id UUID v7 nuevo por registro', async () => {
    const create = vi.fn(async () => undefined);
    const casos = crearCasosUsoAdministracion({ auditoria: { create } } as unknown as PrismaService, {} as IamFacade, {} as EscuelaFacade, {} as GamificacionFacade);
    const comando = { actorId: null, actorRol: null, accion: 'AULA_ARCHIVADA', recursoTipo: 'aula', recursoId: null, ip: null, datos: {}, ocurridoEn: new Date() };
    const { id: a } = await casos.registrarAuditoria.ejecutar(comando);
    const { id: b } = await casos.registrarAuditoria.ejecutar(comando);
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(a).not.toBe(b);
    expect(create).toHaveBeenCalledWith({ data: expect.objectContaining({ id: a, accion: 'AULA_ARCHIVADA' }) });
  });
});
