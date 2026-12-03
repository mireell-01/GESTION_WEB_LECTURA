import { describe, expect, it } from 'vitest';

import { habilidadDelReto, habilidadesPorDebilidad, META_RETO, MINUTOS_RETO, RetoDiario } from '../../../../src/modules/gamificacion/domain/entities/reto-diario';

/** Nivel 1 — entities/reto-diario.ts (RF-060, RN-18): un reto por día a la habilidad más débil, que se completa con 3 aciertos. */
const AHORA = new Date('2026-12-02T15:00:00Z');
const nuevo = (lectura: { id: string; titulo: string } | null = null) =>
  RetoDiario.proponer({ id: 'reto-1', estudianteId: 'nino-1', fecha: '2026-12-02', habilidad: 'INF', lectura });

describe('[Gamificacion][Core][Fast] Reto del día (RF-060, RN-18)', () => {
  it('pide 3 respuestas bien hechas, unos 5 minutos', () => {
    expect([META_RETO, MINUTOS_RETO]).toEqual([3, 5]);
  });

  it('las habilidades van de la más débil a la más fuerte; empate y sin datos: el orden del SRS', () => {
    expect(habilidadesPorDebilidad(null)).toEqual(['LIT', 'INF', 'VOC', 'CRI', 'ARG']);
    expect(habilidadesPorDebilidad({ LIT: 80, INF: 30, VOC: 30, CRI: 90, ARG: 10 })).toEqual(['ARG', 'INF', 'VOC', 'LIT', 'CRI']);
    expect(habilidadDelReto({ LIT: 50, INF: 50, VOC: 50, CRI: 50, ARG: 50 })).toBe('LIT');
    expect(habilidadDelReto({ LIT: 70, INF: 60 } as never)).toBe('VOC');
  });

  it('se propone sin avance; desde la base se copia (cambiar el original no lo altera)', () => {
    expect(nuevo().datos).toEqual({ id: 'reto-1', estudianteId: 'nino-1', fecha: '2026-12-02', habilidad: 'INF', meta: 3, avance: 0, estado: 'PROPUESTO', completadoEn: null, lectura: null });
    const datos = { ...nuevo().datos, avance: 2 };
    const reto = RetoDiario.desdePersistencia(datos);
    datos.avance = 0;
    expect(reto.datos.avance).toBe(2);
    expect(reto.id).toBe('reto-1');
  });

  it('avanza solo con su habilidad; al tercer acierto se completa y después ya no cambia', () => {
    const reto = nuevo();
    expect(reto.registrarAcierto('LIT', AHORA)).toBe('NADA');
    expect(reto.registrarAcierto('INF', AHORA)).toBe('AVANZO');
    expect(reto.registrarAcierto('INF', AHORA)).toBe('AVANZO');
    expect(reto.registrarAcierto('INF', AHORA)).toBe('COMPLETADO');
    expect(reto.datos).toMatchObject({ avance: 3, estado: 'COMPLETADO', completadoEn: AHORA });
    expect(reto.registrarAcierto('INF', new Date())).toBe('NADA');
    expect(reto.datos).toMatchObject({ avance: 3, completadoEn: AHORA });
  });

  it('un reto vencido no avanza', () => {
    const vencido = RetoDiario.desdePersistencia({ ...nuevo().datos, estado: 'VENCIDO' });
    expect(vencido.registrarAcierto('INF', AHORA)).toBe('NADA');
    expect(vencido.datos.avance).toBe(0);
  });

  it('el cuento se sugiere una vez y solo mientras siga propuesto', () => {
    const sinCuento = nuevo();
    expect(sinCuento.sugerir({ id: 'l-1', titulo: 'El zorro' })).toBe(true);
    expect(sinCuento.sugerir({ id: 'l-2', titulo: 'Otro' })).toBe(false);
    expect(sinCuento.datos.lectura).toEqual({ id: 'l-1', titulo: 'El zorro' });
    const completado = RetoDiario.desdePersistencia({ ...nuevo().datos, estado: 'COMPLETADO' });
    expect(completado.sugerir({ id: 'l-1', titulo: 'El zorro' })).toBe(false);
  });
});
