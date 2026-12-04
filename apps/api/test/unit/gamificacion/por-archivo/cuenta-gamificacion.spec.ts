import { describe, expect, it } from 'vitest';

import { CuentaGamificacion, EstadoCuenta } from '../../../../src/modules/gamificacion/domain/entities/cuenta-gamificacion';
import { RetoDiario } from '../../../../src/modules/gamificacion/domain/entities/reto-diario';
import { EVENTOS_GAMIFICACION } from '../../../../src/modules/gamificacion/domain/events/eventos-gamificacion';
import { idDeterminista } from '../../../../src/modules/gamificacion/domain/services/id-origen';
import { PARAMETROS_POR_DEFECTO as P } from '../../../../src/modules/gamificacion/domain/services/parametros';
import { RACHA_VACIA } from '../../../../src/modules/gamificacion/domain/services/racha';
import { CATALOGO } from '../dobles';

/**
 * Nivel 1 — entities/cuenta-gamificacion.ts (RF-056 a RF-061, RN-10 a RN-13): el agregado que convierte logros en
 * asientos, insignias, racha y reto, y deja anotados los cambios para guardar y los eventos para después.
 */
const AHORA = new Date('2026-12-02T15:00:00Z');
const HOY = '2026-12-02';
const estado = (cambios: Partial<EstadoCuenta> = {}): EstadoCuenta => ({
  estudianteId: 'nino-1', hoy: HOY, puntosTotales: 0, puntosHoy: 0, ganadas: new Set(), avances: new Map(), racha: { ...RACHA_VACIA }, reto: null, ...cambios,
});
const cuenta = (cambios: Partial<EstadoCuenta> = {}) => new CuentaGamificacion(estado(cambios), CATALOGO, P, AHORA);
const nombres = (c: CuentaGamificacion) => c.eventosPendientes().map((e) => e.nombreEvento);

