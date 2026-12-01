/**
 * Pruebas de CONTRATO de los puertos de Escuela: lo que toda implementación debe cumplir.
 * Se corren contra los dobles en memoria (Nivel 1) y contra los adaptadores Prisma con PostgreSQL real (Nivel 2),
 * así los dobles que usan las pruebas de casos de uso se comportan igual que la base.
 */
import { beforeEach, expect, it } from 'vitest';

import type { AsignacionRepository } from '../../src/modules/escuela/application/ports/asignacion.repository';
import type { AulaRepository } from '../../src/modules/escuela/application/ports/aula.repository';
import type { InstitucionRepository } from '../../src/modules/escuela/application/ports/institucion.repository';
import type { InvitacionRepository } from '../../src/modules/escuela/application/ports/invitacion.repository';
import type { MatriculaRepository } from '../../src/modules/escuela/application/ports/matricula.repository';
import type { MensajeRepository } from '../../src/modules/escuela/application/ports/mensaje.repository';
import { Asignacion } from '../../src/modules/escuela/domain/entities/asignacion';
import { Aula } from '../../src/modules/escuela/domain/entities/aula';
import { InvitacionFamiliar } from '../../src/modules/escuela/domain/entities/invitacion-familiar';
import { Matricula } from '../../src/modules/escuela/domain/entities/matricula';
import { MensajeDocente } from '../../src/modules/escuela/domain/entities/mensaje-docente';
import { normalizarNombreInstitucion } from '../../src/modules/escuela/domain/services/institucion';
import { ALFABETO_CODIGO_AULA, CodigoAula } from '../../src/modules/escuela/domain/value-objects/codigo-aula';
import { FechaLima } from '../../src/modules/escuela/domain/value-objects/fecha-lima';
import { uuidV7 } from '../../src/modules/shared-kernel/public-api';

export const AHORA_CONTRATO = new Date('2026-10-15T15:00:00Z');
const DIA = 86_400_000;
const id = () => uuidV7();

let codigos = 0;
/** Un código de aula distinto en cada llamada (el código es único en la base). */
function codigoUnico(): string {
  codigos += 1;
  let n = codigos;
  let valor = '';
  for (let i = 0; i < 6; i++) {
    valor = ALFABETO_CODIGO_AULA[n % ALFABETO_CODIGO_AULA.length] + valor;
    n = Math.floor(n / ALFABETO_CODIGO_AULA.length);
  }
  return valor;
}

export function aulaContrato(docenteId: string, cambios: { nombre?: string; institucion?: string } = {}): Aula {
  return Aula.crear({
    id: id(),
    docenteId,
    nombre: cambios.nombre ?? '3.° B',
    grado: '3',
    anioLectivo: 2026,
    institucion: cambios.institucion ?? 'IE 1234 Santa Rosa',
    codigo: CodigoAula.desdePersistencia(codigoUnico()),
    ahora: AHORA_CONTRATO,
  });
}

/** Se limpia antes de cada prueba (en memoria, un repositorio nuevo; en la base, vaciarla). */
type Preparar<T> = () => Promise<T>;

export function contratoAulaRepository(preparar: Preparar<{ aulas: AulaRepository }>): void {
  let aulas: AulaRepository;
  const DOC = id();
  beforeEach(async () => ({ aulas } = await preparar()));

  it('guarda y recupera un aula con sus datos', async () => {
    const aula = aulaContrato(DOC, { nombre: 'magicos' });
    await aulas.guardar(aula);
    const leida = await aulas.buscarPorId(aula.id);
    expect(leida?.nombre).toBe('magicos');
    expect(leida?.codigo.value).toBe(aula.codigo.value);
    expect(leida?.estaActiva).toBe(true);
    expect(await aulas.buscarPorId(id())).toBeNull();
  });

  it('guardar de nuevo actualiza (archivar queda guardado)', async () => {
    const aula = aulaContrato(DOC);
    await aulas.guardar(aula);
    aula.archivar(AHORA_CONTRATO);
    await aulas.guardar(aula);
    expect((await aulas.buscarPorId(aula.id))?.estaActiva).toBe(false);
  });

  it('sabe si un código ya está en uso', async () => {
    const aula = aulaContrato(DOC);
    await aulas.guardar(aula);
    expect(await aulas.existeCodigo(aula.codigo.value)).toBe(true);
    expect(await aulas.existeCodigo('ZZZZZZ')).toBe(false);
  });

  it('lista solo las aulas de esa docente y busca varias ignorando las que no existen', async () => {
    const a = aulaContrato(DOC);
    const b = aulaContrato(id());
    await aulas.guardar(a);
    await aulas.guardar(b);
    expect((await aulas.listarPorDocente(DOC)).map((x) => x.id)).toEqual([a.id]);
    expect((await aulas.buscarPorIds([a.id, b.id, id()])).map((x) => x.id).sort()).toEqual([a.id, b.id].sort());
  });
}

