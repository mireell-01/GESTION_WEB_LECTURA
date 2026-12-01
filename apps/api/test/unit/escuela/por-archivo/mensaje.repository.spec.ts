import { describe } from 'vitest';

import { contratoMensajeRepository } from '../../../support/contratos-escuela';
import { AulasEnMemoria, MensajesEnMemoria } from '../dobles';

/**
 * Nivel 1 — ports/mensaje.repository.ts: prueba de contrato del puerto MensajeRepository contra su doble en memoria.
 * El mismo contrato corre contra el adaptador Prisma en las pruebas de integración (PostgreSQL real).
 */
describe('[Escuela][Menor][Fast] Contrato de MensajeRepository (doble en memoria)', () => {
  contratoMensajeRepository(async () => ({ mensajes: new MensajesEnMemoria(), aulas: new AulasEnMemoria() }));
});
