import { describe, expect, it } from 'vitest';

import { EVENTOS_ESCUELA } from '../../../../src/modules/escuela/domain/events/eventos-escuela';

/** Nivel 1 — eventos-escuela.ts: nombres únicos con el prefijo del módulo (los registra la auditoría). */
describe('[Escuela][Menor][Fast] Eventos de Escuela', () => {
  const nombres = Object.values(EVENTOS_ESCUELA);

  it('son únicos y llevan el prefijo "escuela."', () => {
    expect(new Set(nombres).size).toBe(nombres.length);
    for (const n of nombres) expect(n).toMatch(/^escuela\.[A-Z][A-Za-z]+$/);
  });

  it('incluye la creación de aulas, matrículas y mensajitos', () => {
    expect(EVENTOS_ESCUELA.AULA_CREADA).toBe('escuela.AulaCreada');
    expect(EVENTOS_ESCUELA.ESTUDIANTE_MATRICULADO).toBe('escuela.EstudianteMatriculado');
    expect(EVENTOS_ESCUELA.MENSAJE_DOCENTE_ENVIADO).toBe('escuela.MensajeDocenteEnviado');
  });
});
