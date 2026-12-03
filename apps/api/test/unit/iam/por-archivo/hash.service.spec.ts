import { describe, expect, it } from 'vitest';

import type { HashService } from '../../../../src/modules/iam/application/ports/hash.service';
import { Argon2HashService } from '../../../../src/modules/iam/infrastructure/crypto/argon2-hash.service';
import { HashFalso } from '../dobles';

/**
 * Nivel 1 — ports/hash.service.ts: contrato del puerto HashService. Lo cumplen el hash real (Argon2id) y el doble
 * rápido de las pruebas de casos de uso: lo que se hashea se verifica, lo demás no, y un hash vacío nunca valida.
 */
function contratoHash(nombre: string, crear: () => HashService) {
  describe(`${nombre}`, () => {
    const hash = crear();

    it('verifica el mismo texto que hasheó y rechaza cualquier otro', async () => {
      const h = await hash.hash('2580');
      expect(h).not.toBe('2580');
      expect(await hash.verificar('2580', h)).toBe(true);
      expect(await hash.verificar('2581', h)).toBe(false);
      expect(await hash.verificar('', h)).toBe(false);
    });

    it('un hash vacío o ajeno no valida nada (y no lanza)', async () => {
      expect(await hash.verificar('2580', '')).toBe(false);
      expect(await hash.verificar('2580', await hash.hash('otra-cosa'))).toBe(false);
    });
  });
}

describe('[IAM][Core][Slow] Contrato de HashService', () => {
  contratoHash('Argon2HashService (real)', () => new Argon2HashService());
  contratoHash('HashFalso (doble)', () => new HashFalso());
});
