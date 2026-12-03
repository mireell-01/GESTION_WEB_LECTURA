import { describe, expect, it, vi } from 'vitest';
import type { Request, Response } from 'express';

import type { CasosUsoAdministracion } from '../../../../src/modules/administracion/application/casos-uso-administracion';
import { RegistrarAuditoriaUseCase } from '../../../../src/modules/administracion/application/use-cases/registrar-auditoria.use-case';
import { esAccionAuditada } from '../../../../src/modules/administracion/domain/services/acciones-auditadas';
import { AuditoriaSuscripciones } from '../../../../src/modules/administracion/infrastructure/auditoria-suscripciones';
import { EVENTOS_AVENTURA } from '../../../../src/modules/aventura/public-api';
import { EVENTOS_CONTENIDO } from '../../../../src/modules/contenido/public-api';
import { EVENTOS_ESCUELA } from '../../../../src/modules/escuela/public-api';
import { EVENTOS_GAMIFICACION } from '../../../../src/modules/gamificacion/public-api';
import { EVENTOS_IAM } from '../../../../src/modules/iam/public-api';
import { BusEventos, contextoSolicitud, crearEvento, EventoDominio, ManejadorEvento } from '../../../../src/modules/shared-kernel/public-api';
import { AuditoriaEnMemoria } from '../dobles';

/**
 * Nivel 1 — auditoria-suscripciones.ts (RF-077): Administración escucha las acciones sensibles que anuncian los demás
 * módulos y las registra con su actor, su rol, el recurso y la IP. Si registrar falla, el evento falla (el outbox lo
 * reintenta).
 */
class BusQueEntrega implements BusEventos {
  readonly manejadores = new Map<string, ManejadorEvento<object>[]>();
  async publicar(eventos: EventoDominio<object>[]) {
    for (const e of eventos) for (const m of this.manejadores.get(e.nombreEvento) ?? []) await m(e);
  }
  suscribir<T extends object>(nombre: string, manejador: ManejadorEvento<T>) {
    this.manejadores.set(nombre, [...(this.manejadores.get(nombre) ?? []), manejador as ManejadorEvento<object>]);
  }
}

const CUANDO = new Date('2026-12-01T15:00:00Z');

function preparar() {
  const repo = new AuditoriaEnMemoria(() => CUANDO);
  let n = 0;
  const casos = { registrarAuditoria: new RegistrarAuditoriaUseCase(repo, () => `reg-${++n}`) } as unknown as CasosUsoAdministracion;
  const bus = new BusQueEntrega();
  new AuditoriaSuscripciones(casos, bus).onModuleInit();
  const publicar = (nombre: string, agregadoId: string, datos: object) => bus.publicar([crearEvento(nombre, agregadoId, datos, CUANDO)]);
  return { repo, bus, publicar };
}

