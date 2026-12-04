import { describe } from 'vitest';

import { contratoSesionRepository } from '../../../support/contratos-lectura';
import { SesionesEnMemoria } from '../dobles';

/**
 * Nivel 1 — ports/lectura.ports.ts: prueba de contrato de SesionRepository contra su doble en memoria. El mismo contrato
 * corre contra PostgreSQL en integración.
 */
describe('[Lectura][Core][Fast] Contrato de SesionRepository (doble en memoria)', () => {
  contratoSesionRepository(async () => ({ repo: new SesionesEnMemoria() }));
});
