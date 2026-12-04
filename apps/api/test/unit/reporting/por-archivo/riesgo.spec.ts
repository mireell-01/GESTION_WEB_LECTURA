import { describe, expect, it } from 'vitest';

import { celdasDe } from '../../../../src/modules/reporting/domain/services/mapa-calor';
import { DIAS_SIN_ACTIVIDAD, evaluarRiesgo, HABILIDADES_EN_INICIO_RIESGO } from '../../../../src/modules/reporting/domain/services/riesgo';

/**
 * Nivel 1 — riesgo.ts (RF-065): un estudiante está en riesgo con 7 días o más sin actividad o con 2 habilidades (o más)
 * en nivel C. Quien nunca empezó cuenta desde su matrícula.
 */
const AHORA = new Date('2026-12-03T15:00:00.000Z');
const haceDias = (d: number) => new Date(AHORA.getTime() - d * 86_400_000);
const enInicio = (...habilidades: string[]) => celdasDe(habilidades.map((habilidad) => ({ habilidad, valor: 20, items: 5 })));
const base = { ultimaActividad: haceDias(1), matriculadoEn: haceDias(60), celdas: enInicio(), ahora: AHORA };

describe('[Reporting][Core][Fast] Estudiantes en riesgo (RF-065)', () => {
  it('7 días sin actividad y 2 habilidades en inicio', () => {
    expect([DIAS_SIN_ACTIVIDAD, HABILIDADES_EN_INICIO_RIESGO]).toEqual([7, 2]);
  });

  it('con actividad reciente y sin dificultades, no está en riesgo', () => {
    expect(evaluarRiesgo(base)).toEqual({ enRiesgo: false, motivos: [], diasSinActividad: 1, habilidadesEnInicio: [] });
  });

  it('desde el séptimo día sin actividad sí (6,9 días todavía no)', () => {
    expect(evaluarRiesgo({ ...base, ultimaActividad: haceDias(7) })).toMatchObject({ enRiesgo: true, motivos: ['SIN_ACTIVIDAD'], diasSinActividad: 7 });
    expect(evaluarRiesgo({ ...base, ultimaActividad: haceDias(6.9) })).toMatchObject({ enRiesgo: false, diasSinActividad: 6 });
  });

  it('quien nunca empezó cuenta desde su matrícula: un aula nueva no aparece entera en riesgo', () => {
    expect(evaluarRiesgo({ ...base, ultimaActividad: null, matriculadoEn: haceDias(2) })).toEqual({ enRiesgo: false, motivos: [], diasSinActividad: null, habilidadesEnInicio: [] });
    expect(evaluarRiesgo({ ...base, ultimaActividad: null, matriculadoEn: haceDias(10) })).toMatchObject({ enRiesgo: true, motivos: ['SIN_ACTIVIDAD'], diasSinActividad: null });
  });

  it('con 2 habilidades en inicio sí; con una sola no', () => {
    expect(evaluarRiesgo({ ...base, celdas: enInicio('INF') })).toMatchObject({ enRiesgo: false, habilidadesEnInicio: ['INF'] });
    expect(evaluarRiesgo({ ...base, celdas: enInicio('ARG', 'LIT') })).toMatchObject({ enRiesgo: true, motivos: ['HABILIDADES_EN_INICIO'], habilidadesEnInicio: ['LIT', 'ARG'] });
  });

  it('los dos motivos a la vez, en orden', () => {
    expect(evaluarRiesgo({ ...base, ultimaActividad: haceDias(30), celdas: enInicio('LIT', 'INF', 'VOC') }).motivos).toEqual(['SIN_ACTIVIDAD', 'HABILIDADES_EN_INICIO']);
  });

  it('si el reloj de otro equipo adelanta la actividad, cuenta 0 días (nunca negativo)', () => {
    expect(evaluarRiesgo({ ...base, ultimaActividad: new Date(AHORA.getTime() + 3_600_000) }).diasSinActividad).toBe(0);
  });
});
