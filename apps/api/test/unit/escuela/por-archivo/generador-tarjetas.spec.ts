import { describe, expect, it } from 'vitest';

import type { TarjetaAcceso } from '../../../../src/modules/escuela/application/dto/escuela.dto';
import type { GeneradorTarjetasPdf } from '../../../../src/modules/escuela/application/ports/generador-tarjetas';
import { PdfLibTarjetas } from '../../../../src/modules/escuela/infrastructure/pdf/pdf-lib-tarjetas';
import { pinesDelPdf, textosDelPdf } from '../../../support/pdf-texto';

/**
 * Nivel 1 — ports/generador-tarjetas.ts: contrato del puerto contra su adaptador real (pdf-lib, sin base de datos).
 * Lo que la aplicación espera: un PDF válido con una tarjeta por niño, en el orden recibido, con su alias y su PIN.
 */
const generador: GeneradorTarjetasPdf = new PdfLibTarjetas();
const tarjeta = (alias: string, pin: string, avatar = 'zorro'): TarjetaAcceso => ({ estudianteId: alias, alias, avatar, nombreAula: 'magicos', pin });

describe('[Escuela][Core][Fast] Contrato de GeneradorTarjetasPdf (adaptador pdf-lib)', () => {
  it('devuelve un PDF válido', async () => {
    const pdf = await generador.generar({ nombreAula: 'magicos', tarjetas: [tarjeta('Ana', '2580')] });
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
  });

  it('una tarjeta por niño, en el mismo orden, con su alias y su PIN', async () => {
    const pdf = await generador.generar({ nombreAula: 'magicos', tarjetas: [tarjeta('Ana', '2580'), tarjeta('Beto', '3691', 'panda'), tarjeta('Carla', '4702', 'leon')] });
    expect(pinesDelPdf(pdf)).toEqual(['2580', '3691', '4702']);
    const textos = textosDelPdf(pdf);
    for (const alias of ['Ana', 'Beto', 'Carla']) expect(textos).toContain(alias);
  });
});
