import { describe } from 'vitest';

import { contratoAsignacionRepository } from '../../../support/contratos-escuela';
import { AsignacionesEnMemoria, AulasEnMemoria } from '../dobles';

/**
 * Nivel 1 — ports/asignacion.repository.ts: prueba de contrato del puerto AsignacionRepository contra su doble en memoria.
 * El mismo contrato corre contra el adaptador Prisma en las pruebas de integración (PostgreSQL real).
 */
describe('[Escuela][Menor][Fast] Contrato de AsignacionRepository (doble en memoria)', () => {
  contratoAsignacionRepository(async () => ({ aulas: new AulasEnMemoria(), asignaciones: new AsignacionesEnMemoria() }));
});
