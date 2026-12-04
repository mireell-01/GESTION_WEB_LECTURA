import { describe, expect, it } from 'vitest';

import { MAX_CARACTERES_MENSAJE, moderarEntrada } from '../../../../src/modules/asistente/domain/services/moderacion-entrada';

/**
 * Nivel 1 — moderacion-entrada.ts (RF-073, RN-02, RN-16): antes de guardar o usar lo que escribe el niño, se quitan sus
 * datos personales y se tapan las groserías. Lo que queda es lo único que se conserva.
 */
describe('[Asistente][Core][Fast] Moderación de lo que escribe el niño (RF-073)', () => {
  it('un mensaje común queda igual, sin espacios de más', () => {
    expect(moderarEntrada('  ¿por qué   la llama no comía? ')).toEqual({ texto: '¿por qué la llama no comía?', motivo: null });
  });

  it('se corta en 300 caracteres', () => {
    expect(MAX_CARACTERES_MENSAJE).toBe(300);
    expect(moderarEntrada('b'.repeat(400)).texto).toHaveLength(300);
  });

  it.each([
    ['mi correo es ana.q@correo.pe', 'mi correo es [correo]'],
    ['mira www.juegos.com', 'mira [enlace]'],
    ['Me llamo Ana Quispe y mi celular es 987 654 321', 'Me llamo [nombre] y mi celular es [número]'],
    ['mi mamá se llama rosa mamani', 'mi mamá se llama [nombre]'],
    ['Soy Ana Quispe', 'Soy [nombre]'],
    ['vivo en Jr. Lima 123', 'vivo en [dirección]'],
    ['mi colegio se llama San Martín', 'mi colegio se llama [colegio]'],
  ])('quita los datos personales de «%s»', (mensaje, esperado) => {
    expect(moderarEntrada(mensaje)).toEqual({ texto: esperado, motivo: 'DATOS_PERSONALES' });
  });

  // Formas de escribir un dato personal que se escapaban (sondeo del 04/12/2026): dictado con letras, redes, apodos,
  // "vivo por…" y la escuela. Partición: una clase por forma.
  it.each([
    ['mi número es nueve ocho siete seis cinco cuatro tres dos uno', 'mi número es [número]'],
    ['mi cel es 9 8 7 seis cinco cuatro 3 2 1', 'mi cel es [número]'],
    ['mi teléfono: +51 951-234-567', 'mi teléfono: [número]'],
    ['mi correo es ana arroba gmail punto com', 'mi correo es [correo]'],
    ['escríbeme a ana@gmail', 'escríbeme a [correo]'],
    ['mi tiktok es @anita_123', 'mi tiktok es [enlace]'],
    ['mi facebook es ana.quispe.12', 'mi facebook es [enlace]'],
    ['búscame como @killa.lectora', 'búscame como [enlace]'],
    ['me dicen Pepito', 'me dicen [nombre]'],
    ['me apodan la Chiqui', 'me apodan [nombre]'],
    ['mi apodo es Toto', 'mi apodo es [nombre]'],
    ['vivo por el mercado de Pauza', 'vivo por [dirección]'],
    ['vivo cerca del puente Huanca', 'vivo cerca del [dirección]'],
    ['mi casa queda al costado de la plaza', 'mi casa queda al costado de [dirección]'],
    ['estudio en la escuela 38001 de Pauza', 'estudio en la escuela [colegio]'],
    ['mi escuela se llama Santa Rosa', 'mi escuela se llama [colegio]'],
    ['estudio en la I.E. N° 38145', 'estudio en la I.E. [colegio]'],
    ['mi hermano va a la IE 38001', 'mi hermano va a la [colegio]'],
  ])('también quita «%s»', (mensaje, esperado) => {
    expect(moderarEntrada(mensaje)).toEqual({ texto: esperado, motivo: 'DATOS_PERSONALES' });
  });

  // Valores límite de la regla nueva: 5 cifras no son un teléfono y 6 sí; una @ suelta no es un usuario.
  it.each([
    'soy feliz',
    'me dicen que lea más',
    'me dicen la verdad',
    'los tres cerditos y el lobo',
    'conté uno dos tres cuatro cinco y abrí los ojos',
    'Killa vive en el anexo de la comunidad',
    'la escuela del cuento era grande',
    'escribe a @ la maestra',
    'mi casa queda lejos',
    'mi facebook no abre',
  ])('«%s» no es un dato personal y queda igual', (mensaje) => {
    expect(moderarEntrada(mensaje)).toEqual({ texto: mensaje, motivo: null });
  });

  it('seis cifras dictadas sí son un número', () => {
    expect(moderarEntrada('uno dos tres cuatro cinco seis')).toEqual({ texto: '[número]', motivo: 'DATOS_PERSONALES' });
  });

  it('tapa las groserías', () => {
    expect(moderarEntrada('eres un tarado')).toEqual({ texto: 'eres un ******', motivo: 'INAPROPIADO' });
  });

  it('con datos personales y groserías, quita ambos y el motivo es datos personales', () => {
    expect(moderarEntrada('Me llamo Ana, tarado')).toEqual({ texto: 'Me llamo [nombre], ******', motivo: 'DATOS_PERSONALES' });
  });
});
