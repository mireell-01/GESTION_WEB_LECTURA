import { describe } from 'vitest';

import { contratoAuditoriaRepository } from '../../../support/contratos-administracion';
import { AuditoriaEnMemoria } from '../dobles';

/**
 * Nivel 1 — ports/auditoria.repository.ts: prueba de contrato del puerto AuditoriaRepository contra su doble en
 * memoria. El mismo contrato corre contra el adaptador Prisma (con el trigger de la base) en integración.
 */
describe('[Administracion][Core][Fast] Contrato de AuditoriaRepository (doble en memoria)', () => {
  contratoAuditoriaRepository(async () => ({ repo: new AuditoriaEnMemoria(() => new Date()) }));
});
