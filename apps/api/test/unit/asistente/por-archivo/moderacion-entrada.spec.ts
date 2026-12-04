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

  it('«soy feliz» no es un nombre', () => {
    expect(moderarEntrada('soy feliz')).toEqual({ texto: 'soy feliz', motivo: null });
  });

  it('tapa las groserías', () => {
    expect(moderarEntrada('eres un tarado')).toEqual({ texto: 'eres un ******', motivo: 'INAPROPIADO' });
  });

  it('con datos personales y groserías, quita ambos y el motivo es datos personales', () => {
    expect(moderarEntrada('Me llamo Ana, tarado')).toEqual({ texto: 'Me llamo [nombre], ******', motivo: 'DATOS_PERSONALES' });
  });
});
