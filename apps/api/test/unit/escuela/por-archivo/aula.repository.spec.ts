import { describe } from 'vitest';

import { contratoAulaRepository } from '../../../support/contratos-escuela';
import { AulasEnMemoria } from '../dobles';

/**
 * Nivel 1 — ports/aula.repository.ts: prueba de contrato del puerto AulaRepository contra su doble en memoria.
 * El mismo contrato corre contra el adaptador Prisma en las pruebas de integración (PostgreSQL real).
 */
describe('[Escuela][Menor][Fast] Contrato de AulaRepository (doble en memoria)', () => {
  contratoAulaRepository(async () => ({ aulas: new AulasEnMemoria() }));
});
