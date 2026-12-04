import { CallHandler, ExecutionContext, Logger } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';
import { lastValueFrom, Observable, of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { CasosUsoAdministracion } from '../../../../src/modules/administracion/application/casos-uso-administracion';
import { RegistrarAuditoriaUseCase } from '../../../../src/modules/administracion/application/use-cases/registrar-auditoria.use-case';
import { AuditoriaAccesosInterceptor } from '../../../../src/modules/administracion/infrastructure/auditoria-accesos.interceptor';
import { AUDITAR, contextoSolicitud, ReglaAuditoria } from '../../../../src/modules/shared-kernel/public-api';
import { AuditoriaEnMemoria } from '../dobles';

/**
 * Nivel 1 — auditoria-accesos.interceptor.ts (RF-077): un endpoint marcado con @Auditar deja registro de quién vio
 * datos sensibles, con su rol, su IP y el recurso, solo cuando respondió bien. Si la auditoría falla, la persona igual
 * recibe su respuesta y el error queda en el log sin secretos.
 */
function preparar(regla?: ReglaAuditoria) {
  const repo = new AuditoriaEnMemoria(() => new Date());
  const casos = { registrarAuditoria: new RegistrarAuditoriaUseCase(repo, () => 'reg-1') } as unknown as CasosUsoAdministracion;
  const manejador = () => undefined;
  if (regla) Reflect.defineMetadata(AUDITAR, regla, manejador);
  const interceptor = new AuditoriaAccesosInterceptor(new Reflector(), casos);
  const atender = (req: Partial<Request>, respuesta: Observable<unknown> = of({ ok: true })) => {
    const contexto = { getHandler: () => manejador, switchToHttp: () => ({ getRequest: () => req }) } as unknown as ExecutionContext;
    const siguiente: CallHandler = { handle: () => respuesta };
    return lastValueFrom(interceptor.intercept(contexto, siguiente));
  };
  return { repo, atender };
}

/** Atiende la solicitud dentro de su contexto (como el middleware real), para que se conozca su IP. */
function desdeIp<T>(ip: string, accion: () => Promise<T>): Promise<T> {
  return new Promise((resolver, rechazar) => contextoSolicitud({ ip } as Request, {} as Response, () => void accion().then(resolver, rechazar)));
}

const REGLA: ReglaAuditoria = { accion: 'DETALLE_ESTUDIANTE_CONSULTADO', recurso: 'perfil_estudiante', parametro: 'estudianteId' };
const DOCENTE = { sub: 'doc-1', rol: 'DOCENTE' };

afterEach(() => {
  vi.restoreAllMocks();
});

describe('[Administracion][Core][Fast] Auditoría de accesos a datos sensibles (RF-077)', () => {
  it('un endpoint sin @Auditar no deja registro', async () => {
    const { repo, atender } = preparar();
    expect(await atender({ user: DOCENTE, params: {} } as Partial<Request>)).toEqual({ ok: true });
    expect(repo.filas).toEqual([]);
  });

  it('registra quién, con qué rol, desde qué IP, qué estudiante y en qué ruta; la respuesta llega igual', async () => {
    const { repo, atender } = preparar(REGLA);
    const req = { user: DOCENTE, params: { estudianteId: 'nino-7' }, route: { path: '/aulas/:aulaId/estudiantes/:estudianteId' }, path: '/x' };
    expect(await desdeIp('203.0.113.5', () => atender(req as unknown as Partial<Request>, of({ nombre: 'Ana' })))).toEqual({ nombre: 'Ana' });
    expect(repo.filas).toEqual([
      expect.objectContaining({
        actorId: 'doc-1', actorRol: 'DOCENTE', accion: 'DETALLE_ESTUDIANTE_CONSULTADO', recursoTipo: 'perfil_estudiante',
        recursoId: 'nino-7', ip: '203.0.113.5', datos: { ruta: '/aulas/:aulaId/estudiantes/:estudianteId' },
      }),
    ]);
  });

  it('sin usuario, sin parámetro en la regla, sin ruta declarada y fuera de una solicitud: lo que falta queda vacío', async () => {
    const { repo, atender } = preparar({ accion: 'REPORTE_AULA_DESCARGADO', recurso: 'aula' });
    await atender({ params: {}, path: '/reportes/aula' } as Partial<Request>);
    expect(repo.filas[0]).toMatchObject({ actorId: null, actorRol: null, recursoId: null, ip: null, datos: { ruta: '/reportes/aula' } });
  });

  it('si la ruta no trae el parámetro, el recurso queda sin id', async () => {
    const { repo, atender } = preparar(REGLA);
    await atender({ user: DOCENTE, params: {}, path: '/x' } as Partial<Request>);
    expect(repo.filas[0]?.recursoId).toBeNull();
  });

  it('si el endpoint falla, no se registra (el acceso no ocurrió)', async () => {
    const { repo, atender } = preparar(REGLA);
    await expect(atender({ user: DOCENTE, params: { estudianteId: 'n' } } as Partial<Request>, throwError(() => new Error('Prohibido')))).rejects.toThrow('Prohibido');
    expect(repo.filas).toEqual([]);
  });

  it('si la auditoría falla, la respuesta llega igual y el error queda en el log sin secretos', async () => {
    const { repo, atender } = preparar(REGLA);
    vi.spyOn(repo, 'agregar').mockRejectedValue(new Error('conexión caída pin=1234'));
    const log = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    expect(await atender({ user: DOCENTE, params: { estudianteId: 'n' }, path: '/x' } as Partial<Request>)).toEqual({ ok: true });
    expect(log).toHaveBeenCalledTimes(1);
    const mensaje = String(log.mock.calls[0]?.[0]);
    expect(mensaje).toContain('No se pudo auditar DETALLE_ESTUDIANTE_CONSULTADO');
    expect(mensaje).not.toContain('1234');
  });
});
