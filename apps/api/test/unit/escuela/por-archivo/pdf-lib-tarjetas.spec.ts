import { PDFDocument, StandardFonts } from 'pdf-lib';
import { beforeAll, describe, expect, it } from 'vitest';

import { ajustarAlAncho, TARJETAS_POR_HOJA } from '../../../../src/modules/escuela/infrastructure/pdf/pdf-lib-tarjetas';

/**
 * Nivel 1 — pdf-lib-tarjetas.ts: caja blanca de `ajustarAlAncho`, que achica o recorta los textos para que no se
 * salgan de la tarjeta. Ramas: cabe al tamaño máximo · cabe achicando · ni al mínimo cabe (recorta con "...").
 */
let fuente: Awaited<ReturnType<PDFDocument['embedFont']>>;

beforeAll(async () => {
  fuente = await (await PDFDocument.create()).embedFont(StandardFonts.HelveticaBold);
});

describe('[Escuela][Menor][Fast] ajustarAlAncho: textos que caben en la tarjeta', () => {
  it('8 tarjetas por hoja A4', () => {
    expect(TARJETAS_POR_HOJA).toBe(8);
  });

  it('si cabe al tamaño máximo, lo deja igual', () => {
    expect(ajustarAlAncho('Ana', fuente, 20, 10, 200)).toEqual({ texto: 'Ana', tamano: 20 });
  });

  it('en el límite exacto del ancho todavía cabe sin achicar', () => {
    const ancho = fuente.widthOfTextAtSize('Mateo', 20);
    expect(ajustarAlAncho('Mateo', fuente, 20, 10, ancho).tamano).toBe(20);
    expect(ajustarAlAncho('Mateo', fuente, 20, 10, ancho - 0.01).tamano).toBe(19.5);
  });

  it('si no cabe, achica de medio en medio punto hasta que entra', () => {
    const r = ajustarAlAncho('Maximiliano', fuente, 20, 8, fuente.widthOfTextAtSize('Maximiliano', 14));
    expect(r).toEqual({ texto: 'Maximiliano', tamano: 14 });
  });

  it('si ni al tamaño mínimo cabe, lo recorta y agrega "..."', () => {
    const r = ajustarAlAncho('Un alias larguísimo de verdad', fuente, 20, 10, 60);
    expect(r.tamano).toBe(10);
    expect(r.texto.endsWith('...')).toBe(true);
    expect(fuente.widthOfTextAtSize(r.texto, 10)).toBeLessThanOrEqual(60);
  });

  it('cambia los caracteres que la fuente del PDF no tiene (no rompe la hoja)', () => {
    expect(() => ajustarAlAncho('Ñuñu 🦙', fuente, 20, 10, 300)).not.toThrow();
  });
});
