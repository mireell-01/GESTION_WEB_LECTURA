import { describe, expect, expectTypeOf, it } from 'vitest';

import type { PasaporteVista, PuestoCopaVista, RecompensaVista } from '../../../../src/modules/gamificacion/application/dto/gamificacion.dto';
import { vistaReto } from '../../../../src/modules/gamificacion/application/dto/gamificacion.dto';
import { RetoDiario } from '../../../../src/modules/gamificacion/domain/entities/reto-diario';

/**
 * Nivel 1 — dto/gamificacion.dto.ts: lo que ve el niño. El reto del día con sus minutos y puntos (fechas en ISO), y la
 * forma del pasaporte y la Copa (en la Copa solo alias y avatar, nunca nombres).
 */
describe('[Gamificacion][Menor][Fast] Vistas de Gamificación', () => {
  it('el reto del día: sus datos, 5 minutos, los puntos que da y la fecha en ISO al completarse', () => {
    const reto = RetoDiario.proponer({ id: 'reto-1', estudianteId: 'nino-1', fecha: '2026-12-02', habilidad: 'VOC', lectura: { id: 'l-1', titulo: 'El cóndor' } });
    expect(vistaReto(reto, 15)).toEqual({
      id: 'reto-1', fecha: '2026-12-02', habilidad: 'VOC', meta: 3, avance: 0, estado: 'PROPUESTO', minutos: 5, puntos: 15, completadoEn: null,
      lectura: { id: 'l-1', titulo: 'El cóndor' },
    });
    for (let i = 0; i < 3; i++) reto.registrarAcierto('VOC', new Date('2026-12-02T16:00:00Z'));
    expect(vistaReto(reto, 15)).toMatchObject({ estado: 'COMPLETADO', avance: 3, completadoEn: '2026-12-02T16:00:00.000Z' });
  });

  it('la vista no expone a qué niño pertenece el reto', () => {
    const reto = RetoDiario.proponer({ id: 'r', estudianteId: 'nino-secreto', fecha: '2026-12-02', habilidad: 'LIT', lectura: null });
    expect(JSON.stringify(vistaReto(reto, 15))).not.toContain('nino-secreto');
  });

  it('la Copa muestra alias, avatar, accesorio y puntos (sin nombres ni ids); el pasaporte, sus secciones', () => {
    expectTypeOf<keyof PuestoCopaVista>().toEqualTypeOf<'posicion' | 'alias' | 'avatar' | 'accesorio' | 'puntos' | 'soyYo'>();
    expectTypeOf<RecompensaVista['tipo']>().toEqualTypeOf<'PERSONAJE' | 'ACCESORIO'>();
    expectTypeOf<keyof PasaporteVista>().toEqualTypeOf<
      'alias' | 'avatar' | 'puntos' | 'nivel' | 'monedas' | 'racha' | 'insignias' | 'mundos' | 'lecturas' | 'ultimosPuntos' | 'recompensas' | 'puestas'
    >();
  });
});
