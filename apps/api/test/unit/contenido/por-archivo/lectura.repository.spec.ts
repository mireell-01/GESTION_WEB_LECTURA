import { describe } from 'vitest';

import { contratoLecturaRepository } from '../../../support/contratos-contenido';
import { LecturasEnMemoria } from '../dobles';

/**
 * Nivel 1 — ports/lectura.repository.ts: prueba de contrato del puerto LecturaRepository contra su doble en memoria.
 * El mismo contrato corre contra el adaptador Prisma en las pruebas de integración (PostgreSQL real).
 */
describe('[Contenido][Menor][Fast] Contrato de LecturaRepository (doble en memoria)', () => {
  contratoLecturaRepository(async () => ({ repo: new LecturasEnMemoria() }));
});
