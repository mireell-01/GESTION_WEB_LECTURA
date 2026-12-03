import { describe } from 'vitest';

import { contratoGamificacionRepository } from '../../../support/contratos-gamificacion';
import { GamificacionEnMemoria } from '../dobles';

/**
 * Nivel 1 — ports/gamificacion.ports.ts: prueba de contrato del puerto GamificacionRepository (libro de puntos,
 * insignias, racha, reto, canjes, apariencia y Copa) contra su doble en memoria. El mismo contrato corre contra
 * PostgreSQL en integración.
 */
describe('[Gamificacion][Core][Fast] Contrato de GamificacionRepository (doble en memoria)', () => {
  contratoGamificacionRepository(async () => ({ repo: new GamificacionEnMemoria() }));
});
