import { GLOBAL_MODULE_METADATA, MODULE_METADATA } from '@nestjs/common/constants';
import { describe, expect, it } from 'vitest';

import { BUS_EVENTOS, CATALOGO_ASIGNABLE, CONTEXTO_AULA, NIVEL_LECTOR, PrismaService, RECOLECTOR_DATOS, SharedKernelModule } from '../../../src/modules/shared-kernel/public-api';
import { BusEventosOutbox } from '../../../src/modules/shared-kernel/infrastructure/bus-eventos-outbox';
import { SaludController } from '../../../src/modules/shared-kernel/interface/salud.controller';

/**
 * Nivel 1 — shared-kernel.module.ts: el módulo global que todos reciben sin importarlo. Todo lo que exporta tiene quién
 * lo provea, el bus de eventos es UNO solo (el del outbox) y publica el pulso de la API.
 */
type Proveedor = { provide?: unknown; useClass?: unknown; useExisting?: unknown } | (new (...a: never[]) => unknown);
const meta = <T>(clave: string) => Reflect.getMetadata(clave, SharedKernelModule) as T;
const proveedores = () => meta<Proveedor[]>(MODULE_METADATA.PROVIDERS);
const token = (p: Proveedor) => (typeof p === 'function' ? p : p.provide);

describe('[Compartido][Menor][Fast] SharedKernelModule', () => {
  it('es global y publica solo el pulso de la API', () => {
    expect(meta(GLOBAL_MODULE_METADATA)).toBe(true);
    expect(meta(MODULE_METADATA.CONTROLLERS)).toEqual([SaludController]);
  });

  it('todo lo que exporta tiene un proveedor, y no exporta de más', () => {
    const provistos = new Set(proveedores().map(token));
    const exportados = meta<unknown[]>(MODULE_METADATA.EXPORTS);
    expect(exportados).toHaveLength(16);
    for (const e of exportados) expect(provistos.has(e), String(e)).toBe(true);
    expect(exportados).toEqual(expect.arrayContaining([PrismaService, BUS_EVENTOS, RECOLECTOR_DATOS, CONTEXTO_AULA, CATALOGO_ASIGNABLE, NIVEL_LECTOR]));
  });

  it('el bus de eventos es el mismo objeto que el outbox (no dos buses distintos)', () => {
    const bus = proveedores().find((p) => token(p) === BUS_EVENTOS) as { useExisting: unknown };
    expect(bus.useExisting).toBe(BusEventosOutbox);
    expect(proveedores()).toContain(BusEventosOutbox);
  });

  it('ningún símbolo se provee dos veces', () => {
    const tokens = proveedores().map(token);
    expect(new Set(tokens).size).toBe(tokens.length);
  });
});
