import { describe } from 'vitest';

import { contratoPerfilRepository, contratoRecomendacionRepository } from '../../../support/contratos-progreso';
import { PerfilesEnMemoria, RecomendacionesEnMemoria } from '../dobles';

/**
 * Nivel 1 — ports/progreso.ports.ts: pruebas de contrato de PerfilRepository y RecomendacionRepository contra sus dobles
 * en memoria. El mismo contrato corre contra los adaptadores Prisma en las pruebas de integración (PostgreSQL real).
 */
describe('[Progreso][Core][Fast] Contrato de PerfilRepository (doble en memoria)', () => {
  contratoPerfilRepository(async () => ({ repo: new PerfilesEnMemoria() }));
});

describe('[Progreso][Core][Fast] Contrato de RecomendacionRepository (doble en memoria)', () => {
  contratoRecomendacionRepository(async () => ({ repo: new RecomendacionesEnMemoria() }));
});
