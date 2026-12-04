/**
 * Pruebas de CONTRATO de los puertos de persistencia de Progreso: el perfil lector (5 maestrías con bloqueo optimista
 * por versión e historial por origen) y las recomendaciones vigentes. Se corren contra los dobles en memoria (Nivel 1)
 * y contra los adaptadores Prisma con PostgreSQL real (Nivel 2).
 */
import { beforeEach, expect, it } from 'vitest';

import type { PerfilRepository, RecomendacionRepository } from '../../src/modules/progreso/application/ports/progreso.ports';
import { PerfilLector } from '../../src/modules/progreso/domain/entities/perfil-lector';
import { MaestriaDesactualizadaError } from '../../src/modules/progreso/domain/errors/errores-progreso';
import type { Recomendacion } from '../../src/modules/progreso/domain/services/recomendador';
import { Habilidad, uuidV7 } from '../../src/modules/shared-kernel/public-api';

const AHORA = new Date('2026-10-22T15:00:00Z');
const id = () => uuidV7();
const TRES = { LIT: 3, INF: 3, VOC: 3, CRI: 3, ARG: 3 };

function iniciado(estudianteId: string, diagnosticoId = id()): PerfilLector {
  const p = PerfilLector.nuevo(estudianteId);
  p.iniciarConDiagnostico({ maestrias: { LIT: 70, INF: 33.333, VOC: 60, CRI: 50, ARG: 40 }, items: TRES, diagnosticoId, ahora: AHORA });
  return p;
}
const item = (p: PerfilLector, habilidad: Habilidad, origenId = id()) =>
  p.registrar({ habilidad, puntajeItem: 1, nivelDificultad: 3, origen: 'ITEM', origenId, ahora: new Date(AHORA.getTime() + 60_000) });
const foto = (p: PerfilLector) => p.todas().map(({ habilidad, valor, itemsContados, version }) => ({ habilidad, valor, itemsContados, version }));

export function contratoPerfilRepository(preparar: () => Promise<{ repo: PerfilRepository }>): void {
  let repo: PerfilRepository;
  beforeEach(async () => {
    ({ repo } = await preparar());
  });

  it('un estudiante sin perfil, o un id mal formado, no tiene perfil', async () => {
    expect(await repo.buscar(id())).toBeNull();
    expect(await repo.buscar('no-es-uuid')).toBeNull();
  });

  it('guarda el perfil inicial con sus 5 maestrías (a 2 decimales) y lo reconstruye igual', async () => {
    const est = id();
    const p = iniciado(est);
    await repo.guardar(p);
    expect(p.cambios()).toEqual([]);
    const leido = await repo.buscar(est);
    expect(leido?.estaPersistido).toBe(true);
    expect(foto(leido as PerfilLector)).toEqual(foto(p));
    expect(leido?.de('INF')).toMatchObject({ valor: 33.33, itemsContados: 3, version: 1, actualizadoEn: AHORA });
  });

  it('el historial recuerda qué origen ya movió la maestría (idempotencia)', async () => {
    const diagnostico = id();
    await repo.guardar(iniciado(id(), diagnostico));
    expect(await repo.yaAplicado('DIAGNOSTICO', diagnostico)).toBe(true);
    expect(await repo.yaAplicado('ITEM', diagnostico)).toBe(false);
    expect(await repo.yaAplicado('DIAGNOSTICO', id())).toBe(false);
  });

  it('crear dos veces el perfil del mismo estudiante choca: el segundo debe recalcular', async () => {
    const est = id();
    await repo.guardar(iniciado(est));
    await expect(repo.guardar(iniciado(est))).rejects.toThrow(MaestriaDesactualizadaError);
  });

  it('bloqueo optimista: si otro guardó la misma habilidad antes, choca; otra habilidad no', async () => {
    const est = id();
    await repo.guardar(iniciado(est));
    const [a, b, c] = (await Promise.all([repo.buscar(est), repo.buscar(est), repo.buscar(est)])) as PerfilLector[];
    item(a as PerfilLector, 'INF');
    await repo.guardar(a as PerfilLector);
    item(b as PerfilLector, 'INF');
    await expect(repo.guardar(b as PerfilLector)).rejects.toThrow(MaestriaDesactualizadaError);
    item(c as PerfilLector, 'LIT');
    await repo.guardar(c as PerfilLector);

    const final = (await repo.buscar(est)) as PerfilLector;
    expect(final.de('INF')).toMatchObject({ itemsContados: 4, version: 2, valor: a?.de('INF').valor });
    expect(final.de('LIT')).toMatchObject({ itemsContados: 4, version: 2 });
    expect(final.de('VOC')).toMatchObject({ itemsContados: 3, version: 1 });
  });

  it('un ítem guardado queda en el historial con su origen', async () => {
    const est = id();
    const p = iniciado(est);
    await repo.guardar(p);
    const respuesta = id();
    item(p, 'VOC', respuesta);
    await repo.guardar(p);
    expect(await repo.yaAplicado('ITEM', respuesta)).toBe(true);
    expect((await repo.buscar(est))?.de('VOC').version).toBe(2);
  });
}

const recomendacion = (tipo: Recomendacion['tipo'], cambios: Partial<Recomendacion> = {}): Recomendacion => ({
  tipo, lecturaId: id(), asignacionId: null, mision: null, habilidad: null, motivo: 'Para seguir leyendo', ...cambios,
});
const vista = ({ tipo, lecturaId, asignacionId, habilidad }: Recomendacion) => ({ tipo, lecturaId, asignacionId, habilidad });

export function contratoRecomendacionRepository(preparar: () => Promise<{ repo: RecomendacionRepository }>): void {
  let repo: RecomendacionRepository;
  beforeEach(async () => {
    ({ repo } = await preparar());
  });

  it('sin recomendaciones guardadas, no hay vigentes', async () => {
    expect(await repo.vigentes(id())).toEqual([]);
  });

  it('guarda las vigentes en su orden de prioridad y devuelve solo lo que identifica a cada una', async () => {
    const est = id();
    const lista = [
      recomendacion('ASIGNACION_DOCENTE', { asignacionId: id() }),
      recomendacion('LECTURA_MISION'),
      recomendacion('LECTURA_HABILIDAD_DEBIL', { habilidad: 'INF', motivo: 'x'.repeat(400) }),
    ];
    await repo.reemplazar(est, lista, AHORA);
    expect(await repo.vigentes(est)).toEqual(lista.map(vista));
  });

  it('reemplazar deja vigentes solo las nuevas y no toca las de otro estudiante', async () => {
    const [ana, beto] = [id(), id()];
    await repo.reemplazar(ana, [recomendacion('LECTURA_MISION'), recomendacion('LECTURA_HABILIDAD_DEBIL', { habilidad: 'LIT' })], AHORA);
    const deBeto = [recomendacion('REFUERZO', { habilidad: 'CRI' })];
    await repo.reemplazar(beto, deBeto, AHORA);
    const nuevas = [recomendacion('LECTURA_HABILIDAD_DEBIL', { habilidad: 'VOC' })];
    await repo.reemplazar(ana, nuevas, AHORA);
    expect(await repo.vigentes(ana)).toEqual(nuevas.map(vista));
    expect(await repo.vigentes(beto)).toEqual(deBeto.map(vista));
    await repo.reemplazar(ana, [], AHORA);
    expect(await repo.vigentes(ana)).toEqual([]);
  });
}
