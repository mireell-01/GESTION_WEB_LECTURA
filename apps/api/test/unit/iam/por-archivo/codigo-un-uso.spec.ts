import { describe, expect, it } from 'vitest';

import { CodigoUnUso } from '../../../../src/modules/iam/domain/value-objects/codigo-un-uso';

/**
 * Nivel 1 — codigo-un-uso.ts: enlace de un solo uso con vencimiento (RF-002 verificación 24 h, RF-004 recuperación 30 min).
 * Caja blanca: las dos ramas de `canjear` (ya canjeado / vencido) y el límite exacto de vencimiento.
 */
const EXPIRA = new Date('2026-10-15T15:30:00Z');
const antes = new Date(EXPIRA.getTime() - 1);
const justo = new Date(EXPIRA.getTime());
const despues = new Date(EXPIRA.getTime() + 1);

describe('[IAM][Core][Fast] CodigoUnUso: vigencia y canje único (RF-002, RF-004)', () => {
  it('recién creado está vigente hasta el milisegundo exacto en que vence', () => {
    const codigo = CodigoUnUso.crear('abc', EXPIRA);
    expect(codigo.estaVigente(antes)).toBe(true);
    expect(codigo.estaVigente(justo)).toBe(true);
    expect(codigo.estaVigente(despues)).toBe(false);
  });

  it('se canjea una sola vez: el segundo intento falla', () => {
    const codigo = CodigoUnUso.crear('abc', EXPIRA);
    expect(codigo.canjear(antes)).toBe(true);
    expect(codigo.yaCanjeado).toBe(true);
    expect(codigo.canjear(antes)).toBe(false);
    expect(codigo.estaVigente(antes)).toBe(false);
  });

  it('vencido no se canjea y sigue sin canjear', () => {
    const codigo = CodigoUnUso.crear('abc', EXPIRA);
    expect(codigo.canjear(despues)).toBe(false);
    expect(codigo.yaCanjeado).toBe(false);
  });

  it('en el límite exacto todavía se puede canjear', () => {
    expect(CodigoUnUso.crear('abc', EXPIRA).canjear(justo)).toBe(true);
  });

  it('desde la base de datos conserva valor, vencimiento y si ya se usó', () => {
    const usado = CodigoUnUso.desdePersistencia('xyz', EXPIRA, true);
    expect(usado.value).toBe('xyz');
    expect(usado.expira).toEqual(EXPIRA);
    expect(usado.estaVigente(antes)).toBe(false);
    expect(usado.canjear(antes)).toBe(false);
  });
});