export function contratoMatriculaRepository(preparar: Preparar<{ aulas: AulaRepository; matriculas: MatriculaRepository }>): void {
  let aulas: AulaRepository;
  let matriculas: MatriculaRepository;
  beforeEach(async () => ({ aulas, matriculas } = await preparar()));

  async function aulaGuardada() {
    const aula = aulaContrato(id());
    await aulas.guardar(aula);
    return aula;
  }

  it('guarda una matrícula y la encuentra por aula y estudiante', async () => {
    const aula = await aulaGuardada();
    const est = id();
    await matriculas.guardar(Matricula.crear({ id: id(), aulaId: aula.id, estudianteId: est, ahora: AHORA_CONTRATO }));
    expect((await matriculas.buscar(aula.id, est))?.activa).toBe(true);
    expect(await matriculas.buscar(aula.id, id())).toBeNull();
  });

  it('retirar y volver a guardar la deja inactiva: ya no cuenta ni aparece entre las activas', async () => {
    const aula = await aulaGuardada();
    const [ana, beto] = [id(), id()];
    for (const est of [ana, beto]) await matriculas.guardar(Matricula.crear({ id: id(), aulaId: aula.id, estudianteId: est, ahora: AHORA_CONTRATO }));
    const m = (await matriculas.buscar(aula.id, beto))!;
    m.retirar(AHORA_CONTRATO);
    await matriculas.guardar(m);
    expect((await matriculas.listarActivasPorAula(aula.id)).map((x) => x.estudianteId)).toEqual([ana]);
    expect((await matriculas.contarActivasPorAulas([aula.id]))[aula.id]).toBe(1);
    expect((await matriculas.listarPorEstudiante(beto)).map((x) => x.activa)).toEqual([false]);
  });

  it('contar en un aula sin estudiantes da 0 (o no la incluye)', async () => {
    const aula = await aulaGuardada();
    expect((await matriculas.contarActivasPorAulas([aula.id]))[aula.id] ?? 0).toBe(0);
    expect(await matriculas.contarActivasPorAulas([])).toEqual({});
  });
}

export function contratoAsignacionRepository(preparar: Preparar<{ aulas: AulaRepository; asignaciones: AsignacionRepository }>): void {
  let aulas: AulaRepository;
  let asignaciones: AsignacionRepository;
  beforeEach(async () => ({ aulas, asignaciones } = await preparar()));

  async function asignacion(aulaId: string, estudianteIds: string[] = []) {
    const a = Asignacion.crear({
      id: id(), aulaId, docenteId: id(), tipo: 'LECTURA', contenidoId: id(), titulo: 'Rimas del río', estudianteIds,
      desde: FechaLima.de('2026-10-15'), hasta: FechaLima.de('2026-10-22'), ahora: AHORA_CONTRATO,
    });
    await asignaciones.guardar(a);
    return a;
  }

  it('guarda con sus destinatarios y la recupera igual', async () => {
    const aula = aulaContrato(id());
    await aulas.guardar(aula);
    const est = id();
    const a = await asignacion(aula.id, [est]);
    const leida = await asignaciones.buscarPorId(a.id);
    expect(leida?.estudianteIds).toEqual([est]);
    expect(leida?.propsSnapshot.titulo).toBe('Rimas del río');
    expect(leida?.estadoEn(AHORA_CONTRATO)).toBe('ACTIVA');
    expect(await asignaciones.buscarPorId(id())).toBeNull();
  });

  it('cerrar y volver a guardar queda cerrada; lista solo las de las aulas pedidas', async () => {
    const [x, y] = [aulaContrato(id()), aulaContrato(id())];
    await aulas.guardar(x);
    await aulas.guardar(y);
    const a = await asignacion(x.id);
    await asignacion(y.id);
    a.cerrar();
    await asignaciones.guardar(a);
    const deX = await asignaciones.listarPorAulas([x.id]);
    expect(deX.map((z) => [z.id, z.estado])).toEqual([[a.id, 'CERRADA']]);
    expect(await asignaciones.listarPorAulas([])).toEqual([]);
  });
}

