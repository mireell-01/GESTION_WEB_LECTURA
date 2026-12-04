import { describe, expect, it } from 'vitest';

import { HORA_RESUMEN_LIMA, resumirSemana, semanaPorResumir, semanasDe } from '../../../../src/modules/reporting/domain/services/resumen-semanal';

/**
 * Nivel 1 — resumen-semanal.ts (RF-065): cuánto leyó el aula en una semana de Lima y qué semana toca resumir. El
 * resumen de la semana anterior sale desde el lunes a las 07:00 de Lima.
 */
const ACTIVIDAD = [
  { estudianteId: 'est-1', semana: '2026-11-30', lecturas: 2, minutos: 10.4, respuestas: 8 },
  { estudianteId: 'est-2', semana: '2026-11-30', lecturas: 1, minutos: 5.3, respuestas: 4 },
  { estudianteId: 'est-1', semana: '2026-11-23', lecturas: 5, minutos: 50, respuestas: 20 },
];

describe('[Reporting][Menor][Fast] Resumen semanal del aula (RF-065)', () => {
  it('suma solo la semana pedida; activos = estudiantes con alguna sesión', () => {
    expect(resumirSemana('2026-11-30', ACTIVIDAD, 25)).toEqual({
      semana: '2026-11-30',
      estudiantesActivos: 2,
      totalEstudiantes: 25,
      lecturasFinalizadas: 3,
      minutosLectura: 16,
      respuestas: 12,
    });
    expect(resumirSemana('2026-11-16', ACTIVIDAD, 25)).toMatchObject({ estudiantesActivos: 0, lecturasFinalizadas: 0, minutosLectura: 0 });
  });

  it('la semana en curso y la anterior empiezan el lunes, en hora de Lima', () => {
    expect(semanasDe(new Date('2026-12-03T15:00:00Z'))).toEqual({ actual: '2026-11-30', anterior: '2026-11-23' });
    // Lunes 03:00 UTC todavía es domingo 22:00 en Lima.
    expect(semanasDe(new Date('2026-11-30T03:00:00Z'))).toEqual({ actual: '2026-11-23', anterior: '2026-11-16' });
  });

  it('el lunes antes de las 07:00 de Lima aún no toca; desde esa hora y el resto de la semana, la anterior', () => {
    expect(HORA_RESUMEN_LIMA).toBe(7);
    expect(semanaPorResumir(new Date('2026-11-30T11:59:00Z'))).toBeNull();
    expect(semanaPorResumir(new Date('2026-11-30T12:00:00Z'))).toBe('2026-11-23');
    expect(semanaPorResumir(new Date('2026-12-01T10:00:00Z'))).toBe('2026-11-23');
    expect(semanaPorResumir(new Date('2026-12-06T20:00:00Z'))).toBe('2026-11-23');
  });
});
