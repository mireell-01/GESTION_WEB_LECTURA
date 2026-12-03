import { describe, expect, it } from 'vitest';

import { comodinDeEstaSemana, comodinDisponible, EstadoRacha, RACHA_VACIA, rachaVigente, registrarDia } from '../../../../src/modules/gamificacion/domain/services/racha';

/**
 * Nivel 1 — racha.ts (RF-061): días seguidos con lectura, con un comodín por semana (lunes a domingo) que cubre un día
 * perdido. Semana de prueba: lunes 30/11/2026 a domingo 06/12/2026.
 */
const seguidos = (...fechas: string[]) => fechas.reduce<EstadoRacha>((r, f) => registrarDia(r, f).racha, RACHA_VACIA);

describe('[Gamificacion][Core][Fast] Racha de días con lectura (RF-061)', () => {
  it('el primer día empieza en 1; el día siguiente suma', () => {
    const primero = registrarDia(RACHA_VACIA, '2026-11-30');
    expect(primero).toEqual({ racha: { dias: 1, mejor: 1, ultimaFecha: '2026-11-30', comodinSemana: null }, cambio: 'REINICIO' });
    expect(registrarDia(primero.racha, '2026-12-01')).toMatchObject({ racha: { dias: 2, mejor: 2 }, cambio: 'SUMA' });
  });

  it('otro logro el mismo día o uno atrasado no cambia nada (y devuelve la misma racha)', () => {
    const r = seguidos('2026-11-30', '2026-12-01');
    expect(registrarDia(r, '2026-12-01')).toEqual({ racha: r, cambio: 'IGUAL' });
    expect(registrarDia(r, '2026-11-29').racha).toBe(r);
  });

  it('un día perdido lo cubre el comodín de esa semana una sola vez; el segundo, reinicia', () => {
    const r = seguidos('2026-11-30', '2026-12-01');
    const conComodin = registrarDia(r, '2026-12-03');
    expect(conComodin).toEqual({ racha: { dias: 3, mejor: 3, ultimaFecha: '2026-12-03', comodinSemana: '2026-11-30' }, cambio: 'COMODIN' });
    const otraVez = registrarDia(conComodin.racha, '2026-12-05');
    expect(otraVez).toEqual({ racha: { dias: 1, mejor: 3, ultimaFecha: '2026-12-05', comodinSemana: '2026-11-30' }, cambio: 'REINICIO' });
  });

  it('valor límite: el comodín es de la semana del día perdido (un lunes perdido usa el de la semana nueva)', () => {
    const domingo = seguidos('2026-12-05', '2026-12-06');
    const usada = { ...domingo, comodinSemana: '2026-11-30' };
    expect(registrarDia(usada, '2026-12-08')).toMatchObject({ cambio: 'COMODIN', racha: { dias: 3, comodinSemana: '2026-12-07' } });
    const sabado = { ...seguidos('2026-12-04', '2026-12-05'), comodinSemana: '2026-11-30' };
    expect(registrarDia(sabado, '2026-12-07')).toMatchObject({ cambio: 'REINICIO', racha: { dias: 1 } });
  });

  it('dos días perdidos reinician aunque quede comodín', () => {
    expect(registrarDia(seguidos('2026-11-30'), '2026-12-03')).toMatchObject({ cambio: 'REINICIO', racha: { dias: 1, comodinSemana: null } });
  });

  it('la racha que ve hoy: la misma si leyó hoy o ayer, o si el comodín cubre ayer; si no, 0', () => {
    const r = seguidos('2026-11-30', '2026-12-01');
    expect(rachaVigente(RACHA_VACIA, '2026-12-01')).toBe(0);
    expect(rachaVigente(r, '2026-12-01')).toBe(2);
    expect(rachaVigente(r, '2026-12-02')).toBe(2);
    expect(rachaVigente(r, '2026-12-03')).toBe(2);
    expect(rachaVigente({ ...r, comodinSemana: '2026-11-30' }, '2026-12-03')).toBe(0);
    expect(rachaVigente(r, '2026-12-04')).toBe(0);
  });

  it('el comodín de esta semana está disponible hasta que se usa', () => {
    expect(comodinDeEstaSemana(RACHA_VACIA, '2026-12-02')).toBe(true);
    expect(comodinDeEstaSemana({ ...RACHA_VACIA, comodinSemana: '2026-11-30' }, '2026-12-06')).toBe(false);
    expect(comodinDisponible({ ...RACHA_VACIA, comodinSemana: '2026-11-30' }, '2026-12-07')).toBe(true);
  });
});
