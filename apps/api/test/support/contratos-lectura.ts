/**
 * Prueba de CONTRATO del puerto SesionRepository (RF-038 a RF-051): una sola sesión activa por niño y lectura, lo que
 * pasa en la sesión (predicción, respuestas, pistas, defensa, historia, cierre y valoración docente) vuelve igual, cada
 * guardar escribe solo lo que cambió y la clave de un envío no se repite. Corre contra el doble y contra PostgreSQL.
 */
import { beforeEach, expect, it } from 'vitest';

import type { SesionRepository } from '../../src/modules/lectura/application/ports/lectura.ports';
import { SesionLectura } from '../../src/modules/lectura/domain/entities/sesion-lectura';
import { ordenMostrado } from '../../src/modules/lectura/domain/services/correccion';
import { Guion, Paso } from '../../src/modules/lectura/domain/services/guion';
import type { ContenidoLectura } from '../../src/modules/lectura/domain/value-objects/contenido-lectura';
import { ErrorDeNegocio, uuidV7 } from '../../src/modules/shared-kernel/public-api';
import { lecturaDeEjemplo } from '../unit/lectura/dobles';

const INICIO = new Date('2026-12-02T15:00:00.000Z');

/** La lectura de ejemplo con UUID en todos sus ids (como llegan de Contenido). */
function conUuids(c: ContenidoLectura): ContenidoLectura {
  const ids = [c.lecturaId, c.versionId, ...c.oraciones.map((o) => o.id), ...c.actividades.flatMap((a) => [a.id, ...a.items.map((i) => i.id)]), ...c.nodos.map((n) => n.id)];
  let json = JSON.stringify(c);
  for (const id of ids) json = json.split(`"${id}"`).join(`"${uuidV7()}"`);
  return JSON.parse(json) as ContenidoLectura;
}

/** Comparable: el orden de las respuestas no es parte del contrato (se buscan por ítem). */
const normal = (s: SesionLectura | null) => {
  if (!s) return null;
  const p = structuredClone(s.propsSnapshot) as SesionLectura['propsSnapshot'];
  p.respuestas.sort((a, b) => a.itemId.localeCompare(b.itemId));
  return p;
};

