/**
 * Prueba de CONTRATO del puerto AventuraRepository (RF-030 a RF-033): los 5 mundos, el progreso del niño (creado una
 * vez, avance condicional para no desbloquear dos veces, celebración una sola vez), las misiones por mundo y edad (orden
 * único, reordenar en una transacción) y el estado de cada misión. Corre contra el doble y contra PostgreSQL.
 */
import { beforeEach, expect, it } from 'vitest';

import type { AventuraRepository, MundoCatalogo } from '../../src/modules/aventura/application/ports/aventura.repository';
import { Mision } from '../../src/modules/aventura/domain/entities/mision';
import { ProgresoAventura } from '../../src/modules/aventura/domain/entities/progreso-aventura';
import { RangoEdad, uuidV7 } from '../../src/modules/shared-kernel/public-api';

const AHORA = new Date('2026-12-02T15:00:00.000Z');
const DESPUES = new Date('2026-12-03T15:00:00.000Z');

export function contratoAventuraRepository(preparar: () => Promise<{ repo: AventuraRepository }>): void {
  let repo: AventuraRepository;
  let mundos: MundoCatalogo[];
  const mundo = (numero: number) => mundos.find((m) => m.numero === numero) as MundoCatalogo;
  const mision = (numero: number, rangoEdad: RangoEdad, orden: number, lecturaIds: string[] = [uuidV7()], titulo = `Misión ${orden}`) =>
    Mision.crear({ id: uuidV7(), mundoId: mundo(numero).id, rangoEdad, orden, datos: { titulo, descripcion: 'Lee y descubre', lecturaIds } });
  const guardar = async (...lista: Mision[]) => {
    for (const m of lista) await repo.guardarMision(m);
    return lista;
  };
  const resumen = (m: Mision) => ({ id: m.id, mundoId: m.mundoId, rangoEdad: m.rangoEdad, orden: m.orden, titulo: m.titulo, descripcion: m.descripcion, lecturaIds: m.lecturaIds });

  beforeEach(async () => {
    ({ repo } = await preparar());
    mundos = await repo.mundos();
  });

  it('los 5 mundos del SRS, por número, cada uno con sus habilidades foco', async () => {
    expect(mundos.map((m) => m.numero)).toEqual([1, 2, 3, 4, 5]);
    expect(new Set(mundos.map((m) => m.id)).size).toBe(5);
    expect(mundos.every((m) => m.nombre.length > 0 && m.habilidadesFoco.length > 0)).toBe(true);
    expect(mundo(1).habilidadesFoco).toEqual(['LIT', 'VOC']);
  });

  it('el progreso se crea una sola vez (gana el primero) y vuelve igual', async () => {
    const nino = uuidV7();
    expect(await repo.progreso(nino)).toBeNull();
    const enDos = ProgresoAventura.posicionar(nino, mundos, 2, AHORA);
    expect(await repo.crearProgreso(enDos)).toBe(true);
    expect(await repo.crearProgreso(ProgresoAventura.posicionar(nino, mundos, 1, DESPUES))).toBe(false);
    expect((await repo.progreso(nino))?.mundos).toEqual(enDos.mundos);
    expect(await repo.progreso(uuidV7())).toBeNull();
  });

  it('avanzar: completa el mundo disponible y abre el siguiente; repetido, no hace nada', async () => {
    const nino = uuidV7();
    await repo.crearProgreso(ProgresoAventura.posicionar(nino, mundos, 1, AHORA));
    const paso = [{ mundoId: mundo(1).id, completadoEn: DESPUES }, { mundoId: mundo(2).id, desbloqueadoEn: DESPUES }] as const;
    expect(await repo.avanzarMundo(nino, paso[0], paso[1])).toBe(true);
    expect(await repo.avanzarMundo(nino, paso[0], paso[1])).toBe(false);
    const p = await repo.progreso(nino);
    expect(p?.mundos.map((m) => m.estado)).toEqual(['COMPLETADO', 'DISPONIBLE', 'BLOQUEADO', 'BLOQUEADO', 'BLOQUEADO']);
    expect(p?.estadoDe(mundo(1).id)).toMatchObject({ completadoEn: DESPUES });
    expect(p?.estadoDe(mundo(2).id)).toMatchObject({ desbloqueadoEn: DESPUES, celebradoEn: null });
  });

  it('completar el último mundo no abre otro', async () => {
    const nino = uuidV7();
    await repo.crearProgreso(ProgresoAventura.posicionar(nino, mundos, 5, AHORA));
    expect(await repo.avanzarMundo(nino, { mundoId: mundo(5).id, completadoEn: DESPUES }, null)).toBe(true);
    expect((await repo.progreso(nino))?.actual).toBeNull();
  });

  it('la celebración se marca una sola vez y solo en mundos ya abiertos', async () => {
    const nino = uuidV7();
    await repo.crearProgreso(ProgresoAventura.posicionar(nino, mundos, 1, AHORA));
    await repo.avanzarMundo(nino, { mundoId: mundo(1).id, completadoEn: AHORA }, { mundoId: mundo(2).id, desbloqueadoEn: AHORA });
    await repo.marcarCelebrado(nino, mundo(2).id, DESPUES);
    await repo.marcarCelebrado(nino, mundo(2).id, new Date('2026-12-09T00:00:00Z'));
    await repo.marcarCelebrado(nino, mundo(3).id, DESPUES);
    await repo.marcarCelebrado(nino, 'no-es-un-mundo', DESPUES);
    const p = await repo.progreso(nino);
    expect(p?.estadoDe(mundo(2).id)?.celebradoEn).toEqual(DESPUES);
    expect(p?.estadoDe(mundo(3).id)?.celebradoEn).toBeNull();
    expect(p?.porCelebrar()).toEqual([]);
  });

  it('misiones: por mundo y edad en orden, con sus lecturas en el orden elegido; se actualizan', async () => {
    const lecturas = [uuidV7(), uuidV7(), uuidV7()];
    const [segunda, primera] = await guardar(mision(1, 'R2', 2), mision(1, 'R2', 1, lecturas), mision(1, 'R3', 1), mision(2, 'R2', 1));
    expect((await repo.misiones(mundo(1).id, 'R2')).map(resumen)).toEqual([resumen(primera!), resumen(segunda!)]);
    expect((await repo.mision(primera!.id))?.lecturaIds).toEqual(lecturas);

    primera!.actualizar({ titulo: 'El cóndor   viajero', descripcion: '', lecturaIds: [lecturas[2]!, lecturas[0]!] });
    await repo.guardarMision(primera!);
    expect(resumen((await repo.mision(primera!.id))!)).toMatchObject({ titulo: 'El cóndor viajero', descripcion: '', lecturaIds: [lecturas[2], lecturas[0]] });
    expect(await repo.mision(uuidV7())).toBeNull();
    expect(await repo.mision('no-es-uuid')).toBeNull();
    expect(await repo.misiones('no-es-uuid', 'R2')).toEqual([]);
  });

  it('cuenta las misiones de cada mundo para una edad', async () => {
    await guardar(mision(1, 'R2', 1), mision(1, 'R2', 2), mision(2, 'R2', 1), mision(1, 'R1', 1));
    expect(await repo.contarMisiones('R2')).toEqual(new Map([[mundo(1).id, 2], [mundo(2).id, 1]]));
    expect(await repo.contarMisiones('R3')).toEqual(new Map());
  });

  it('dos misiones del mismo mundo y edad no comparten posición: la segunda se rechaza y no queda guardada', async () => {
    const [original] = await guardar(mision(1, 'R2', 1));
    const choca = mision(1, 'R2', 1, [uuidV7()], 'Otra misión');
    await expect(repo.guardarMision(choca)).rejects.toMatchObject({ tipo: 'CONFLICTO' });
    expect((await repo.misiones(mundo(1).id, 'R2')).map((m) => m.id)).toEqual([original!.id]);
  });

  it('reordenar intercambia posiciones en una sola transacción', async () => {
    const [a, b, c] = await guardar(mision(1, 'R2', 1), mision(1, 'R2', 2), mision(1, 'R2', 3));
    a!.moverA(3);
    c!.moverA(1);
    await repo.reordenar([a!, c!]);
    expect((await repo.misiones(mundo(1).id, 'R2')).map((m) => m.id)).toEqual([c!.id, b!.id, a!.id]);
  });

  it('las misiones que contienen una lectura, para esa edad, por mundo y posición', async () => {
    const lectura = uuidV7();
    const [enDosSegunda, enUno, enDosPrimera] = await guardar(mision(2, 'R2', 2, [uuidV7(), lectura]), mision(1, 'R2', 1, [lectura]), mision(2, 'R2', 1, [lectura]), mision(1, 'R3', 1, [lectura]), mision(3, 'R2', 1));
    expect((await repo.misionesConLectura(lectura, 'R2')).map((m) => m.id)).toEqual([enUno!.id, enDosPrimera!.id, enDosSegunda!.id]);
    expect(await repo.misionesConLectura(uuidV7(), 'R2')).toEqual([]);
    expect(await repo.misionesConLectura('no-es-uuid', 'R2')).toEqual([]);
  });

  it('el estado de cada misión del niño se guarda y cambia; las completadas se cuentan por mundo y edad', async () => {
    const nino = uuidV7();
    const otro = uuidV7();
    const [m1, m2, m3, deR3] = await guardar(mision(1, 'R2', 1), mision(1, 'R2', 2), mision(2, 'R2', 1), mision(1, 'R3', 1));
    expect(await repo.estadosMision(nino, [])).toEqual(new Map());
    await repo.guardarEstadoMision(nino, m1!.id, 'EN_CURSO', AHORA);
    await repo.guardarEstadoMision(nino, m1!.id, 'COMPLETADA', DESPUES);
    await repo.guardarEstadoMision(nino, m2!.id, 'EN_CURSO', AHORA);
    await repo.guardarEstadoMision(nino, m3!.id, 'COMPLETADA', AHORA);
    await repo.guardarEstadoMision(nino, deR3!.id, 'COMPLETADA', AHORA);
    await repo.guardarEstadoMision(otro, m2!.id, 'COMPLETADA', AHORA);
    expect(await repo.estadosMision(nino, [m1!.id, m2!.id, uuidV7()])).toEqual(new Map([[m1!.id, 'COMPLETADA'], [m2!.id, 'EN_CURSO']]));
    expect(await repo.completadasPorMundo(nino, 'R2')).toEqual(new Map([[mundo(1).id, 1], [mundo(2).id, 1]]));
    expect(await repo.completadasPorMundo(nino, 'R1')).toEqual(new Map());
  });
}
