import { describe, expect, it } from 'vitest';

import { vistaPerfil } from '../../../../src/modules/progreso/application/dto/progreso.dto';
import { PerfilLector } from '../../../../src/modules/progreso/domain/entities/perfil-lector';

/**
 * Nivel 1 — dto/progreso.dto.ts: el perfil lector que ve el niño (RF-052, RF-054, RN-08). Cada habilidad con su barra
 * redondeada, su nivel CNEB solo desde 5 ítems ("Aún descubriendo" antes) y si conviene reforzarla; su nivel de
 * lectura sale del promedio y su edad.
 */
const AHORA = new Date('2026-10-22T15:00:00Z');
const DESPUES = new Date('2026-10-23T09:30:00Z');

describe('[Progreso][Core][Fast] Vista del perfil lector', () => {
  it('sin nada medido: las 5 habilidades por descubrir, sin nivel de lectura ni fecha', () => {
    const vista = vistaPerfil(PerfilLector.nuevo('nino-1'), 'R2');
    expect(vista.habilidades.map((h) => h.codigo)).toEqual(['LIT', 'INF', 'VOC', 'CRI', 'ARG']);
    expect(vista.habilidades.every((h) => h.valor === 0 && h.nivel === null && h.etiqueta === 'Aún descubriendo' && !h.aReforzar)).toBe(true);
    expect(vista).toMatchObject({ nivelLectura: null, conDatos: false, actualizadoEn: null });
  });

  it('con datos: etiqueta del nivel CNEB desde 5 ítems, barra redondeada, refuerzo y fecha del último cambio', () => {
    const perfil = PerfilLector.nuevo('nino-1');
    perfil.iniciarConDiagnostico({
      maestrias: { LIT: 90, INF: 30, VOC: 70, CRI: 66.6, ARG: 50 },
      items: { LIT: 5, INF: 5, VOC: 4, CRI: 5, ARG: 5 },
      diagnosticoId: 'd-1',
      ahora: AHORA,
    });
    perfil.registrar({ habilidad: 'ARG', puntajeItem: 0.5, nivelDificultad: 2, origen: 'ITEM', origenId: 'r-1', ahora: DESPUES });
    const vista = vistaPerfil(perfil, 'R2');
    const de = (codigo: string) => vista.habilidades.find((h) => h.codigo === codigo);

    expect(de('LIT')).toEqual({ codigo: 'LIT', valor: 90, itemsContados: 5, nivel: 'AD', etiqueta: 'Destacado', aReforzar: false });
    expect(de('INF')).toEqual({ codigo: 'INF', valor: 30, itemsContados: 5, nivel: 'C', etiqueta: 'En inicio', aReforzar: true });
    expect(de('VOC')).toMatchObject({ valor: 70, itemsContados: 4, nivel: null, etiqueta: 'Aún descubriendo', aReforzar: false });
    expect(de('CRI')).toMatchObject({ valor: 67, nivel: 'A', etiqueta: 'Logrado' });
    expect(de('ARG')?.itemsContados).toBe(6);
    expect(vista.conDatos).toBe(true);
    expect(vista.actualizadoEn).toBe(DESPUES.toISOString());
  });

  it('el nivel de lectura parte del de su edad y se ajusta con el promedio (acotado de 1 a 5)', () => {
    const conPromedio = (valor: number) => {
      const p = PerfilLector.nuevo('n');
      p.iniciarConDiagnostico({ maestrias: { LIT: valor, INF: valor, VOC: valor, CRI: valor, ARG: valor }, items: { LIT: 5 }, diagnosticoId: null, ahora: AHORA });
      return p;
    };
    expect(vistaPerfil(conPromedio(50), 'R2').nivelLectura).toBe(2);
    expect(vistaPerfil(conPromedio(90), 'R3').nivelLectura).toBe(5);
    expect(vistaPerfil(conPromedio(10), 'R1').nivelLectura).toBe(1);
  });
});
