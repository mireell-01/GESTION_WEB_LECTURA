import { describe } from 'vitest';

import { contratoVerificacionRepository, duenosEnMemoria } from '../../../support/contratos-iam';
import { VerificacionesEnMemoria } from '../dobles';

/**
 * Nivel 1 — ports/verificacion.repository.ts: prueba de contrato del puerto VerificacionRepository contra su doble en memoria
 * (enlaces de un solo uso por tipo, canje, recientes y reemplazo). El mismo contrato corre contra el adaptador Prisma en las pruebas de integración (PostgreSQL real).
 */
describe('[IAM][Core][Fast] Contrato de VerificacionRepository (doble en memoria)', () => {
  contratoVerificacionRepository(async () => ({ repo: new VerificacionesEnMemoria(), duenos: duenosEnMemoria() }));
});
