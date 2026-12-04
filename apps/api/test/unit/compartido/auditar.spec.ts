import { describe, expect, it } from 'vitest';

import { AUDITAR, Auditar } from '../../../src/modules/shared-kernel/interface/auditar';

/**
 * Nivel 1 — auditar.ts (RF-077): el decorador con que una ruta pide quedar en la auditoría (qué acción, sobre qué
 * recurso y en qué parámetro de la ruta viene su id). Administración lee esta marca.
 */
class Rutas {
  @Auditar({ accion: 'VER_DETALLE_ESTUDIANTE', recurso: 'ESTUDIANTE', parametro: 'id' })
  detalle() {}

  @Auditar({ accion: 'DESCARGAR_REPORTE', recurso: 'AULA' })
  reporte() {}

  sinAuditar() {}
}

describe('[Compartido][Menor][Fast] Marca de auditoría (RF-077)', () => {
  it('guarda la regla tal cual, con o sin parámetro', () => {
    expect(Reflect.getMetadata(AUDITAR, Rutas.prototype.detalle)).toEqual({ accion: 'VER_DETALLE_ESTUDIANTE', recurso: 'ESTUDIANTE', parametro: 'id' });
    expect(Reflect.getMetadata(AUDITAR, Rutas.prototype.reporte)).toEqual({ accion: 'DESCARGAR_REPORTE', recurso: 'AULA' });
  });

  it('una ruta sin la marca no se audita', () => {
    expect(Reflect.getMetadata(AUDITAR, Rutas.prototype.sinAuditar)).toBeUndefined();
  });
});
