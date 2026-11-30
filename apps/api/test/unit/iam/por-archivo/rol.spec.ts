import { describe, expect, it } from 'vitest';

import { Rol, RolValor } from '../../../../src/modules/iam/domain/value-objects/rol';

/** Nivel 1 — rol.ts: quién es adulto y quién debe usar verificación en dos pasos (RF-011). */
describe('[IAM][Core][Fast] Rol: adultos y MFA obligatorio (RF-011)', () => {
  it.each<[RolValor, boolean, boolean]>([
    ['ESTUDIANTE', false, false],
    ['DOCENTE', true, false],
    ['FAMILIAR', true, false],
    ['EDITOR', true, true],
    ['REVISOR', true, true],
    ['ADMIN_PLATAFORMA', true, true],
  ])('%s → adulto: %s · MFA obligatorio: %s', (valor, adulto, mfa) => {
    const rol = Rol.de(valor);
    expect(rol.value).toBe(valor);
    expect(rol.esAdulto()).toBe(adulto);
    expect(rol.requiereMfaObligatorio()).toBe(mfa);
  });
});
