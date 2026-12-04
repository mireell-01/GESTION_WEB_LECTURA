import { describe, expect, it } from 'vitest';

import { CASOS_USO_ESCUELA, CasosUsoEscuela } from '../../../../src/modules/escuela/application/casos-uso-escuela';
import { EscuelaFacade } from '../../../../src/modules/escuela/application/escuela.facade';
import { MisionesDelDocenteUseCase } from '../../../../src/modules/escuela/application/use-cases/consultar-asignaciones.use-case';
import { MensajeDocente } from '../../../../src/modules/escuela/domain/entities/mensaje-docente';
import {
  crearCasosUsoEscuela,
  EscuelaSuscripciones,
  escuelaProviders,
} from '../../../../src/modules/escuela/infrastructure/escuela.providers';
import { EVENTOS_IAM, IamFacade } from '../../../../src/modules/iam/public-api';
import { RegistroContextoAulaDelegado } from '../../../../src/modules/shared-kernel/infrastructure/contexto-aula-registro';
import { RecolectorDatosMemoria } from '../../../../src/modules/shared-kernel/infrastructure/recolector-datos-memoria';
import {
  BusEventos,
  CatalogoAsignable,
  crearEvento,
  EventoDominio,
  ManejadorEvento,
  PrismaService,
} from '../../../../src/modules/shared-kernel/public-api';
import { aulaDe, crearEntornoEscuela, estudianteEn, MensajesEnMemoria } from '../dobles';

/**
 * Nivel 1 — escuela.providers.ts: el ensamblado del módulo (composition root) y sus suscripciones: la tablet del aula
 * (CR-01), qué pasa al eliminar un perfil (RF-013) y qué aporta Escuela a la exportación de datos (RF-012).
 */
class BusQueEntrega implements BusEventos {
  private readonly manejadores = new Map<string, ManejadorEvento<object>[]>();
  async publicar(eventos: EventoDominio<object>[]) {
    for (const e of eventos) for (const m of this.manejadores.get(e.nombreEvento) ?? []) await m(e);
  }
  suscribir<T extends object>(nombre: string, manejador: ManejadorEvento<T>) {
    this.manejadores.set(nombre, [...(this.manejadores.get(nombre) ?? []), manejador as ManejadorEvento<object>]);
  }
}

async function preparar() {
  const e = crearEntornoEscuela();
  const mensajes = new MensajesEnMemoria();
  const facade = new EscuelaFacade(e.aulas, e.matriculas, new MisionesDelDocenteUseCase(e.aulas, e.matriculas, e.asignaciones, e.reloj.ahora));
  const casos = { aulas: e.aulas, matriculas: e.matriculas, mensajes, facade } as unknown as CasosUsoEscuela;
  const bus = new BusQueEntrega();
  const recolector = new RecolectorDatosMemoria();
  const contexto = new RegistroContextoAulaDelegado();
  new EscuelaSuscripciones(casos, bus, recolector, contexto).onModuleInit();
  return { e, mensajes, bus, recolector, contexto };
}

describe('[Escuela][Menor][Fast] Ensamblado del módulo Escuela', () => {
  it('crea todos los casos de uso y la fachada sin tocar la base al arrancar', () => {
    const casos = crearCasosUsoEscuela({} as PrismaService, new BusQueEntrega(), {} as IamFacade, {} as CatalogoAsignable);
    for (const clave of ['crearAula', 'matricular', 'generarTarjetas', 'crearAsignacion', 'generarInvitacion', 'canjearInvitacion', 'mensajesDocente', 'instituciones']) {
      expect(casos[clave as keyof CasosUsoEscuela], clave).toBeDefined();
    }
    expect(casos.facade).toBeInstanceOf(EscuelaFacade);
  });

  it('registra los casos de uso, la fachada y las suscripciones en NestJS', () => {
    const tokens = escuelaProviders.map((p) => (typeof p === 'function' ? p : (p as { provide: unknown }).provide));
    expect(tokens).toEqual([CASOS_USO_ESCUELA, EscuelaFacade, EscuelaSuscripciones]);
  });
});

describe('[Escuela][Core][Fast] Suscripciones de Escuela (CR-01, RF-012, RF-013)', () => {
  it('la tablet del aula pregunta a Escuela por el aula activa y sus matriculados', async () => {
    const { e, contexto } = await preparar();
    const aula = await aulaDe(e, 'doc', { nombre: 'magicos' });
    const ana = await estudianteEn(e, aula, 'Ana');
    expect(await contexto.aulaActiva(aula.id)).toEqual({ aulaId: aula.id, nombre: 'magicos', docenteId: 'doc' });
    expect(await contexto.estudiantesActivos(aula.id)).toEqual([ana]);
    expect(await contexto.estaMatriculado(aula.id, ana)).toBe(true);
    expect(await contexto.estaMatriculado(aula.id, 'otro')).toBe(false);
    aula.archivar(e.reloj.ahora());
    expect(await contexto.aulaActiva(aula.id)).toBeNull();
  });

  it('al eliminar un perfil, sale de sus aulas y se borran sus mensajitos', async () => {
    const { e, mensajes, bus } = await preparar();
    const aula = await aulaDe(e, 'doc');
    const ana = await estudianteEn(e, aula, 'Ana');
    await mensajes.guardar(MensajeDocente.enviar({ envioId: 'env', generarId: e.generarId, aulaId: aula.id, docenteId: 'doc', estudianteIds: [ana], paraTodaElAula: false, sticker: 'SOL', texto: 'Hola', ahora: e.reloj.ahora() }));
    await bus.publicar([crearEvento(EVENTOS_IAM.PERFIL_ELIMINADO, ana, { actorId: 'familia' }, e.reloj.ahora())]);
    expect((await e.matriculas.buscar(aula.id, ana))!.activa).toBe(false);
    expect(await mensajes.deEstudiante(ana)).toEqual([]);
  });

  it('aporta las aulas y los mensajitos del niño a la exportación de sus datos', async () => {
    const { e, mensajes, recolector } = await preparar();
    const aula = await aulaDe(e, 'doc', { nombre: 'magicos' });
    const ana = await estudianteEn(e, aula, 'Ana');
    await mensajes.guardar(MensajeDocente.enviar({ envioId: 'env', generarId: e.generarId, aulaId: aula.id, docenteId: 'doc', estudianteIds: [ana], paraTodaElAula: false, sticker: 'SOL', texto: '¡Bien!', ahora: e.reloj.ahora() }));
    const datos = await recolector.recolectar(ana);
    expect(datos['aulas']).toEqual([{ aula: 'magicos', grado: '3', anioLectivo: 2026 }]);
    expect(datos['mensajesDeLaDocente']).toEqual([{ texto: '¡Bien!', enviadoEn: e.reloj.ahora().toISOString(), leidoEn: null }]);
  });
});
