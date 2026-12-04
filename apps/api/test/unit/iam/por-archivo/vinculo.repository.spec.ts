import { describe } from 'vitest';

import { contratoVinculoRepository, duenosEnMemoria } from '../../../support/contratos-iam';
import { VinculosEnMemoria } from '../dobles';

/**
 * Nivel 1 — ports/vinculo.repository.ts: prueba de contrato del puerto VinculoRepository contra su doble en memoria
 * (vínculos de familiares sin duplicados y en orden de vinculación). El mismo contrato corre contra el adaptador Prisma en las pruebas de integración (PostgreSQL real).
 */
describe('[IAM][Menor][Fast] Contrato de VinculoRepository (doble en memoria)', () => {
  contratoVinculoRepository(async () => ({ repo: new VinculosEnMemoria(), duenos: duenosEnMemoria() }));
});