describe('[Gamificacion][Core][Fast] Cuenta de gamificación del niño', () => {
  it('cada otorgamiento deja un asiento con su motivo y fecha de Lima; sin cambios, no hay nada que guardar', () => {
    const c = cuenta();
    expect(c.cambios()).toEqual({ asientos: [], insignias: [], avances: [], racha: null, reto: null });
    expect(c.otorgarPuntos('ITEM_CORRECTO', 10, 'r-1')).toBe(10);
    expect(c.puntosTotales).toBe(10);
    expect(c.cambios().asientos).toEqual([{ motivo: 'ITEM_CORRECTO', puntos: 10, origenId: 'r-1', fechaLima: HOY }]);
  });

  it('repetir da el 25 % y el tope del día corta; llegado al tope no deja asientos en 0 (RN-10, RN-12)', () => {
    const c = cuenta({ puntosHoy: 290 });
    expect(c.otorgarPuntos('LECTURA_COMPLETADA', 20, 's-1', true)).toBe(5);
    expect(c.otorgarPuntos('ITEM_CORRECTO', 10, 'r-1')).toBe(5);
    expect(c.otorgarPuntos('ITEM_CORRECTO', 10, 'r-2')).toBe(0);
    expect(c.cambios().asientos.map((a) => a.puntos)).toEqual([5, 5]);
  });

  it('al cruzar un umbral de nivel lector lo anuncia una vez, con el niño y sus puntos (RF-057)', () => {
    const c = cuenta({ puntosTotales: 95 });
    c.otorgarPuntos('ITEM_CORRECTO', 10, 'r-1');
    c.otorgarPuntos('ITEM_CORRECTO', 10, 'r-2');
    const [evento] = c.eventosPendientes();
    expect(nombres(c)).toEqual([EVENTOS_GAMIFICACION.NIVEL_LECTOR_SUBIDO]);
    expect(evento).toMatchObject({ agregadoId: 'nino-1', ocurreEn: AHORA, datos: { estudianteId: 'nino-1', nivelAnterior: 0, nivelNuevo: 1, puntos: 105 } });
  });

  it('contar: suma 1 hasta la meta, otorga la insignia una sola vez e ignora las ya ganadas (RN-13)', () => {
    const c = cuenta({ avances: new Map([['i-detective', 4]]), ganadas: new Set(['i-primera']) });
    c.contar('EVIDENCIAS', 'r-5');
    c.contar('EVIDENCIAS', 'r-6');
    c.contar('LECTURAS', 's-1');
    const cambios = c.cambios();
    expect(cambios.avances).toEqual([{ insigniaId: 'i-detective', avance: 5 }]);
    expect(cambios.insignias.map((i) => [i.insignia.codigo, i.origenId])).toEqual([['DETECTIVE_EVIDENCIAS', 'r-5']]);
    expect(nombres(c)).toEqual([EVENTOS_GAMIFICACION.INSIGNIA_OTORGADA]);
  });

  it('un día de lectura: la racha cambia; a los 3 días suma su bono con un origen fijo por niño y día', () => {
    const c = cuenta({ racha: { dias: 2, mejor: 2, ultimaFecha: '2026-12-01', comodinSemana: null } });
    c.registrarDiaLector('s-1');
    const cambios = c.cambios();
    expect(cambios.racha).toEqual({ dias: 3, mejor: 3, ultimaFecha: HOY, comodinSemana: null });
    expect(cambios.asientos).toEqual([{ motivo: 'RACHA_3', puntos: 10, origenId: idDeterminista('racha', 'nino-1', HOY), fechaLima: HOY }]);
  });

  it('otro logro el mismo día no cambia la racha ni da bono', () => {
    const c = cuenta({ racha: { dias: 3, mejor: 3, ultimaFecha: HOY, comodinSemana: null } });
    c.registrarDiaLector('s-2');
    expect(c.cambios()).toMatchObject({ racha: null, asientos: [] });
  });

  it('a los 7 días gana "Lector Perseverante" (y su bono)', () => {
    const c = cuenta({ racha: { dias: 6, mejor: 6, ultimaFecha: '2026-12-01', comodinSemana: null } });
    c.registrarDiaLector('s-7');
    expect(c.cambios().insignias.map((i) => i.insignia.codigo)).toEqual(['LECTOR_PERSEVERANTE']);
    expect(c.cambios().asientos.map((a) => a.motivo)).toEqual(['RACHA_7']);
  });

  it('el reto: sin reto o de otro día no avanza; completarlo da sus puntos, se anuncia y cuenta para la racha', () => {
    expect(cuenta().cambios().reto).toBeNull();
    const deAyer = RetoDiario.proponer({ id: 'reto-0', estudianteId: 'nino-1', fecha: '2026-12-01', habilidad: 'INF', lectura: null });
    const c0 = cuenta({ reto: deAyer });
    c0.avanzarReto('INF');
    expect(c0.cambios().reto).toBeNull();

    const reto = RetoDiario.desdePersistencia({ ...deAyer.datos, id: 'reto-1', fecha: HOY, avance: 2 });
    const c = cuenta({ reto });
    c.avanzarReto('LIT');
    expect(c.cambios().reto).toBeNull();
    c.avanzarReto('INF');
    expect(c.cambios().reto?.datos.estado).toBe('COMPLETADO');
    expect(c.cambios().asientos[0]).toMatchObject({ motivo: 'RETO_DEL_DIA', puntos: 15, origenId: 'reto-1' });
    expect(c.cambios().racha).toMatchObject({ dias: 1, ultimaFecha: HOY });
    expect(nombres(c)).toContain(EVENTOS_GAMIFICACION.RETO_COMPLETADO);
  });

  it('nivel de habilidad: la insignia pide su nivel o más; el mundo, su número', () => {
    const c = cuenta();
    c.alcanzarNivelHabilidad('INF', 'A', 'm-1');
    c.alcanzarNivelHabilidad('LIT', 'AD', 'm-2');
    c.completarMundo(1, 'mundo-1');
    expect(c.cambios().insignias).toEqual([]);
    c.alcanzarNivelHabilidad('INF', 'AD', 'm-3');
    c.completarMundo(2, 'mundo-2');
    c.completarMundo(2, 'mundo-2b');
    expect(c.cambios().insignias.map((i) => [i.insignia.codigo, i.origenId, i.otorgadaEn])).toEqual([
      ['MAESTRO_INFERENCIAS', 'm-3', AHORA],
      ['RANGO_DETECTIVE', 'mundo-2', AHORA],
    ]);
  });

  it('cambios y eventos se entregan como copias', () => {
    const c = cuenta();
    c.otorgarPuntos('ITEM_CORRECTO', 10, 'r-1');
    c.cambios().asientos.pop();
    c.eventosPendientes().pop();
    expect(c.cambios().asientos).toHaveLength(1);
  });
});
