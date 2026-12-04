import { describe, expect, it } from 'vitest';

import { EVENTOS_IAM } from '../../../../src/modules/iam/domain/events/eventos-iam';

/** Nivel 1 — eventos-iam.ts: los nombres de los eventos que escucha la auditoría (RF-077) y los demás módulos. */
describe('[IAM][Menor][Fast] Eventos de IAM', () => {
  const nombres = Object.values(EVENTOS_IAM);

  it('cada evento tiene un nombre único', () => {
    expect(new Set(nombres).size).toBe(nombres.length);
  });

  it('todos llevan el prefijo del módulo "iam."', () => {
    for (const nombre of nombres) expect(nombre).toMatch(/^iam\.[A-Z][A-Za-z]+$/);
  });

  it('incluye los eventos de privacidad y seguridad que la auditoría necesita', () => {
    expect(EVENTOS_IAM.PERFIL_ELIMINADO).toBe('iam.PerfilEstudianteEliminado');
    expect(EVENTOS_IAM.DATOS_EXPORTADOS).toBe('iam.DatosEstudianteExportados');
    expect(EVENTOS_IAM.ESTUDIANTE_BLOQUEADO).toBe('iam.EstudianteBloqueado');
    expect(EVENTOS_IAM.REUTILIZACION_REFRESH).toBe('iam.ReutilizacionRefreshDetectada');
  });
});
