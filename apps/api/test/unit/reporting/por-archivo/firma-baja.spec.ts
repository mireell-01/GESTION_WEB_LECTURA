import { createHmac } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import { HmacFirmaBaja } from '../../../../src/modules/reporting/infrastructure/firma-baja';
import { uuidV7 } from '../../../../src/modules/shared-kernel/public-api';

/**
 * Nivel 1 — firma-baja.ts (RF-070): el enlace para dejar de recibir el resumen semanal lleva la cuenta y su firma
 * HMAC-SHA256 con una clave derivada solo para esto. Sin la firma correcta no se cambia nada.
 */
const SECRETO = 'secreto-de-prueba-que-no-es-el-real';

describe('[Reporting][Core][Fast] Firma del enlace de baja del resumen (RF-070)', () => {
  it('sin secreto no arranca (no firma con una clave vacía)', () => {
    expect(() => new HmacFirmaBaja('')).toThrow('Falta el secreto para firmar los enlaces de baja (JWT_SECRET)');
  });

  it('el enlace lleva la cuenta y una firma; con la misma clave vuelve a dar la cuenta', () => {
    const firma = new HmacFirmaBaja(SECRETO);
    const cuenta = uuidV7();
    const token = firma.token(cuenta);
    expect(token).toMatch(new RegExp(`^${cuenta}\\.[A-Za-z0-9_-]{43}$`));
    expect(firma.token(cuenta)).toBe(token);
    expect(new HmacFirmaBaja(SECRETO).cuentaDe(token)).toBe(cuenta);
  });

  it('la clave es solo para las bajas: no es el HMAC directo con el secreto de los JWT', () => {
    const cuenta = uuidV7();
    const conElSecreto = createHmac('sha256', SECRETO).update(cuenta).digest('base64url');
    expect(new HmacFirmaBaja(SECRETO).token(cuenta)).not.toBe(`${cuenta}.${conElSecreto}`);
  });

  it('otra clave, una firma alterada o la firma de otra cuenta no sirven', () => {
    const firma = new HmacFirmaBaja(SECRETO);
    const [a, b] = [uuidV7(), uuidV7()];
    const token = firma.token(a);
    const [, sello = ''] = token.split('.');
    expect(new HmacFirmaBaja('otro-secreto').cuentaDe(token)).toBeNull();
    expect(firma.cuentaDe(`${a}.${sello.slice(0, -1)}${sello.endsWith('A') ? 'B' : 'A'}`)).toBeNull();
    expect(firma.cuentaDe(`${b}.${sello}`)).toBeNull();
    expect(firma.cuentaDe(`${a}.${sello.slice(0, 10)}`)).toBeNull();
  });

  it('formas raras del enlace no rompen nada: responden null', () => {
    const firma = new HmacFirmaBaja(SECRETO);
    const token = firma.token(uuidV7());
    expect(firma.cuentaDe(`${token}.extra`)).toBeNull();
    expect(firma.cuentaDe('no-es-uuid.firma')).toBeNull();
    expect(firma.cuentaDe('')).toBeNull();
    expect(firma.cuentaDe(undefined as unknown as string)).toBeNull();
  });
});
