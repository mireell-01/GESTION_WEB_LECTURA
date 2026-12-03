import { describe } from 'vitest';

import { contratoCuentaRepository, duenosEnMemoria } from '../../../support/contratos-iam';
import { CuentasEnMemoria } from '../dobles';

/**
 * Nivel 1 — ports/cuenta.repository.ts: prueba de contrato del puerto CuentaRepository contra su doble en memoria
 * (correo único, Google, filtros y orden del listado de cuentas). El mismo contrato corre contra el adaptador Prisma en las pruebas de integración (PostgreSQL real).
 */
describe('[IAM][Core][Fast] Contrato de CuentaRepository (doble en memoria)', () => {
  contratoCuentaRepository(async () => ({ repo: new CuentasEnMemoria(), duenos: duenosEnMemoria() }));
});