export function contratoInvitacionRepository(preparar: Preparar<{ invitaciones: InvitacionRepository; aulas: AulaRepository }>): void {
  let invitaciones: InvitacionRepository;
  let aulaId: string;
  beforeEach(async () => {
    const r = await preparar();
    invitaciones = r.invitaciones;
    // Cada invitación pertenece a un aula que existe (en la base es una llave foránea).
    const aula = aulaContrato(id());
    await r.aulas.guardar(aula);
    aulaId = aula.id;
  });

  function emitir(estudianteId = id(), hash = `h-${id()}`, ahora = AHORA_CONTRATO) {
    return InvitacionFamiliar.emitir({ id: id(), aulaId, estudianteId, docenteId: id(), hashCodigo: hash, ahora });
  }

  it('guarda la invitación y la encuentra por la huella del código', async () => {
    const inv = emitir(undefined, 'huella-1');
    await invitaciones.guardar(inv);
    expect((await invitaciones.buscarPorHash('huella-1'))?.id).toBe(inv.id);
    expect(await invitaciones.existeHash('huella-1')).toBe(true);
    expect(await invitaciones.buscarPorHash('otra')).toBeNull();
    expect(await invitaciones.existeHash('otra')).toBe(false);
  });

  it('cuenta solo las vigentes (sin usar y sin vencer) del estudiante', async () => {
    const est = id();
    const usada = emitir(est);
    const vieja = emitir(est, undefined, new Date(AHORA_CONTRATO.getTime() - 8 * DIA));
    await invitaciones.guardar(emitir(est));
    await invitaciones.guardar(usada);
    await invitaciones.guardar(vieja);
    await invitaciones.guardar(emitir(id()));
    usada.canjear(id(), AHORA_CONTRATO);
    expect(await invitaciones.reclamar(usada)).toBe(true);
    expect(await invitaciones.contarVigentesDeEstudiante(est, AHORA_CONTRATO)).toBe(1);
  });

  it('reclamar funciona una sola vez; liberar la devuelve sin usar', async () => {
    const inv = emitir();
    await invitaciones.guardar(inv);
    inv.canjear(id(), AHORA_CONTRATO);
    expect(await invitaciones.reclamar(inv)).toBe(true);
    expect(await invitaciones.reclamar(inv)).toBe(false);
    await invitaciones.liberar(inv);
    const leida = (await invitaciones.buscarPorHash(inv.propsSnapshot.hashCodigo))!;
    expect(leida.propsSnapshot.usadaEn).toBeNull();
    expect(leida.propsSnapshot.cuentaFamiliarId).toBeNull();
    leida.canjear(id(), AHORA_CONTRATO);
    expect(await invitaciones.reclamar(leida)).toBe(true);
  });

  it('una invitación vencida no se puede reclamar', async () => {
    const inv = emitir();
    await invitaciones.guardar(inv);
    const vencida = InvitacionFamiliar.desdePersistencia({ ...inv.propsSnapshot, usadaEn: new Date(inv.expiraEn.getTime() + DIA), cuentaFamiliarId: id() });
    expect(await invitaciones.reclamar(vencida)).toBe(false);
  });
}

export function contratoInstitucionRepository(
  preparar: Preparar<{ instituciones: InstitucionRepository; aulas: AulaRepository; matriculas: MatriculaRepository }>,
): void {
  let instituciones: InstitucionRepository;
  let aulas: AulaRepository;
  let matriculas: MatriculaRepository;
  beforeEach(async () => ({ instituciones, aulas, matriculas } = await preparar()));

  const nueva = (nombre: string) => ({ id: id(), nombre, codigoModular: null, region: 'Ayacucho', estado: 'ACTIVA' as const, creadaEn: AHORA_CONTRATO });

  it('crea, busca y cambia de estado', async () => {
    const i = nueva('IE 38001 Huamanga');
    await instituciones.crear(i);
    expect((await instituciones.buscarPorId(i.id))?.nombre).toBe('IE 38001 Huamanga');
    await instituciones.cambiarEstado(i.id, 'SUSPENDIDA');
    expect((await instituciones.buscarPorId(i.id))?.estado).toBe('SUSPENDIDA');
    expect(await instituciones.buscarPorId(id())).toBeNull();
    expect((await instituciones.todas()).map((x) => x.id)).toEqual([i.id]);
  });

  it('vincula por nombre las aulas sin institución y cuenta aulas activas, docentes y estudiantes', async () => {
    const i = nueva('IE 1234 Santa Rosa');
    await instituciones.crear(i);
    const docente = id();
    const a = aulaContrato(docente, { institucion: 'ie 1234  santa rosa' });
    const b = aulaContrato(docente, { institucion: 'Otro colegio' });
    await aulas.guardar(a);
    await aulas.guardar(b);
    await matriculas.guardar(Matricula.crear({ id: id(), aulaId: a.id, estudianteId: id(), ahora: AHORA_CONTRATO }));

    expect(await instituciones.vincularAulasPorNombre(i.id, normalizarNombreInstitucion('IE 1234 Santa Rosa'))).toBe(1);
    expect(await instituciones.vincularAulasPorNombre(i.id, normalizarNombreInstitucion('IE 1234 Santa Rosa'))).toBe(0);
    await instituciones.vincularAula(b.id, i.id);
    const [fila] = await instituciones.listar();
    expect(fila).toMatchObject({ id: i.id, aulas: 2, docentes: 1, estudiantes: 1 });
  });

  it('lista en orden alfabético', async () => {
    await instituciones.crear(nueva('Colegio B'));
    await instituciones.crear(nueva('Colegio A'));
    expect((await instituciones.listar()).map((x) => x.nombre)).toEqual(['Colegio A', 'Colegio B']);
  });
}

