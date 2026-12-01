import { describe } from 'vitest';

import { contratoMatriculaRepository } from '../../../support/contratos-escuela';
import { AulasEnMemoria, MatriculasEnMemoria } from '../dobles';

/**
 * Nivel 1 — ports/matricula.repository.ts: prueba de contrato del puerto MatriculaRepository contra su doble en memoria.
 * El mismo contrato corre contra el adaptador Prisma en las pruebas de integración (PostgreSQL real).
 */
describe('[Escuela][Menor][Fast] Contrato de MatriculaRepository (doble en memoria)', () => {
  contratoMatriculaRepository(async () => ({ aulas: new AulasEnMemoria(), matriculas: new MatriculasEnMemoria() }));
});
