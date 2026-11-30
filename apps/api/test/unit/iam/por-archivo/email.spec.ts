import { describe, expect, it } from 'vitest';

import { EmailInvalidoError } from '../../../../src/modules/iam/domain/errors/email-invalido-error';
import { Email } from '../../../../src/modules/iam/domain/value-objects/email';

/** Nivel 1 — email.ts: normaliza (minúsculas, sin espacios al borde) y valida el formato. */
describe('[IAM][Core][Fast] Email: normalización y formato', () => {
  it('guarda el correo en minúsculas y sin espacios al borde', () => {
    expect(Email.de('  Ana.Rios@Colegio.PE ').value).toBe('ana.rios@colegio.pe');
  });

  it.each(['ana@colegio.pe', 'a@b.co', 'ana+lecturas@mi-colegio.edu.pe'])('acepta %s', (correo) => {
    expect(Email.de(correo).value).toBe(correo);
  });

  it.each([
    ['vacío', ''],
    ['sin arroba', 'ana.colegio.pe'],
    ['sin dominio', 'ana@'],
    ['sin punto en el dominio', 'ana@colegio'],
    ['terminación de 1 letra', 'ana@colegio.p'],
    ['espacio en medio', 'ana rios@colegio.pe'],
    ['dos arrobas', 'ana@@colegio.pe'],
  ])('rechaza un correo %s', (_caso, correo) => {
    expect(() => Email.de(correo)).toThrow(EmailInvalidoError);
  });

  it('dos correos iguales tras normalizar son el mismo', () => {
    expect(Email.de('ANA@colegio.pe').igualA(Email.de('ana@COLEGIO.pe'))).toBe(true);
    expect(Email.de('ana@colegio.pe').igualA(Email.de('rosa@colegio.pe'))).toBe(false);
  });

  it('desde la base de datos se reconstruye tal cual', () => {
    expect(Email.desdePersistencia('ana@colegio.pe').value).toBe('ana@colegio.pe');
  });
});
