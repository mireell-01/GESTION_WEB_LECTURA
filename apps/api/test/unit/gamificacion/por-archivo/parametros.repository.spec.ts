import { describe } from 'vitest';

import { contratoParametrosRepository } from '../../../support/contratos-gamificacion';
import { VersionesParametrosEnMemoria } from '../dobles';

/** Nivel 1 — ports/parametros.repository.ts: contrato de las versiones de parámetros (RF-078) contra su doble en memoria. */
describe('[Gamificacion][Menor][Fast] Contrato de ParametrosRepository (doble en memoria)', () => {
  contratoParametrosRepository(async () => ({ repo: new VersionesParametrosEnMemoria() }));
});