export function contratoSesionRepository(preparar: () => Promise<{ repo: SesionRepository }>): void {
  let repo: SesionRepository;
  let g: Guion;
  let historia: Guion;
  let minuto: number;
  const ahora = () => new Date(INICIO.getTime() + ++minuto * 60_000);
  const nueva = (guion = g, estudianteId = uuidV7()) =>
    SesionLectura.iniciar({ id: uuidV7(), estudianteId, lecturaId: guion.contenido.lecturaId, versionLecturaId: guion.contenido.versionId, asignacionId: null, esRepeticion: false, ahora: INICIO });
  const creada = async (s: SesionLectura) => {
    expect(await repo.crear(s)).toBe(true);
    return s;
  };
  const correcta = (s: SesionLectura, p: Paso): object => {
    const i = p.item;
    if (i.modalidad === 'SELECCION') return i.multiple ? { indices: i.indicesCorrectos } : { indice: i.indicesCorrectos[0] };
    if (i.modalidad === 'EVIDENCIA') return { oraciones: [i.clavesEvidencia.at(-1)] };
    if (i.modalidad === 'ORDENAMIENTO') return { orden: i.elementos.map((_, k) => ordenMostrado(i.elementos.length, `${s.id}:${i.id}`).indexOf(k)) };
    return { texto: 'Porque tenía una espina en la pata' };
  };
  const responder = (s: SesionLectura, guion: Guion, itemId: string, entrada: object, idempotencyKey = uuidV7()) =>
    s.responder(guion, { itemId, entrada, idempotencyKey, ahora: ahora(), generarId: uuidV7 });
  /** Predice (si hace falta) y responde bien las primeras n preguntas que estén en pantalla. */
  const avanzar = (s: SesionLectura, guion: Guion, n: number) => {
    if (s.estado === 'INICIADA') s.predecir(guion, { texto: 'Creo que la llama se enfermará' }, ahora());
    for (let k = 0; k < n; k++) {
      const p = s.pasoEnPantalla(guion) as Paso;
      responder(s, guion, p.item.id, correcta(s, p));
    }
  };

  beforeEach(async () => {
    ({ repo } = await preparar());
    g = new Guion(conUuids(lecturaDeEjemplo()));
    historia = new Guion(conUuids(lecturaDeEjemplo({ conHistoria: true })));
    minuto = 0;
  });

  it('crear y buscar: vuelve tal cual nació; un id que no existe (o no es UUID) no se encuentra', async () => {
    const s = await creada(nueva());
    expect(normal(await repo.buscar(s.id))).toEqual(normal(s));
    expect(await repo.buscar(uuidV7())).toBeNull();
    expect(await repo.buscar('no-es-uuid')).toBeNull();
    expect(normal(await repo.activaDe(s.estudianteId, s.lecturaId))).toEqual(normal(s));
    expect(await repo.activaDe(s.estudianteId, 'no-es-uuid')).toBeNull();
  });

  it('una sola sesión activa por niño y lectura; terminada o abandonada, se puede abrir otra', async () => {
    const s = await creada(nueva());
    expect(await repo.crear(nueva(g, s.estudianteId))).toBe(false);
    expect(await repo.crear(nueva(historia, s.estudianteId))).toBe(true);
    expect(await repo.crear(nueva(g))).toBe(true);
    s.abandonarSiInactiva(new Date(INICIO.getTime() + 8 * 24 * 3600_000));
    await repo.guardar(s);
    expect(await repo.activaDe(s.estudianteId, s.lecturaId)).toBeNull();
    expect(await repo.crear(nueva(g, s.estudianteId))).toBe(true);
  });

  it('guardar: predicción, respuestas con sus pistas, puntaje e ítem en pantalla vuelven iguales', async () => {
    const s = await creada(nueva());
    avanzar(s, g, 1);
    const sel = s.pasoEnPantalla(g) as Paso;
    responder(s, g, sel.item.id, { indice: 0 });
    s.pedirPista(g, { itemId: sel.item.id, ahora: ahora(), generarId: uuidV7 });
    responder(s, g, sel.item.id, correcta(s, sel));
    await repo.guardar(s);
    const vuelta = (await repo.buscar(s.id)) as SesionLectura;
    expect(normal(vuelta)).toEqual(normal(s));
    expect(vuelta.respuestaDe(sel.item.id)).toMatchObject({ pistasUsadas: 2, puntajeItem: 0.5, esCorrecta: true });
    expect(vuelta.respuestaDe(sel.item.id)?.usos.map((u) => u.nivel)).toEqual(['P1', 'P2']);
    expect(vuelta.propsSnapshot.itemActualId).toBe(s.pasoEnPantalla(g)?.item.id);
  });

  it('guardar por partes acumula: cada vez se carga, se avanza y se guarda solo lo nuevo', async () => {
    const s = await creada(nueva());
    let actual = s;
    for (let paso = 0; paso < 4; paso++) {
      avanzar(actual, g, 1);
      await repo.guardar(actual);
      actual = (await repo.buscar(s.id)) as SesionLectura;
      expect(actual.cambios()).toEqual({ respuestas: [], decisiones: [] });
    }
    expect(actual.respuestas).toHaveLength(4);
    expect(actual.pasoEnPantalla(g)?.numero).toBe(5);
  });

  it('la defensa, el camino en la historia y el cierre con revisión docente vuelven completos', async () => {
    const s = await creada(nueva(historia));
    avanzar(s, historia, 3);
    const inicio = s.nodoActual(historia)!;
    s.decidir(historia, { nodoId: inicio.id, opcion: 1, ahora: ahora(), generarId: uuidV7 });
    s.decidir(historia, { nodoId: s.nodoActual(historia)!.id, opcion: 0, ahora: ahora(), generarId: uuidV7 });
    avanzar(s, historia, 3);
    s.finalizar(historia, { reflexion: 'Me sorprendió el cóndor', ahora: ahora(), conDocente: true });
    await repo.guardar(s);
    const vuelta = (await repo.buscar(s.id)) as SesionLectura;
    expect(normal(vuelta)).toEqual(normal(s));
    expect(vuelta.decisiones.map((d) => d.nodoOrigenId)).toEqual([inicio.id, historia.nodoPorClave('cerro')!.id]);
    const escrita = vuelta.respuestas.find((r) => r.modalidad === 'ESCRITURA')!;
    expect(escrita.estado).toBe('PENDIENTE_REVISION');
    expect(escrita.justificacion).toMatchObject({ modalidad: 'SELECCION', opcionElegida: { indices: [0], texto: 'Porque lo dice el texto' } });
    expect(await repo.tieneFinalizada(s.estudianteId, s.lecturaId)).toBe(true);
  });

  it('la valoración docente: se encuentra por la respuesta y vuelve con su puntaje; filtra por estado', async () => {
    const s = await creada(nueva());
    avanzar(s, g, 6);
    s.finalizar(g, { reflexion: 'Fue bonita', ahora: ahora(), conDocente: true });
    await repo.guardar(s);
    const escrita = s.respuestas.find((r) => r.modalidad === 'ESCRITURA')!;
    expect((await repo.conRespuestasAbiertas([s.estudianteId], 'PENDIENTE_REVISION')).map((x) => x.id)).toEqual([s.id]);
    const docente = (await repo.buscarPorRespuesta(escrita.id)) as SesionLectura;
    docente.valorar({ respuestaId: escrita.id, docenteId: uuidV7(), nivel: 2, comentario: 'Buen trabajo', ahora: ahora() });
    await repo.guardar(docente);
    const vuelta = (await repo.buscar(s.id)) as SesionLectura;
    expect(vuelta.respuestas.find((r) => r.id === escrita.id)).toMatchObject({ estado: 'VALORADA', puntajeItem: 0.67, valoracion: { nivel: 2, comentario: 'Buen trabajo' } });
    expect(await repo.conRespuestasAbiertas([s.estudianteId], 'PENDIENTE_REVISION')).toEqual([]);
    expect((await repo.conRespuestasAbiertas([s.estudianteId, uuidV7()], 'VALORADA')).map((x) => x.id)).toEqual([s.id]);
    expect(await repo.conRespuestasAbiertas([], 'VALORADA')).toEqual([]);
    expect(await repo.buscarPorRespuesta(uuidV7())).toBeNull();
    expect(await repo.buscarPorRespuesta('no-es-uuid')).toBeNull();
  });

  it('la clave de un envío no se repite en otra respuesta: se pide reenviar y no se guarda nada de ese envío', async () => {
    const s = await creada(nueva());
    s.predecir(g, { texto: 'Algo pasará' }, ahora());
    const clave = uuidV7();
    const antes = s.pasoEnPantalla(g) as Paso;
    responder(s, g, antes.item.id, correcta(s, antes), clave);
    await repo.guardar(s);
    const sel = s.pasoEnPantalla(g) as Paso;
    responder(s, g, sel.item.id, correcta(s, sel), clave);
    await expect(repo.guardar(s)).rejects.toMatchObject({ tipo: 'CONFLICTO' });
    await expect(repo.guardar(s)).rejects.toBeInstanceOf(ErrorDeNegocio);
    const vuelta = (await repo.buscar(s.id)) as SesionLectura;
    expect(vuelta.respuestas.map((r) => r.itemId)).toEqual([antes.item.id]);
  });

  it('avanceDe: terminada gana; en curso solo si tuvo actividad desde la fecha pedida; ids que no son UUID no cuentan', async () => {
    const nino = uuidV7();
    const terminada = await creada(nueva(g, nino));
    avanzar(terminada, g, 6);
    terminada.finalizar(g, { reflexion: 'Me gustó', ahora: ahora(), conDocente: false });
    await repo.guardar(terminada);
    const otraVez = await creada(nueva(g, nino));
    avanzar(otraVez, g, 1);
    await repo.guardar(otraVez);
    const enCurso = await creada(nueva(historia, nino));
    avanzar(enCurso, historia, 1);
    await repo.guardar(enCurso);
    const lecturas = [g.contenido.lecturaId, historia.contenido.lecturaId, 'no-es-uuid'];
    expect(Object.fromEntries(await repo.avanceDe(nino, lecturas, INICIO))).toEqual({ [g.contenido.lecturaId]: 'FINALIZADA', [historia.contenido.lecturaId]: 'EN_CURSO' });
    expect(Object.fromEntries(await repo.avanceDe(nino, lecturas, new Date(INICIO.getTime() + 24 * 3600_000)))).toEqual({ [g.contenido.lecturaId]: 'FINALIZADA' });
    expect((await repo.avanceDe(uuidV7(), lecturas, INICIO)).size).toBe(0);
    expect(await repo.tieneFinalizada(nino, historia.contenido.lecturaId)).toBe(false);
  });
}
