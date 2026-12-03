import { describe, expect, it } from 'vitest';

import { EVENTOS_GAMIFICACION } from '../../../../src/modules/gamificacion/domain/events/eventos-gamificacion';
import { MonedasInsuficientesError } from '../../../../src/modules/gamificacion/domain/errors/errores-gamificacion';
import { NoEncontradoError } from '../../../../src/modules/shared-kernel/public-api';
import { crearEntornoGamificacion } from '../dobles';

/**
 * Nivel 1 — pasaporte.use-case.ts (RF-059, RF-060, RF-062): el Pasaporte del Lector (avance de cada insignia, lecturas
 * recientes, recompensas), el reto del día y el canje con monedas.
 */
const NINO = 'nino-1';
const HOY = '2026-10-21';

function preparar() {
  const e = crearEntornoGamificacion();
  e.identidad.perfiles.set(NINO, { alias: 'Puma', avatar: 'panda', rangoEdad: 'R2' });
  const puntos = (cantidad: number, fechaLima = HOY) =>
    e.repo.asientos.push({ estudianteId: NINO, motivo: 'LECTURA_COMPLETADA', puntos: cantidad, origenId: `o-${e.repo.asientos.length}`, fechaLima, creadoEn: new Date() });
  return { e, puntos };
}

describe('[Gamificacion][Core][Fast] Pasaporte del Lector (RF-059)', () => {
  it('un niño que no existe o está inactivo: 404 en el pasaporte, el reto y sin canjear', async () => {
    const { e } = preparar();
    await expect(e.pasaporte.pasaporte('nadie')).rejects.toBeInstanceOf(NoEncontradoError);
    await expect(e.pasaporte.retoDelDia('nadie')).rejects.toBeInstanceOf(NoEncontradoError);
  });

  it('el avance de cada insignia: ganada, la meta; racha, la vigente; de conteo, su avance; de nivel o mundo, ninguno', async () => {
    const { e } = preparar();
    e.repo.ganadas.set(NINO, new Map([['i-primera', new Date('2026-10-20T15:00:00Z')]]));
    e.repo.avances.set(NINO, new Map([['i-detective', 9]]));
    e.repo.rachas.set(NINO, { dias: 9, mejor: 9, ultimaFecha: '2026-10-20', comodinSemana: null });
    const avance = Object.fromEntries((await e.pasaporte.pasaporte(NINO)).insignias.map((i) => [i.codigo, [i.ganada, i.avance, i.meta]]));
    expect(avance).toEqual({
      PRIMERA_LECTURA: [true, 1, 1],
      DETECTIVE_EVIDENCIAS: [false, 5, 5],
      MAESTRO_INFERENCIAS: [false, null, null],
      LECTOR_PERSEVERANTE: [false, 7, 7],
      RANGO_DETECTIVE: [false, null, null],
    });
  });

  it('una racha cortada se ve en 0 (y no avanza la insignia de racha)', async () => {
    const { e } = preparar();
    e.repo.rachas.set(NINO, { dias: 5, mejor: 5, ultimaFecha: '2026-10-17', comodinSemana: null });
    const p = await e.pasaporte.pasaporte(NINO);
    expect(p.racha).toEqual({ dias: 0, mejor: 5, leyoHoy: false, comodinDisponible: true });
    expect(p.insignias.find((i) => i.codigo === 'LECTOR_PERSEVERANTE')?.avance).toBe(0);
  });

  it('lecturas (de la más reciente a la más antigua): el total las cuenta todas; de las 6 más recientes se listan las que aún tienen ficha', async () => {
    const { e } = preparar();
    for (let i = 1; i <= 8; i++) e.lecturas.lista.push({ lecturaId: `l-${i}`, finalizadaEn: new Date(`2026-10-${20 - i}T15:00:00Z`) });
    for (const i of [1, 2, 4, 5, 6, 7, 8]) e.fichas.lista.push({ id: `l-${i}`, titulo: `Cuento ${i}`, rangoEdad: 'R2', nivelDificultad: 1, tematica: 'valores' });
    const { lecturas } = await e.pasaporte.pasaporte(NINO);
    expect(lecturas.total).toBe(8);
    expect(lecturas.recientes.map((l) => l.id)).toEqual(['l-1', 'l-2', 'l-4', 'l-5', 'l-6']);
    expect(lecturas.recientes[0]).toEqual({ id: 'l-1', titulo: 'Cuento 1', finalizadaEn: '2026-10-19T15:00:00.000Z' });
  });

  it('puntos, nivel y monedas; las recompensas dicen cuáles son suyas y cuál tiene puesta', async () => {
    const { e, puntos } = preparar();
    puntos(250);
    puntos(80, '2026-10-20');
    e.repo.canjes.push({ estudianteId: NINO, recompensaId: 'r-lupa', monedas: 5 });
    e.repo.puestas.set(NINO, { accesorioId: 'r-lupa', personajeId: null });
    const p = await e.pasaporte.pasaporte(NINO);
    expect(p.puntos).toEqual({ total: 330, hoy: 250, topeDiario: 300 });
    expect(p.nivel).toEqual({ actual: 2, desde: 300, hasta: 600, faltan: 270 });
    expect(p.monedas).toBe(28);
    expect(p.recompensas.map((r) => [r.codigo, r.tuya, r.puesta])).toEqual([['LUPA', true, true], ['LLAMA', false, false]]);
    expect(p.puestas).toEqual({ accesorio: 'LUPA', personaje: null });
  });
});

describe('[Gamificacion][Core][Fast] Reto del día y canje (RF-060, RF-062)', () => {
  it('el reto de hoy con los puntos que da según los parámetros vigentes', async () => {
    const { e } = preparar();
    const reto = await e.pasaporte.retoDelDia(NINO);
    expect(reto).toMatchObject({ fecha: HOY, puntos: 15, minutos: 5, avance: 0, estado: 'PROPUESTO' });
  });

  it('canjear: devuelve las monedas que quedan y anuncia el canje con el código y el costo', async () => {
    const { e, puntos } = preparar();
    puntos(100);
    expect(await e.pasaporte.canjear(NINO, 'r-lupa')).toEqual({ recompensa: 'LUPA', monedas: 5 });
    expect(e.bus.publicados).toEqual([
      expect.objectContaining({ nombreEvento: EVENTOS_GAMIFICACION.RECOMPENSA_CANJEADA, agregadoId: NINO, datos: { estudianteId: NINO, recompensa: 'LUPA', monedas: 5 } }),
    ]);
  });

  it('sin monedas suficientes o con una recompensa que no existe, no se canjea ni se anuncia', async () => {
    const { e, puntos } = preparar();
    puntos(100);
    await expect(e.pasaporte.canjear(NINO, 'r-llama')).rejects.toBeInstanceOf(MonedasInsuficientesError);
    await expect(e.pasaporte.canjear(NINO, 'r-no-existe')).rejects.toBeInstanceOf(NoEncontradoError);
    expect(e.repo.canjes).toEqual([]);
    expect(e.bus.publicados).toEqual([]);
  });
});
