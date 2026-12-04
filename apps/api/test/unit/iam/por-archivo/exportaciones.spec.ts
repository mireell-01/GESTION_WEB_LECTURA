import { describe } from 'vitest';

import { contratoAlmacenExportaciones, duenosEnMemoria } from '../../../support/contratos-iam';
import { ExportacionesEnMemoria } from '../dobles';

/**
 * Nivel 1 — ports/exportaciones.ts: prueba de contrato del puerto AlmacenExportaciones contra su doble en memoria
 * (archivos JSON y PDF de la exportación y su vencimiento). El mismo contrato corre contra el adaptador Prisma en las pruebas de integración (PostgreSQL real).
 */
describe('[IAM][Menor][Fast] Contrato de AlmacenExportaciones (doble en memoria)', () => {
  contratoAlmacenExportaciones(async () => ({ repo: new ExportacionesEnMemoria(), duenos: duenosEnMemoria() }));
});
