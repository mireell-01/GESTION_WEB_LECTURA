import { describe } from 'vitest';

import { contratoSesionRepository, duenosEnMemoria } from '../../../support/contratos-iam';
import { SesionesEnMemoria } from '../dobles';

/**
 * Nivel 1 — ports/sesion.repository.ts: prueba de contrato del puerto SesionRepository contra su doble en memoria
 * (huella del refresh token, rotación, revocación y tokens ya usados). El mismo contrato corre contra el adaptador Prisma en las pruebas de integración (PostgreSQL real).
 */
describe('[IAM][Core][Fast] Contrato de SesionRepository (doble en memoria)', () => {
  contratoSesionRepository(async () => ({ repo: new SesionesEnMemoria(), duenos: duenosEnMemoria() }));
});
