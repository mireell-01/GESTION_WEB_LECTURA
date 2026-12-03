import { describe, expect, it } from 'vitest';

import { EVENTOS_AVENTURA } from '../../../../src/modules/aventura/domain/events/eventos-aventura';

/** Nivel 1 — eventos-aventura.ts: los nombres que escuchan Gamificación (MundoDesbloqueado) y la auditoría (misiones). */
describe('[Aventura][Menor][Fast] Eventos de Aventura', () => {
  it('seis eventos con el prefijo del módulo, sin repetir y con el nombre acordado', () => {
    expect(EVENTOS_AVENTURA).toEqual({
      ESTUDIANTE_POSICIONADO: 'aventura.EstudiantePosicionado',
      MISION_COMPLETADA: 'aventura.MisionCompletada',
      MUNDO_DESBLOQUEADO: 'aventura.MundoDesbloqueado',
      MISION_CREADA: 'aventura.MisionCreada',
      MISION_ACTUALIZADA: 'aventura.MisionActualizada',
      MISIONES_REORDENADAS: 'aventura.MisionesReordenadas',
    });
    expect(new Set(Object.values(EVENTOS_AVENTURA)).size).toBe(6);
  });
});
