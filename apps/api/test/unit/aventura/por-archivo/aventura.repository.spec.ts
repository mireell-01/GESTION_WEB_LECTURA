import { describe } from 'vitest';

import { contratoAventuraRepository } from '../../../support/contratos-aventura';
import { AventuraEnMemoria } from '../dobles';

/**
 * Nivel 1 — ports/aventura.repository.ts: prueba de contrato del puerto AventuraRepository contra su doble en memoria.
 * El mismo contrato corre contra PostgreSQL en integración.
 */
describe('[Aventura][Core][Fast] Contrato de AventuraRepository (doble en memoria)', () => {
  contratoAventuraRepository(async () => ({ repo: new AventuraEnMemoria() }));
});