export function contratoMensajeRepository(preparar: Preparar<{ mensajes: MensajeRepository; aulas: AulaRepository }>): void {
  let mensajes: MensajeRepository;
  let aulas: AulaRepository;
  beforeEach(async () => ({ mensajes, aulas } = await preparar()));

  async function enviar(aulaId: string, estudianteIds: string[], texto: string, ahora: Date) {
    const lote = MensajeDocente.enviar({
      envioId: id(), generarId: id, aulaId, docenteId: id(), estudianteIds, paraTodaElAula: estudianteIds.length > 1, sticker: 'SOL', texto, ahora,
    });
    await mensajes.guardar(lote);
    return lote;
  }

  async function aula() {
    const a = aulaContrato(id());
    await aulas.guardar(a);
    return a.id;
  }

  it('cuenta envíos (no mensajes) dentro del intervalo [desde, hasta)', async () => {
    const aulaId = await aula();
    const [ana, beto] = [id(), id()];
    await enviar(aulaId, [ana, beto], 'A todos', AHORA_CONTRATO);
    await enviar(aulaId, [ana], 'A Ana', new Date(AHORA_CONTRATO.getTime() + 1000));
    const fin = new Date(AHORA_CONTRATO.getTime() + 1000);
    expect(await mensajes.contarEnvios(aulaId, AHORA_CONTRATO, fin)).toBe(1);
    expect(await mensajes.contarEnvios(aulaId, AHORA_CONTRATO, new Date(fin.getTime() + 1))).toBe(2);
  });

  it('agrupa los envíos del más nuevo al más antiguo, con cuántos lo leyeron', async () => {
    const aulaId = await aula();
    const [ana, beto] = [id(), id()];
    const [deAna] = await enviar(aulaId, [ana, beto], 'Primero', AHORA_CONTRATO);
    await enviar(aulaId, [beto], 'Segundo', new Date(AHORA_CONTRATO.getTime() + 60_000));
    expect(await mensajes.marcarLeido(deAna!.id, ana, AHORA_CONTRATO)).toBe(true);
    const envios = await mensajes.envios(aulaId, 10);
    expect(envios.map((e) => [e.texto, e.estudianteIds.length, e.leidos])).toEqual([
      ['Segundo', 1, 0],
      ['Primero', 2, 1],
    ]);
    expect(await mensajes.envios(aulaId, 1)).toHaveLength(1);
  });

  it('los no leídos del niño: más nuevos primero, solo de sus aulas, con límite', async () => {
    const [aulaId, otraAula] = [await aula(), await aula()];
    const ana = id();
    await enviar(aulaId, [ana], 'Viejo', AHORA_CONTRATO);
    await enviar(aulaId, [ana], 'Nuevo', new Date(AHORA_CONTRATO.getTime() + 60_000));
    await enviar(otraAula, [ana], 'De otra aula', AHORA_CONTRATO);
    expect((await mensajes.noLeidos(ana, [aulaId], 5)).map((m) => m.datos.texto)).toEqual(['Nuevo', 'Viejo']);
    expect(await mensajes.noLeidos(ana, [aulaId], 1)).toHaveLength(1);
  });

  it('solo el destinatario puede marcarlo leído; exportar y borrar los mensajes del niño', async () => {
    const aulaId = await aula();
    const [ana, beto] = [id(), id()];
    const [m] = await enviar(aulaId, [ana], 'Para Ana', AHORA_CONTRATO);
    expect(await mensajes.marcarLeido(m!.id, beto, AHORA_CONTRATO)).toBe(false);
    expect(await mensajes.marcarLeido(id(), ana, AHORA_CONTRATO)).toBe(false);
    expect((await mensajes.deEstudiante(ana)).map((x) => x.datos.texto)).toEqual(['Para Ana']);
    await mensajes.eliminarDeEstudiante(ana);
    expect(await mensajes.deEstudiante(ana)).toEqual([]);
  });
}
