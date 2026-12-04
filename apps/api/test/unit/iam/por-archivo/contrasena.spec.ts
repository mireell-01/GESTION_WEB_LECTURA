import { describe, expect, it } from 'vitest';

import { ContrasenaInvalidaError } from '../../../../src/modules/iam/domain/errors/contrasena-invalida-error';
import { Contrasena, LONGITUD_MINIMA_CONTRASENA } from '../../../../src/modules/iam/domain/value-objects/contrasena';

/** Nivel 1 — contrasena.ts (RF-001): mínimo 10 caracteres. Valores límite 9, 10 y 11. */
describe('[IAM][Core][Fast] Contrasena: longitud mínima (RF-001)', () => {
  it('la longitud mínima es 10', () => {
    expect(LONGITUD_MINIMA_CONTRASENA).toBe(10);
  });

  it.each([
    { largo: 0, valida: false },
    { largo: 9, valida: false },
    { largo: 10, valida: true },
    { largo: 11, valida: true },
  ])('con $largo caracteres es válida: $valida', ({ largo, valida }) => {
    const texto = 'a'.repeat(largo);
    if (valida) expect(Contrasena.de(texto).value).toBe(texto);
    else expect(() => Contrasena.de(texto)).toThrow(ContrasenaInvalidaError);
  });

  it('el mensaje dice cuántos caracteres faltan como mínimo', () => {
    expect(() => Contrasena.de('corta')).toThrow('al menos 10 caracteres');
  });

  it('no recorta ni cambia la contraseña (los espacios cuentan)', () => {
    expect(Contrasena.de('  clave con espacios  ').value).toBe('  clave con espacios  ');
  });
});
