import { describe, expect, it } from 'vitest';

import { cuentoDelDia } from '../../../../src/modules/gamificacion/application/use-cases/logros.use-case';
import { EVENTOS_GAMIFICACION } from '../../../../src/modules/gamificacion/domain/events/eventos-gamificacion';
import type { AvanceLectura, DatosItemRespondido, FichaLecturaPublicada } from '../../../../src/modules/shared-kernel/public-api';
import { crearEntornoGamificacion } from '../dobles';

/**
 * Nivel 1 — logros.use-case.ts (SAD §6, RF-056 a RF-061): cada evento del niño se convierte en puntos, insignias, racha
 * y reto una sola vez; los eventos de Gamificación se publican después de guardar. Y el cuento del reto del día.
 */
const NINO = 'nino-1';
const ficha = (id: string, nivelDificultad: number, titulo = id): FichaLecturaPublicada => ({ id, titulo, rangoEdad: 'R2', nivelDificultad, tematica: 'valores', habilidadesObjetivo: ['INF'] });
const item = (cambios: Partial<DatosItemRespondido> = {}): DatosItemRespondido => ({
  estudianteId: NINO, respuestaId: 'resp-1', sesionId: 's-1', lecturaId: 'l-1', itemId: 'i-1', habilidad: 'INF', nivelDificultad: 1,
  esCorrecta: true, pistasUsadas: 0, puntajeItem: 1, esRepeticion: false, palabras: null, modalidad: 'SELECCION', ...cambios,
});

function preparar() {
  const e = crearEntornoGamificacion();
  e.identidad.perfiles.set(NINO, { alias: 'Puma', avatar: 'panda', rangoEdad: 'R3' });
  return e;
}

describe('[Gamificacion][Core][Fast] Cuento del reto del día', () => {
  it('sin lecturas no hay cuento', () => {
    expect(cuentoDelDia([], new Map(), '2026-12-02')).toBeNull();
  });

  it('la más sencilla que aún no terminó (a igual dificultad, por título en español)', () => {
    const fichas = [ficha('dificil', 3), ficha('b', 1, 'Ñandú'), ficha('a', 1, 'Nube')];
    expect(cuentoDelDia(fichas, new Map(), '2026-12-02')).toEqual({ id: 'a', titulo: 'Nube' });
    expect(cuentoDelDia(fichas, new Map<string, AvanceLectura>([['a', 'FINALIZADA']]), '2026-12-02')).toEqual({ id: 'b', titulo: 'Ñandú' });
    expect(cuentoDelDia(fichas, new Map<string, AvanceLectura>([['a', 'EN_CURSO']]), '2026-12-02')?.id).toBe('a');
  });

  it('si ya las leyó todas, una para releer que cambia de un día al siguiente', () => {
    const fichas = [ficha('a', 1), ficha('b', 2)];
    const todas = new Map<string, AvanceLectura>([['a', 'FINALIZADA'], ['b', 'FINALIZADA']]);
    const hoy = cuentoDelDia(fichas, todas, '2026-12-02')?.id;
    const manana = cuentoDelDia(fichas, todas, '2026-12-03')?.id;
    expect(new Set([hoy, manana])).toEqual(new Set(['a', 'b']));
    expect(cuentoDelDia(fichas, todas, '2026-12-04')?.id).toBe(hoy);
  });
});

