import { describe } from 'vitest';

import { contratoPerfilEstudianteRepository, duenosEnMemoria } from '../../../support/contratos-iam';
import { PerfilesEnMemoria } from '../dobles';

/**
 * Nivel 1 — ports/perfil-estudiante.repository.ts: prueba de contrato del puerto PerfilEstudianteRepository contra su doble en memoria
 * (perfiles por familia en orden de creación, sin los eliminados). El mismo contrato corre contra el adaptador Prisma en las pruebas de integración (PostgreSQL real).
 */
describe('[IAM][Menor][Fast] Contrato de PerfilEstudianteRepository (doble en memoria)', () => {
  contratoPerfilEstudianteRepository(async () => ({ repo: new PerfilesEnMemoria(), duenos: duenosEnMemoria() }));
});
