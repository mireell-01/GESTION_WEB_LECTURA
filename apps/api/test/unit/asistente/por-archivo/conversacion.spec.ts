import { describe, expect, it } from 'vitest';

import { Conversacion, DIAS_RETENCION, LimiteIntercambiosError, MAX_INTERCAMBIOS } from '../../../../src/modules/asistente/domain/entities/conversacion';
import { ErrorDeNegocio } from '../../../../src/modules/shared-kernel/public-api';

/** Nivel 1 — conversacion.ts: el agregado del diálogo con el asistente (RF-074: 10 intercambios; SRS §7: 30 días). */
const INICIO = new Date('2026-12-03T15:00:00.000Z');
const min = (n: number) => new Date(INICIO.getTime() + n * 60_000);
const nueva = () => Conversacion.iniciar({ id: 'conv-1', estudianteId: 'nino-1', sesionLecturaId: 'sesion-1', ahora: INICIO });
const nino = (n: number) => ({ texto: `pregunta ${n}`, filtrado: false });
const guia = (n: number) => ({ texto: `guía ${n}`, filtrado: false });

describe('[Asistente][Core][Fast] Conversacion: una por sesión, hasta 10 intercambios', () => {
  it('fija el límite de 10 intercambios y la retención de 30 días', () => {
    expect(MAX_INTERCAMBIOS).toBe(10);
    expect(DIAS_RETENCION).toBe(30);
  });

  it('empieza vacía, abierta y vence a los 30 días', () => {
    const c = nueva();
    expect(c.snapshot).toEqual({
      id: 'conv-1',
      estudianteId: 'nino-1',
      sesionLecturaId: 'sesion-1',
      intercambios: 0,
      iniciadaEn: INICIO,
      cerradaEn: null,
      expiraEn: new Date('2027-01-02T15:00:00.000Z'),
      turnos: [],
    });
    expect([c.id, c.estudianteId, c.sesionLecturaId, c.intercambios, c.restantes, c.agotada]).toEqual(['conv-1', 'nino-1', 'sesion-1', 0, 10, false]);
  });

  it('cada intercambio guarda primero al niño y luego al asistente, numerados', () => {
    const c = nueva();
    expect(c.registrar(nino(1), guia(1), min(1))).toEqual([
      { orden: 1, emisor: 'ESTUDIANTE', texto: 'pregunta 1', filtrado: false, creadoEn: min(1) },
      { orden: 2, emisor: 'ASISTENTE', texto: 'guía 1', filtrado: false, creadoEn: min(1) },
    ]);
    const [, respuesta] = c.registrar({ texto: 'otra', filtrado: true }, { texto: 'segura', filtrado: true }, min(2));
    expect(respuesta).toMatchObject({ orden: 4, emisor: 'ASISTENTE', filtrado: true });
    expect(c.turnos.map((t) => t.orden)).toEqual([1, 2, 3, 4]);
    expect([c.intercambios, c.restantes]).toEqual([2, 8]);
  });

  it('RF-074: al décimo se cierra y el undécimo es un conflicto', () => {
    const c = nueva();
    for (let n = 1; n < MAX_INTERCAMBIOS; n++) c.registrar(nino(n), guia(n), min(n));
    expect(c.snapshot.cerradaEn).toBeNull();
    c.registrar(nino(10), guia(10), min(10));
    expect([c.agotada, c.restantes, c.snapshot.cerradaEn]).toEqual([true, 0, min(10)]);
    expect(() => c.registrar(nino(11), guia(11), min(11))).toThrow(LimiteIntercambiosError);
    expect(c.turnos).toHaveLength(2 * MAX_INTERCAMBIOS);

    const error = new LimiteIntercambiosError();
    expect(error).toBeInstanceOf(ErrorDeNegocio);
    expect([error.message, error.tipo]).toEqual(['El asistente ya respondió 10 veces en esta lectura', 'CONFLICTO']);
  });

  it('al reconstruirla desde la base ordena sus turnos sin tocar la lista recibida', () => {
    const c = nueva();
    c.registrar(nino(1), guia(1), min(1));
    const desordenados = [...c.snapshot.turnos].reverse();
    const r = Conversacion.reconstruir({ ...c.snapshot, turnos: desordenados });
    expect(r.turnos.map((t) => t.orden)).toEqual([1, 2]);
    expect(desordenados.map((t) => t.orden)).toEqual([2, 1]);
    expect(Conversacion.reconstruir({ ...c.snapshot, intercambios: 12 }).restantes).toBe(0);
  });
});
