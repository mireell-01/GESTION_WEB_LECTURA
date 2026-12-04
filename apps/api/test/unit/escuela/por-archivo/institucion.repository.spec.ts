import { describe } from 'vitest';

import { contratoInstitucionRepository } from '../../../support/contratos-escuela';
import { AulasEnMemoria, InstitucionesEnMemoria, MatriculasEnMemoria } from '../dobles';

/**
 * Nivel 1 — ports/institucion.repository.ts: prueba de contrato del puerto InstitucionRepository contra su doble en
 * memoria. El mismo contrato corre contra el adaptador Prisma en las pruebas de integración (PostgreSQL real).
 */
describe('[Escuela][Menor][Fast] Contrato de InstitucionRepository (doble en memoria)', () => {
  contratoInstitucionRepository(async () => {
    const aulas = new AulasEnMemoria();
    const matriculas = new MatriculasEnMemoria();
    return { instituciones: new InstitucionesEnMemoria(aulas, matriculas), aulas, matriculas };
  });
});
