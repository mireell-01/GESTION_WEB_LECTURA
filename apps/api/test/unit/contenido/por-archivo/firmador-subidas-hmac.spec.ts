import { createHmac } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import { FirmadorSubidasHmac } from '../../../../src/modules/contenido/infrastructure/almacen/firmador-subidas-hmac';

/**
 * Nivel 1 — firmador-subidas-hmac.ts: la firma de las subidas (como una URL prefirmada de S3). Valores límite del secreto
 * y del vencimiento, y caja blanca de cada rechazo: firma de otro largo, cuerpo que no es JSON y vencimiento inválido.
 */
const SECRETO = 's'.repeat(32);
const firmador = new FirmadorSubidasHmac(SECRETO);
const AHORA = new Date('2026-10-20T15:00:00Z');
const VENCE = new Date(AHORA.getTime() + 60_000);
/** Un token firmado de verdad con un cuerpo a elección (para llegar a los rechazos que vienen después de la firma). */
const conCuerpo = (texto: string) => {
  const cuerpo = Buffer.from(texto).toString('base64url');
  return `${cuerpo}.${createHmac('sha256', SECRETO).update(`subidas:${cuerpo}`).digest('base64url')}`;
};

describe('[Contenido][Core][Fast] FirmadorSubidasHmac', () => {
  it('el secreto necesita 32 caracteres: 31 no alcanzan', () => {
    expect(() => new FirmadorSubidasHmac('s'.repeat(31))).toThrow(/32/);
    expect(() => new FirmadorSubidasHmac('s'.repeat(32))).not.toThrow();
  });

  it('vale hasta 1 ms antes de vencer; en el momento exacto ya no', () => {
    const token = firmador.firmar({ recursoId: 'r-1' }, VENCE);
    expect(firmador.verificar(token, new Date(VENCE.getTime() - 1))).toEqual({ recursoId: 'r-1' });
    expect(firmador.verificar(token, VENCE)).toBeNull();
  });

  it('conserva datos con tildes y anidados', () => {
    const datos = { textoAlternativo: 'Un niño y su llama', medidas: { bytes: 10, tipos: ['a', 'b'] } };
    expect(firmador.verificar(firmador.firmar(datos, VENCE), AHORA)).toEqual(datos);
  });

  it('quien pide la subida no puede fijar su propio vencimiento', () => {
    const token = firmador.firmar({ recursoId: 'r-1', exp: Number.MAX_SAFE_INTEGER }, VENCE);
    expect(firmador.verificar(token, new Date(VENCE.getTime() + 1))).toBeNull();
  });

  it.each([
    ['una firma de otro largo', `${firmador.firmar({ a: 1 }, VENCE)}abc`],
    ['un token de tres partes', 'a.b.c'],
    ['un token vacío', ''],
    ['un cuerpo que no es JSON (aunque esté bien firmado)', conCuerpo('esto no es json')],
    ['un vencimiento que no es un número', conCuerpo(JSON.stringify({ recursoId: 'r-1', exp: 'mañana' }))],
    ['sin vencimiento', conCuerpo(JSON.stringify({ recursoId: 'r-1' }))],
  ])('rechaza %s', (_caso, token) => {
    expect(firmador.verificar(token, AHORA)).toBeNull();
  });

  it('un cuerpo bien firmado con vencimiento válido sí pasa (control del caso anterior)', () => {
    expect(firmador.verificar(conCuerpo(JSON.stringify({ recursoId: 'r-1', exp: VENCE.getTime() })), AHORA)).toEqual({ recursoId: 'r-1' });
  });
});
