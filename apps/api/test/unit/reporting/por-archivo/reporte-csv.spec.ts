import { describe, expect, it } from 'vitest';

import { celdasDe } from '../../../../src/modules/reporting/domain/services/mapa-calor';
import { celdaCsv, reporteCsv, TEXTO_MOTIVO, textoNivel } from '../../../../src/modules/reporting/domain/services/reporte-csv';

/**
 * Nivel 1 — reporte-csv.ts (RF-067): el reporte del aula en CSV (UTF-8 con BOM para Excel). Cada celda va segura: entre
 * comillas si hace falta y sin fórmulas que la hoja de cálculo pueda ejecutar.
 */
const CABECERA =
  'Estudiante,Comprensión literal (maestría),Comprensión literal (nivel),Inferencias (maestría),Inferencias (nivel),Vocabulario (maestría),Vocabulario (nivel),Pensamiento crítico (maestría),Pensamiento crítico (nivel),Argumentación (maestría),Argumentación (nivel),Última actividad,Lecturas esta semana,En riesgo';

describe('[Reporting][Core][Fast] Reporte del aula en CSV (RF-067)', () => {
  it.each([
    [null, ''],
    [12, '12'],
    ['Killa', 'Killa'],
    ['Ana, Luis', '"Ana, Luis"'],
    ['dice "hola"', '"dice ""hola"""'],
    ['dos\nlíneas', '"dos\nlíneas"'],
    ['=SUMA(A1:A9)', "'=SUMA(A1:A9)"],
    ['+51 999', "'+51 999"],
    ['-5', "'-5"],
    ['@usuario', "'@usuario"],
  ])('celda segura: %j → %j', (valor, esperado) => {
    expect(celdaCsv(valor)).toBe(esperado);
  });

  it('una fórmula con comillas queda neutralizada y entre comillas', () => {
    expect(celdaCsv('=HIPERVINCULO("x")')).toBe('"\'=HIPERVINCULO(""x"")"');
  });

  it('el nivel con su nombre del CNEB; sin nivel, «Aún descubriendo»', () => {
    expect(textoNivel('A')).toBe('A (Logrado)');
    expect(textoNivel('C')).toBe('C (En inicio)');
    expect(textoNivel(null)).toBe('Aún descubriendo');
    expect(TEXTO_MOTIVO).toEqual({ SIN_ACTIVIDAD: '7 días o más sin actividad', HABILIDADES_EN_INICIO: '2 o más habilidades en inicio' });
  });

  it('BOM, cabecera con las cinco habilidades y una fila por estudiante, con fin de línea de Windows', () => {
    const csv = reporteCsv([
      {
        alias: 'Killa',
        avatar: 'vicuña',
        celdas: celdasDe([{ habilidad: 'LIT', valor: 90, items: 6 }]),
        ultimaActividad: new Date('2026-12-03T03:00:00Z'),
        lecturasSemana: 3,
        motivosRiesgo: ['SIN_ACTIVIDAD', 'HABILIDADES_EN_INICIO'],
      },
      { alias: '=Pancho', celdas: celdasDe([]), ultimaActividad: null, lecturasSemana: 0, motivosRiesgo: [] },
    ]);
    expect(csv.startsWith('﻿')).toBe(true);
    expect(csv.slice(1).split('\r\n')).toEqual([
      CABECERA,
      'Killa,90,AD (Destacado),,Aún descubriendo,,Aún descubriendo,,Aún descubriendo,,Aún descubriendo,2026-12-02,3,Sí: 7 días o más sin actividad; 2 o más habilidades en inicio',
      "'=Pancho,,Aún descubriendo,,Aún descubriendo,,Aún descubriendo,,Aún descubriendo,,Aún descubriendo,Sin actividad,0,No",
      '',
    ]);
    expect(csv).not.toContain('vicuña');
  });

  it('sin estudiantes, solo la cabecera básica', () => {
    expect(reporteCsv([])).toBe('﻿Estudiante,Última actividad,Lecturas esta semana,En riesgo\r\n');
  });
});
