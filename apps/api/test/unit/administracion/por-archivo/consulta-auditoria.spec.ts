import { describe, expect, it } from 'vitest';

import {
  cursorDe,
  filtroAuditoria,
  inicioRetencion,
  POR_PAGINA,
  RETENCION_AUDITORIA_ANIOS,
} from '../../../../src/modules/administracion/domain/services/consulta-auditoria';

/**
 * Nivel 1 — consulta-auditoria.ts (RF-077): retención de 2 años (con valores límite, incluido el 29 de febrero), los
 * filtros de la consulta (fechas de Lima, acción conocida, actor UUID, recurso sin espacios) y el cursor de páginas.
 */
const UUID = '0192f000-0000-7000-8000-00000000a001';

describe('[Administracion][Core][Fast] Retención y página de la auditoría (RF-077)', () => {
  it('se conserva 2 años y se muestra de 50 en 50', () => {
    expect(RETENCION_AUDITORIA_ANIOS).toBe(2);
    expect(POR_PAGINA).toBe(50);
  });

  it('el inicio de la retención es la misma fecha y hora de hace 2 años', () => {
    expect(inicioRetencion(new Date('2026-12-03T10:20:30.400Z'))).toEqual(new Date('2024-12-03T10:20:30.400Z'));
    expect(inicioRetencion(new Date('2026-01-01T00:00:00.000Z'))).toEqual(new Date('2024-01-01T00:00:00.000Z'));
  });

  it('valor límite: desde un 29 de febrero, dos años antes no existe y pasa al 1 de marzo', () => {
    expect(inicioRetencion(new Date('2028-02-29T12:00:00Z'))).toEqual(new Date('2026-03-01T12:00:00Z'));
  });

  it('no cambia la fecha que recibe', () => {
    const ahora = new Date('2026-12-03T10:00:00Z');
    inicioRetencion(ahora);
    expect(ahora).toEqual(new Date('2026-12-03T10:00:00Z'));
  });
});

describe('[Administracion][Core][Fast] Filtros de la consulta de auditoría (RF-077)', () => {
  it('sin filtros: todo vacío', () => {
    expect(filtroAuditoria({})).toEqual({ desde: null, hasta: null, accion: null, actorId: null, recursoTipo: null, recursoId: null, antesDe: null });
  });

  it('una fecha sola se toma en hora de Lima: "desde" al empezar el día y "hasta" al terminarlo', () => {
    const f = filtroAuditoria({ desde: '2026-12-01', hasta: '2026-12-01' });
    expect(f.desde).toEqual(new Date('2026-12-01T05:00:00.000Z'));
    expect(f.hasta).toEqual(new Date('2026-12-02T04:59:59.999Z'));
  });

  it('una fecha con hora se respeta tal cual', () => {
    const f = filtroAuditoria({ desde: '2026-12-01T10:00:00Z', hasta: '2026-12-01T11:00:00Z' });
    expect(f.desde).toEqual(new Date('2026-12-01T10:00:00Z'));
    expect(f.hasta).toEqual(new Date('2026-12-01T11:00:00Z'));
  });

  it('valor límite: "desde" igual a "hasta" vale; "desde" un milisegundo después, no', () => {
    expect(() => filtroAuditoria({ desde: '2026-12-01T10:00:00.000Z', hasta: '2026-12-01T10:00:00.000Z' })).not.toThrow();
    expect(() => filtroAuditoria({ desde: '2026-12-01T10:00:00.001Z', hasta: '2026-12-01T10:00:00.000Z' })).toThrow('anterior a «hasta»');
  });

  it('fechas que no son fechas', () => {
    expect(() => filtroAuditoria({ desde: 'ayer' })).toThrow('La fecha «desde» no es válida');
    expect(() => filtroAuditoria({ hasta: '2026-13-45' })).toThrow('La fecha «hasta» no es válida');
  });

  it('la acción debe estar en el catálogo', () => {
    expect(filtroAuditoria({ accion: 'DATOS_EXPORTADOS' }).accion).toBe('DATOS_EXPORTADOS');
    expect(() => filtroAuditoria({ accion: 'BORRAR_TODO' })).toThrow('Esa acción no se audita');
  });

  it('el actor debe ser un UUID (mayúsculas también)', () => {
    expect(filtroAuditoria({ actorId: UUID }).actorId).toBe(UUID);
    expect(filtroAuditoria({ actorId: UUID.toUpperCase() }).actorId).toBe(UUID.toUpperCase());
    expect(() => filtroAuditoria({ actorId: `${UUID}x` })).toThrow('El actor no es válido');
    expect(() => filtroAuditoria({ actorId: "' OR 1=1 --" })).toThrow('El actor no es válido');
  });

  it('el recurso se recorta; si queda vacío, no filtra', () => {
    expect(filtroAuditoria({ recursoTipo: '  aula ', recursoId: ' aula-9 ' })).toMatchObject({ recursoTipo: 'aula', recursoId: 'aula-9' });
    expect(filtroAuditoria({ recursoTipo: '   ', recursoId: '' })).toMatchObject({ recursoTipo: null, recursoId: null });
  });

  it('el cursor ida y vuelta: lo que se entrega se vuelve a leer igual', () => {
    const ultimo = { ocurridoEn: new Date('2026-12-01T10:00:00.123Z'), id: UUID };
    expect(cursorDe(ultimo)).toBe(`2026-12-01T10:00:00.123Z_${UUID}`);
    expect(filtroAuditoria({ antesDe: cursorDe(ultimo) }).antesDe).toEqual(ultimo);
  });

  it.each(['basura', '2026-12-01T10:00:00Z', `_${UUID}`, `no-fecha_${UUID}`, '2026-12-01T10:00:00Z_no-uuid'])('un cursor inválido (%s) se rechaza', (cursor) => {
    expect(() => filtroAuditoria({ antesDe: cursor })).toThrow('La página pedida no es válida');
  });
});