describe('[Gamificacion][Core][Fast] Logros del niño (RF-056 a RF-061)', () => {
  it('una respuesta equivocada no hace nada: ni puntos ni reto del día (RN-10)', async () => {
    const e = preparar();
    await e.logros.alItem(item({ esCorrecta: false }));
    expect(e.repo.asientos).toEqual([]);
    expect(e.repo.retos.size).toBe(0);
  });

  it('una respuesta bien hecha propone el reto de hoy si no existía y suma sus puntos', async () => {
    const e = preparar();
    await e.logros.alItem(item());
    expect(e.repo.retos.size).toBe(1);
    expect(e.repo.motivos(NINO)).toEqual(['ITEM_CORRECTO:10']);
  });

  it('la abierta usa la edad del niño: a los 10–12 años pide 10 palabras', async () => {
    const e = preparar();
    await e.logros.alItem(item({ respuestaId: 'r-9', esCorrecta: null, palabras: 9 }));
    await e.logros.alItem(item({ respuestaId: 'r-10', esCorrecta: null, palabras: 10 }));
    expect(e.repo.motivos(NINO)).toEqual(['RESPUESTA_ABIERTA:10']);
  });

  it('las evidencias cuentan solo si es correcta, de evidencia y no repetida', async () => {
    const e = preparar();
    await e.logros.alItem(item({ respuestaId: 'a', modalidad: 'EVIDENCIA' }));
    await e.logros.alItem(item({ respuestaId: 'b', modalidad: 'EVIDENCIA', esRepeticion: true }));
    await e.logros.alItem(item({ respuestaId: 'c' }));
    expect(e.repo.avances.get(NINO)?.get('i-detective')).toBe(1);
  });

  it('una lectura sin sesión no se aplica', async () => {
    const e = preparar();
    await e.logros.alLecturaFinalizada({ estudianteId: NINO, lecturaId: 'l-1' });
    expect(e.repo.aplicados.size).toBe(0);
  });

  it('subir al mismo nivel dos veces suma una sola vez (mismo id del logro); una habilidad desconocida se ignora', async () => {
    const e = preparar();
    const subida = { estudianteId: NINO, habilidad: 'INF', nivelAnterior: 'B', nivelNuevo: 'A' };
    await e.logros.alNivelSubido(subida);
    await e.logros.alNivelSubido(subida);
    await e.logros.alNivelSubido({ ...subida, habilidad: 'MAT' });
    expect(e.repo.motivos(NINO)).toEqual(['SUBIDA_NIVEL_CNEB:50']);
  });

  it('maestría: sin valor, con menos de 5 ítems o sin insignia que le corresponda, ni siquiera se abre la cuenta', async () => {
    const e = preparar();
    await e.logros.alMaestria({ estudianteId: NINO, habilidad: 'INF' });
    await e.logros.alMaestria({ estudianteId: NINO, habilidad: 'INF', valorNuevo: 95, itemsContados: 4 });
    await e.logros.alMaestria({ estudianteId: NINO, habilidad: 'LIT', valorNuevo: 95, itemsContados: 5 });
    await e.logros.alMaestria({ estudianteId: NINO, habilidad: 'INF', valorNuevo: 70, itemsContados: 5 });
    expect(e.repo.aplicados.size).toBe(0);
    await e.logros.alMaestria({ estudianteId: NINO, habilidad: 'INF', valorNuevo: 90, itemsContados: 5 });
    expect([...(e.repo.ganadas.get(NINO)?.keys() ?? [])]).toEqual(['i-maestro']);
  });

  it('los eventos de Gamificación se publican después de guardar y no se repiten si el evento llega dos veces', async () => {
    const e = preparar();
    await e.logros.alMundo({ estudianteId: NINO, mundoCompletado: 2 });
    await e.logros.alMundo({ estudianteId: NINO, mundoCompletado: 2 });
    await e.logros.alMundo({ estudianteId: NINO, mundoCompletado: 2.5 });
    expect(e.bus.nombres()).toEqual([EVENTOS_GAMIFICACION.INSIGNIA_OTORGADA]);
  });

  it('el reto de hoy ya propuesto se devuelve tal cual', async () => {
    const e = preparar();
    const primero = await e.logros.retoDeHoy(NINO, '2026-10-21');
    e.maestria.valores.set(NINO, { LIT: 0, INF: 100, VOC: 100, CRI: 100, ARG: 100 });
    expect(await e.logros.retoDeHoy(NINO, '2026-10-21')).toBe(primero);
  });
});
