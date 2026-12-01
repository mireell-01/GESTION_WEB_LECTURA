import { describe, expect, it } from 'vitest';

import { redactar } from '../../../src/modules/shared-kernel/infrastructure/redaccion';

/**
 * Nivel 1 — redaccion.ts (RNF-031): ningún registro (log) muestra PIN, contraseñas, tokens ni secretos. Una prueba por
 * regla de enmascarado, y el control de que un mensaje sin secretos no cambia.
 */
const TOKEN_43 = 'A'.repeat(20) + '_-' + 'b'.repeat(21);

describe('[Compartido][Core][Fast] Redacción de secretos en los registros (RNF-031)', () => {
  it.each([
    ['un campo JSON', '{"pin": "2580", "alias": "Ana"}', '2580'],
    ['campo=valor', 'contrasena=Secreta123 usuario=ana', 'Secreta123'],
    ['campo: valor', 'refreshToken: abc.def.ghi', 'abc.def.ghi'],
    ['entre comillas simples', "password='mi clave'", 'mi clave'],
    ['el secreto del MFA', 'mfaSecret=JBSWY3DPEHPK3PXP', 'JBSWY3DPEHPK3PXP'],
  ])('enmascara %s', (_caso, texto, secreto) => {
    const limpio = redactar(texto);
    expect(limpio).not.toContain(secreto);
    expect(limpio).toContain('[REDACTADO]');
  });

  it('enmascara el código y la firma de los enlaces, y el token de una URL', () => {
    const limpio = redactar('GET /verificar?id=1&token=XYZ123 y /descarga?firma=F1R4');
    expect(limpio).not.toMatch(/XYZ123|F1R4/);
    expect(limpio).toContain('id=1');
  });

  it('enmascara la cookie de sesión', () => {
    expect(redactar('Cookie: la_refresh=abc123; Path=/')).toBe('Cookie: la_refresh=[REDACTADO]; Path=/');
  });

  it('reemplaza un JWT completo', () => {
    expect(redactar('Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1In0.c2lnbmF0dXJl')).toBe('Bearer [JWT]');
  });

  it('reemplaza un hash de argon2', () => {
    expect(redactar('hash $argon2id$v=19$m=65536,t=3,p=4$c2FsdA$aGFzaA guardado')).toBe('hash [HASH] guardado');
  });

  it('reemplaza huellas SHA-256 y tokens opacos de 43 caracteres', () => {
    expect(redactar(`huella ${'a1'.repeat(32)}`)).toBe('huella [HUELLA]');
    expect(redactar(`token ${TOKEN_43} fin`)).toBe('token [TOKEN] fin');
    expect(redactar(`casi ${TOKEN_43.slice(1)} fin`)).toBe(`casi ${TOKEN_43.slice(1)} fin`);
  });

  it('un mensaje sin secretos queda igual', () => {
    const texto = 'La estudiante e-1 terminó «El zorro y la luna» en 12 minutos.';
    expect(redactar(texto)).toBe(texto);
  });
});
