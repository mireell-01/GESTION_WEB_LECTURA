import { describe } from 'vitest';

import { contratoActivacionRepository, contratoConversacionRepository } from '../../../support/contratos-asistente';
import { ActivacionesEnMemoria, ConversacionesEnMemoria } from '../dobles';

/**
 * Nivel 1 — ports/asistente.ports.ts: prueba de contrato de ConversacionRepository y ActivacionRepository contra sus
 * dobles en memoria. El mismo contrato corre contra PostgreSQL en integración.
 */
describe('[Asistente][Core][Fast] Contrato de ConversacionRepository (doble en memoria)', () => {
  contratoConversacionRepository(async () => ({ repo: new ConversacionesEnMemoria() }));
});

describe('[Asistente][Core][Fast] Contrato de ActivacionRepository (doble en memoria)', () => {
  contratoActivacionRepository(async () => ({ repo: new ActivacionesEnMemoria() }));
});
