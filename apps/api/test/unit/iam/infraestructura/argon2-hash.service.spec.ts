import { describe, expect, it } from 'vitest';

import { Argon2HashService } from '../../../../src/modules/iam/infrastructure/crypto/argon2-hash.service';

/** Nivel 1 — argon2-hash.service.ts: hash de contraseñas y PIN con Argon2id y los parámetros de OWASP (RNF-017). */
describe('[IAM][Core][Slow] Argon2HashService', () => {
  const hash = new Argon2HashService();

  it('usa argon2id con sal: dos hashes del mismo PIN son distintos y ambos verifican', async () => {
    const a = await hash.hash('2580');
    const b = await hash.hash('2580');
    // RNF-017: m = 19 MiB (19456 KiB), t = 2, p = 1 (el orden en el hash lo decide la librería).
    expect(a).toMatch(/^\$argon2id\$v=19\$/);
    const parametros = Object.fromEntries((a.split('$')[3] ?? '').split(',').map((p) => p.split('=')));
    expect(parametros).toEqual({ m: '19456', t: '2', p: '1' });
    expect(a).not.toBe(b);
    expect(await hash.verificar('2580', a)).toBe(true);
    expect(await hash.verificar('2581', a)).toBe(false);
  });

  it('verificar contra un hash vacío o corrupto devuelve false sin lanzar', async () => {
    expect(await hash.verificar('2580', '')).toBe(false);
    expect(await hash.verificar('2580', 'no-es-argon2')).toBe(false);
  });
});
