import { describe } from 'vitest';

import { contratoDispositivoRepository, duenosEnMemoria } from '../../../support/contratos-iam';
import { DispositivosEnMemoria } from '../dobles';

/**
 * Nivel 1 — ports/dispositivo.repository.ts: prueba de contrato del puerto DispositivoRepository contra su doble en memoria
 * (dispositivos por huella de token y su revocación). El mismo contrato corre contra el adaptador Prisma en las pruebas de integración (PostgreSQL real).
 */
describe('[IAM][Menor][Fast] Contrato de DispositivoRepository (doble en memoria)', () => {
  contratoDispositivoRepository(async () => ({ repo: new DispositivosEnMemoria(), duenos: duenosEnMemoria() }));
});
