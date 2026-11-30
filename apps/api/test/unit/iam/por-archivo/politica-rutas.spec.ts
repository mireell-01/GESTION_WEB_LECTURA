import { describe, expect, it } from 'vitest';

import { PoliticaRutas } from '../../../../src/modules/iam/domain/services/politica-rutas';

/** Nivel 1 — politica-rutas.ts (RF-009): cada rol aterriza en su propia experiencia. */
describe('[IAM][Core][Fast] PoliticaRutas: pantalla inicial por rol (RF-009)', () => {
  it.each([
    ['ESTUDIANTE', '/estudiante'],
    ['DOCENTE', '/docente'],
    ['FAMILIAR', '/familia'],
    ['EDITOR', '/backoffice'],
    ['REVISOR', '/backoffice'],
    ['ADMIN_PLATAFORMA', '/backoffice'],
  ])('%s → %s', (rol, ruta) => {
    expect(PoliticaRutas.rutaInicial(rol)).toBe(ruta);
  });

  it('un rol desconocido va al inicio público', () => {
    expect(PoliticaRutas.rutaInicial('INVITADO')).toBe('/');
    expect(PoliticaRutas.rutaInicial('')).toBe('/');
  });
});