describe('[Administracion][Core][Fast] Auditoría de los eventos de todos los módulos (RF-077)', () => {
  it('escucha 33 acciones sensibles de IAM, Escuela, Contenido, Aventura y Gamificación, todas del catálogo y sin repetir', async () => {
    const { repo, bus, publicar } = preparar();
    const nombres = [...bus.manejadores.keys()];
    expect(nombres).toHaveLength(33);
    expect(nombres).toEqual(expect.arrayContaining([
      EVENTOS_IAM.PIN_RESTABLECIDO, EVENTOS_ESCUELA.FAMILIAR_VINCULADO, EVENTOS_CONTENIDO.VERSION_PUBLICADA,
      EVENTOS_AVENTURA.MISION_CREADA, EVENTOS_GAMIFICACION.PARAMETROS_PUBLICADOS,
    ]));
    for (const nombre of nombres) await publicar(nombre, 'agregado-1', {});
    const acciones = repo.filas.map((f) => f.accion);
    expect(acciones.every(esAccionAuditada)).toBe(true);
    expect(new Set(acciones).size).toBe(33);
  });

  it('PIN restablecido: actor y rol del evento, recurso el perfil, la IP del evento y los demás datos con el nombre del evento', async () => {
    const { repo, publicar } = preparar();
    await publicar(EVENTOS_IAM.PIN_RESTABLECIDO, 'nino-1', { actorId: 'doc-1', rol: 'DOCENTE', ip: '203.0.113.5', aulaId: 'aula-1' });
    expect(repo.filas).toEqual([{
      id: 'reg-1', actorId: 'doc-1', actorRol: 'DOCENTE', accion: 'PIN_RESTABLECIDO', recursoTipo: 'perfil_estudiante', recursoId: 'nino-1',
      ip: '203.0.113.5', datos: { aulaId: 'aula-1', evento: EVENTOS_IAM.PIN_RESTABLECIDO, agregadoId: 'nino-1' }, ocurridoEn: CUANDO,
    }]);
  });

  it('el rol del evento solo cuenta si es un rol de verdad; si no, se usa el de la regla (y el tipo queda en los datos)', async () => {
    const { repo, publicar } = preparar();
    await publicar(EVENTOS_IAM.CONSENTIMIENTO_OTORGADO, 'cons-1', { actorId: 'fam-1', rol: 'TERMINOS', tipo: 'TERMINOS' });
    await publicar(EVENTOS_IAM.CUENTA_SUSPENDIDA, 'doc-1', { actorId: 'adm-1' });
    expect(repo.filas[0]).toMatchObject({ actorRol: null, recursoTipo: 'consentimiento', datos: expect.objectContaining({ tipo: 'TERMINOS' }) });
    expect(repo.filas[1]).toMatchObject({ actorRol: 'ADMIN_PLATAFORMA', recursoTipo: 'cuenta_adulta', recursoId: 'doc-1' });
  });

  it('las acciones sobre un estudiante apuntan a su perfil (aunque el agregado sea otro)', async () => {
    const { repo, publicar } = preparar();
    await publicar(EVENTOS_ESCUELA.FAMILIAR_VINCULADO, 'invitacion-1', { actorId: 'fam-1', estudianteId: 'nino-3' });
    await publicar(EVENTOS_ESCUELA.ESTUDIANTE_RETIRADO, 'aula-1', {});
    expect(repo.filas[0]).toMatchObject({ actorRol: 'FAMILIAR', recursoTipo: 'perfil_estudiante', recursoId: 'nino-3' });
    expect(repo.filas[1]).toMatchObject({ actorId: null, recursoTipo: 'perfil_estudiante', recursoId: null });
  });

  it('sin IP en el evento usa la de la solicitud en curso; fuera de una solicitud queda desconocida', async () => {
    const { repo, publicar } = preparar();
    await new Promise<void>((listo, fallo) =>
      contextoSolicitud({ ip: '198.51.100.20' } as Request, {} as Response, () => void publicar(EVENTOS_ESCUELA.AULA_ARCHIVADA, 'aula-1', { actorId: 'doc-1' }).then(listo, fallo)),
    );
    await publicar(EVENTOS_ESCUELA.AULA_ARCHIVADA, 'aula-2', { actorId: 'doc-1' });
    expect(repo.filas.map((f) => f.ip)).toEqual(['198.51.100.20', null]);
  });

  it('un evento que no es sensible no se audita', async () => {
    const { repo, publicar } = preparar();
    await publicar('iam.CuentaRegistrada', 'c-1', {});
    expect(repo.filas).toEqual([]);
  });

  it('si no se puede registrar, el evento falla para reintentarse', async () => {
    const { repo, publicar } = preparar();
    vi.spyOn(repo, 'agregar').mockRejectedValue(new Error('base caída'));
    await expect(publicar(EVENTOS_IAM.DATOS_EXPORTADOS, 'nino-1', {})).rejects.toThrow('base caída');
  });
});
