import { describe } from 'vitest';

import { contratoBancoItems, contratoDiagnosticoRepository } from '../../../support/contratos-diagnostico';
import { BancoFalso, DiagnosticosEnMemoria } from '../dobles';

/**
 * Nivel 1 — ports/diagnostico.ports.ts: prueba de contrato de DiagnosticoRepository y BancoItems contra sus dobles en
 * memoria. El mismo contrato corre contra PostgreSQL en integración.
 */
describe('[Diagnostico][Core][Fast] Contrato de DiagnosticoRepository (doble en memoria)', () => {
  contratoDiagnosticoRepository(async () => ({ repo: new DiagnosticosEnMemoria(), banco: new BancoFalso() }));
});

describe('[Diagnostico][Core][Fast] Contrato de BancoItems (doble en memoria)', () => {
  contratoBancoItems(async () => ({ banco: new BancoFalso() }));
});
