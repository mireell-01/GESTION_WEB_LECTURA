/**
 * Prueba de CONTRATO de los puertos del asistente (RF-072, RF-074, SRS §7): una conversación por sesión, cada
 * intercambio se guarda solo si nadie se adelantó, se borran las vencidas con sus turnos y la activación guarda el
 * último cambio. Corre contra los dobles y contra PostgreSQL.
 */
import { beforeEach, expect, it } from 'vitest';

import type { ActivacionRepository, ConversacionRepository } from '../../src/modules/asistente/application/ports/asistente.ports';
import { Conversacion, MAX_INTERCAMBIOS } from '../../src/modules/asistente/domain/entities/conversacion';
import { uuidV7 } from '../../src/modules/shared-kernel/public-api';

const INICIO = new Date('2026-12-03T15:00:00.000Z');
const min = (n: number) => new Date(INICIO.getTime() + n * 60_000);

export function contratoConversacionRepository(preparar: () => Promise<{ repo: ConversacionRepository }>): void {
  let repo: ConversacionRepository;
  beforeEach(async () => {
    ({ repo } = await preparar());
  });
  const nueva = (ahora = INICIO) => Conversacion.iniciar({ id: uuidV7(), estudianteId: uuidV7(), sesionLecturaId: uuidV7(), ahora });
  const intercambio = (c: Conversacion, n: number) => {
    const previos = c.intercambios;
    const turnos = c.registrar({ texto: `pregunta ${n}`, filtrado: false }, { texto: `guía ${n}`, filtrado: n % 2 === 0 }, min(n));
    return repo.registrarIntercambio(c, previos, turnos);
  };

  it('crea una sola conversación por sesión y la devuelve igual', async () => {
    const c = nueva();
    expect(await repo.crear(c)).toBe(true);
    const otra = Conversacion.iniciar({ id: uuidV7(), estudianteId: c.estudianteId, sesionLecturaId: c.sesionLecturaId, ahora: INICIO });
    expect(await repo.crear(otra)).toBe(false);
    expect((await repo.deSesion(c.sesionLecturaId))?.snapshot).toEqual(c.snapshot);
    expect(await repo.deSesion(uuidV7())).toBeNull();
  });

  it('guarda cada intercambio con sus turnos en orden', async () => {
    const c = nueva();
    await repo.crear(c);
    expect(await intercambio(c, 1)).toBe(true);
    expect(await intercambio(c, 2)).toBe(true);
    const leida = await repo.deSesion(c.sesionLecturaId);
    expect(leida?.turnos.map((t) => [t.orden, t.emisor, t.texto, t.filtrado])).toEqual([
      [1, 'ESTUDIANTE', 'pregunta 1', false],
      [2, 'ASISTENTE', 'guía 1', false],
      [3, 'ESTUDIANTE', 'pregunta 2', false],
      [4, 'ASISTENTE', 'guía 2', true],
    ]);
    expect(leida?.snapshot).toEqual(c.snapshot);
  });

  it('RF-074: si otro mensaje se adelantó, no guarda nada', async () => {
    const c = nueva();
    await repo.crear(c);
    const copia = (await repo.deSesion(c.sesionLecturaId)) as Conversacion;
    expect(await intercambio(c, 1)).toBe(true);
    expect(await intercambio(copia, 1)).toBe(false);
    const leida = await repo.deSesion(c.sesionLecturaId);
    expect(leida?.intercambios).toBe(1);
    expect(leida?.turnos).toHaveLength(2);
  });

  it('al décimo intercambio queda cerrada', async () => {
    const c = nueva();
    await repo.crear(c);
    for (let n = 1; n <= MAX_INTERCAMBIOS; n++) expect(await intercambio(c, n)).toBe(true);
    const leida = (await repo.deSesion(c.sesionLecturaId)) as Conversacion;
    expect(leida.agotada).toBe(true);
    expect(leida.snapshot.cerradaEn).toEqual(min(MAX_INTERCAMBIOS));
    expect(leida.turnos).toHaveLength(2 * MAX_INTERCAMBIOS);
  });

  it('SRS §7: borra solo las conversaciones vencidas, con sus turnos', async () => {
    const vieja = nueva(new Date(INICIO.getTime() - 31 * 86_400_000));
    const reciente = nueva();
    await repo.crear(vieja);
    await repo.crear(reciente);
    await intercambio(vieja, 1);
    expect(await repo.borrarVencidas(INICIO)).toBe(1);
    expect(await repo.deSesion(vieja.sesionLecturaId)).toBeNull();
    expect(await repo.deSesion(reciente.sesionLecturaId)).not.toBeNull();
    expect(await repo.borrarVencidas(INICIO)).toBe(0);
  });
}

export function contratoActivacionRepository(preparar: () => Promise<{ repo: ActivacionRepository }>): void {
  let repo: ActivacionRepository;
  beforeEach(async () => {
    ({ repo } = await preparar());
  });

  it('sin cambios, el asistente está desactivado', async () => {
    const id = uuidV7();
    expect(await repo.activo(id)).toBe(false);
    expect(await repo.estados([id])).toEqual(new Map());
    expect(await repo.estados([])).toEqual(new Map());
  });

  it('RF-072: gana el último cambio, para uno o varios estudiantes', async () => {
    const [a, b, c] = [uuidV7(), uuidV7(), uuidV7()];
    await repo.guardar({ estudianteIds: [a, b], activo: true, cambiadoPor: uuidV7(), rol: 'DOCENTE', ahora: INICIO });
    await repo.guardar({ estudianteIds: [b], activo: false, cambiadoPor: uuidV7(), rol: 'FAMILIAR', ahora: min(1) });
    expect(await repo.activo(a)).toBe(true);
    expect(await repo.activo(b)).toBe(false);
    expect(await repo.estados([a, b, c])).toEqual(new Map([[a, true], [b, false]]));
  });
}
