import { describe } from 'vitest';

import { contratoConsentimientoRepository, duenosEnMemoria } from '../../../support/contratos-iam';
import { ConsentimientosEnMemoria } from '../dobles';

/**
 * Nivel 1 — ports/consentimiento.repository.ts: prueba de contrato del puerto ConsentimientoRepository contra su doble en memoria
 * (consentimiento parental e institucional vigente más reciente). El mismo contrato corre contra el adaptador Prisma en las pruebas de integración (PostgreSQL real).
 */
describe('[IAM][Menor][Fast] Contrato de ConsentimientoRepository (doble en memoria)', () => {
  contratoConsentimientoRepository(async () => ({ repo: new ConsentimientosEnMemoria(), duenos: duenosEnMemoria() }));
});
