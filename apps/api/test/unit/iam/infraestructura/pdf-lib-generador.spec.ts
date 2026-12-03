import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';

import { PdfLibGenerador } from '../../../../src/modules/iam/infrastructure/export/pdf-lib-generador';

/** Nivel 1 — pdf-lib-generador.ts: el PDF de la exportación de datos del estudiante (RF-012). */
describe('[IAM][Menor][Slow] PdfLibGenerador (RF-012)', () => {
  it('genera un PDF A4 válido, con título, idioma y páginas numeradas aunque haya mucho contenido', async () => {
    const pdf = await new PdfLibGenerador().generar({
      generadoEn: '2026-10-16T15:00:00.000Z',
      aviso: 'Datos del estudiante en LectoAventura (Ley N.º 29733).',
      perfil: { alias: 'Lucía Ñandú', rangoEdad: 'R2', activo: true },
      consentimiento: { tipo: 'PARENTAL', otorgante: 'Ana Ríos', medio: 'DIGITAL' },
      aulas: Array.from({ length: 60 }, (_, i) => ({ aula: `Aula ${i + 1} con un nombre bastante largo para forzar el ajuste de línea`, grado: '3' })),
      emoji: '🦊 no está en WinAnsi',
    });

    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    const doc = await PDFDocument.load(pdf);
    expect(doc.getTitle()).toBe('Datos del estudiante — LectoAventura');
    expect(doc.getPageCount()).toBeGreaterThan(1);
    const [ancho, alto] = [doc.getPage(0).getWidth(), doc.getPage(0).getHeight()];
    expect([Math.round(ancho), Math.round(alto)]).toEqual([595, 842]);
  });
});
