import { describe, expect, it } from 'vitest';

import { filtrarPalabras, palabrasDe } from '../../../src/modules/shared-kernel/domain/services/filtro-palabras';

/**
 * Nivel 1 — filtro-palabras.ts (RF-041, RF-073): lo que escriben o dictan los niños, y lo que les responde el asistente,
 * no muestra groserías. Caja negra con disfraces típicos (tildes, mayúsculas, números, letras repetidas, plurales) y
 * palabras de los cuentos que NO deben taparse.
 */
const filtra = (texto: string) => filtrarPalabras(texto).filtrado;

describe('[Compartido][Core][Fast] Filtro de palabras no apropiadas (RF-041, RF-073)', () => {
  it('tapa la palabra con asteriscos y deja el resto igual', () => {
    expect(filtrarPalabras('Eres un idiota, Pancho.')).toEqual({ texto: 'Eres un ******, Pancho.', filtrado: true });
  });

  it.each([
    ['con tilde', 'estúpido'],
    ['en mayúsculas', 'IDIOTA'],
    ['con números', '1d10t4'],
    ['con símbolos', 'c@br0n'],
    ['con letras repetidas', 'idiotaaaa'],
    ['en plural', 'tarados'],
    ['en diminutivo', 'idiotita'],
    ['en aumentativo', 'pendejazo'],
  ])('reconoce la palabra %s', (_caso, palabra) => {
    expect(filtra(`eres ${palabra}`)).toBe(true);
  });

  it('una sigla corta se tapa con al menos 3 asteriscos', () => {
    expect(filtrarPalabras('ctm').texto).toBe('***');
  });

  it.each(['la zorra corre', 'la perra ladra', 'una concha del mar', 'la computadora', 'un cálculo difícil'])('no tapa «%s»', (texto) => {
    expect(filtrarPalabras(texto)).toEqual({ texto, filtrado: false });
  });

  it('un texto vacío o sin groserías queda igual', () => {
    expect(filtrarPalabras('')).toEqual({ texto: '', filtrado: false });
    expect(filtrarPalabras('El zorro miró la luna.')).toEqual({ texto: 'El zorro miró la luna.', filtrado: false });
  });
});

describe('[Compartido][Menor][Fast] Conteo de palabras', () => {
  it.each([
    ['', 0],
    ['   ', 0],
    ['Hola', 1],
    ['El niño leyó 3 cuentos.', 5],
    ['¡Qué   bonito! ¿verdad?', 3],
  ])('«%s» tiene %i palabras', (texto, n) => {
    expect(palabrasDe(texto)).toBe(n);
  });
});
