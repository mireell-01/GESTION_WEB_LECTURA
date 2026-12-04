import { PDFDocument, PDFPage, rgb } from 'pdf-lib';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AVATARES } from '../../../src/modules/iam/public-api';
import {
  ARTE_AVATAR,
  AVATARES_PDF,
  cajaRedondeada,
  destello,
  dibujarAvatar,
  estrella,
  hex,
  rectanguloRedondeado,
  textoPdf,
} from '../../../src/modules/shared-kernel/infrastructure/pdf/dibujos-pdf';

/**
 * Nivel 1 — dibujos-pdf.ts: los dibujos de las tarjetas de acceso y los informes en PDF. Las fuentes del PDF no tienen
 * emojis, así que cada avatar se dibuja con figuras; un texto con caracteres raros no rompe el PDF.
 */
let doc: PDFDocument;
let pagina: PDFPage;

beforeEach(async () => {
  doc = await PDFDocument.create();
  pagina = doc.addPage([300, 300]);
});

describe('[Compartido][Menor][Fast] Utilidades de dibujo del PDF', () => {
  it('convierte un color hexadecimal', () => {
    expect(hex('#ff8000')).toEqual(rgb(1, 128 / 255, 0));
    expect(hex('#000000')).toEqual(rgb(0, 0, 0));
  });

  it('conserva tildes, ñ y signos del español; reemplaza lo que la fuente no tiene', () => {
    expect(textoPdf('¡Ñandú, qué día! ¿Sí?')).toBe('¡Ñandú, qué día! ¿Sí?');
    expect(textoPdf('Ana 🦊')).toBe('Ana ??');
    expect(textoPdf('línea\nnueva')).toBe('línea?nueva');
  });

  it('el radio de las esquinas nunca pasa la mitad del lado más corto', () => {
    expect(rectanguloRedondeado(100, 40, 30).startsWith('M 20 0 L 80 0')).toBe(true);
    expect(rectanguloRedondeado(100, 40, 5).startsWith('M 5 0 L 95 0')).toBe(true);
  });

  it('la caja redondeada se ubica por su esquina inferior y solo lleva borde si se pide', () => {
    const trazo = vi.spyOn(pagina, 'drawSvgPath');
    cajaRedondeada(pagina, { x: 10, y: 20, ancho: 100, alto: 50, radio: 8 }, { color: hex('#ffffff') });
    cajaRedondeada(pagina, { x: 10, y: 20, ancho: 100, alto: 50, radio: 8 }, { borde: hex('#000000') });
    expect(trazo.mock.calls[0]![1]).toMatchObject({ x: 10, y: 70, borderWidth: undefined });
    expect(trazo.mock.calls[1]![1]).toMatchObject({ borderWidth: 1 });
  });

  it('la estrella tiene 10 vértices y el destello 4 puntas', () => {
    const trazo = vi.spyOn(pagina, 'drawSvgPath');
    estrella(pagina, 50, 50, 10, hex('#ffc83d'), hex('#000000'));
    destello(pagina, 50, 50, 10, hex('#ffffff'), 0.5);
    expect(trazo.mock.calls[0]![0].split(' L ')).toHaveLength(10);
    expect(trazo.mock.calls[0]![1]).toMatchObject({ x: 50, y: 50, borderWidth: 0.8 });
    expect(trazo.mock.calls[1]![1]).toMatchObject({ opacity: 0.5 });
  });
});

describe('[Compartido][Menor][Fast] Avatares en el PDF', () => {
  it('cada avatar que el niño puede elegir tiene nombre, color de fondo y dibujo', () => {
    expect(Object.keys(AVATARES_PDF).sort()).toEqual([...AVATARES].sort());
    for (const codigo of AVATARES) expect(ARTE_AVATAR[codigo]?.length, codigo).toBeGreaterThan(0);
  });

  it('todos se dibujan sin errores y el PDF se puede guardar', async () => {
    for (const codigo of AVATARES) expect(dibujarAvatar(pagina, codigo, 150, 150, 40), codigo).toBe(true);
    expect((await doc.save()).length).toBeGreaterThan(1000);
  });

  it('un avatar sin dibujo pone solo el círculo de fondo y avisa con false', () => {
    const circulo = vi.spyOn(pagina, 'drawCircle');
    expect(dibujarAvatar(pagina, 'dragon', 150, 150, 40)).toBe(false);
    expect(circulo).toHaveBeenCalledOnce();
    expect(circulo.mock.calls[0]![0]).toMatchObject({ x: 150, y: 150, size: 40, color: hex('#ede8ff') });
  });
});
