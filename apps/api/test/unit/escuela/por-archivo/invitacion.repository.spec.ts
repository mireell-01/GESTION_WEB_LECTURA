import { describe } from 'vitest';

import { contratoInvitacionRepository } from '../../../support/contratos-escuela';
import { AulasEnMemoria, InvitacionesEnMemoria } from '../dobles';

/**
 * Nivel 1 — ports/invitacion.repository.ts: prueba de contrato del puerto InvitacionRepository contra su doble en memoria.
 * El mismo contrato corre contra el adaptador Prisma en las pruebas de integración (PostgreSQL real).
 */
describe('[Escuela][Menor][Fast] Contrato de InvitacionRepository (doble en memoria)', () => {
  contratoInvitacionRepository(async () => ({ invitaciones: new InvitacionesEnMemoria(), aulas: new AulasEnMemoria() }));
});
