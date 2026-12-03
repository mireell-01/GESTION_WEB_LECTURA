import { describe, expect, it } from 'vitest';

import { ACCIONES_AUDITADAS, esAccionAuditada, etiquetaAccion } from '../../../../src/modules/administracion/domain/services/acciones-auditadas';

/**
 * Nivel 1 — acciones-auditadas.ts (RF-077): el catálogo de acciones sensibles que se auditan, cada una con su nombre
 * en español para la administración. Solo cuentan las del catálogo (no las heredadas de Object).
 */
describe('[Administracion][Core][Fast] Catálogo de acciones auditadas (RF-077)', () => {
  it('cubre lo que pide el SRS: consentimientos, PIN, exportaciones, eliminaciones, publicaciones, cuentas y accesos', () => {
    expect(Object.keys(ACCIONES_AUDITADAS)).toEqual(
      expect.arrayContaining([
        'CONSENTIMIENTO_OTORGADO', 'PIN_RESTABLECIDO', 'DATOS_EXPORTADOS', 'PERFIL_ELIMINADO', 'LECTURA_PUBLICADA',
        'CUENTA_SUSPENDIDA', 'CUENTA_REACTIVADA', 'DETALLE_ESTUDIANTE_CONSULTADO', 'REPORTE_AULA_DESCARGADO', 'MENSAJE_DOCENTE_ENVIADO',
      ]),
    );
    expect(Object.keys(ACCIONES_AUDITADAS)).toHaveLength(36);
  });

  it('cada acción tiene un nombre propio, no vacío y sin repetir', () => {
    const nombres = Object.values(ACCIONES_AUDITADAS);
    expect(nombres.every((n) => n.trim().length > 0)).toBe(true);
    expect(new Set(nombres).size).toBe(nombres.length);
  });

  it('reconoce solo las acciones del catálogo (no "toString" ni minúsculas)', () => {
    expect(esAccionAuditada('PIN_RESTABLECIDO')).toBe(true);
    expect(esAccionAuditada('pin_restablecido')).toBe(false);
    expect(esAccionAuditada('toString')).toBe(false);
    expect(esAccionAuditada('__proto__')).toBe(false);
    expect(esAccionAuditada('')).toBe(false);
  });

  it('muestra el nombre de la acción; una acción antigua sin nombre se muestra tal cual', () => {
    expect(etiquetaAccion('DATOS_EXPORTADOS')).toBe('Datos de un estudiante exportados');
    expect(etiquetaAccion('MENSAJE_DOCENTE_ENVIADO')).toBe('Mensajito de la docente enviado');
    expect(etiquetaAccion('ACCION_RETIRADA')).toBe('ACCION_RETIRADA');
    expect(etiquetaAccion('constructor')).toBe('constructor');
  });
});
