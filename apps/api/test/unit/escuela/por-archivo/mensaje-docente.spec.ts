import { describe, expect, it } from 'vitest';

import {
  esSticker,
  MAX_CARACTERES_MENSAJE,
  MensajeDocente,
  STICKERS,
  textoDeMensaje,
} from '../../../../src/modules/escuela/domain/entities/mensaje-docente';
import { DatoMensajeInvalidoError } from '../../../../src/modules/escuela/domain/errors/errores-escuela';

/**
 * Nivel 1 — mensaje-docente.ts: los mensajitos de la docente (solo de ida) llevan un sticker y hasta 140 caracteres.
 * Valores límite del texto: 0, 140 y 141 caracteres (contando emojis como uno).
 */
const AHORA = new Date('2026-10-15T15:00:00Z');

describe('[Escuela][Menor][Fast] Mensajito de la docente: sticker y texto', () => {
  it('reconoce los 8 stickers y rechaza otros', () => {
    expect(STICKERS).toHaveLength(8);
    for (const s of STICKERS) expect(esSticker(s)).toBe(true);
    expect(esSticker('CALAVERA')).toBe(false);
    expect(esSticker('estrella')).toBe(false);
  });

  it('limpia los espacios de más', () => {
    expect(textoDeMensaje('  ¡Muy   bien,\n\tchicos! ')).toBe('¡Muy bien, chicos!');
  });

  it.each([
    ['vacío', '', false],
    ['solo espacios', '   ', false],
    ['140 caracteres', 'a'.repeat(140), true],
    ['141 caracteres', 'a'.repeat(141), false],
    ['140 emojis (cada uno cuenta 1)', '⭐'.repeat(140), true],
  ])('texto %s', (_caso, texto, valido) => {
    expect(MAX_CARACTERES_MENSAJE).toBe(140);
    if (valido) expect(textoDeMensaje(texto)).toBe(texto);
    else expect(() => textoDeMensaje(texto)).toThrow(DatoMensajeInvalidoError);
  });

  it('rechaza caracteres invisibles que podrían esconder algo', () => {
    expect(() => textoDeMensaje('hola​amigos')).toThrow('no se pueden mostrar');
  });
});

describe('[Escuela][Menor][Fast] Mensajito de la docente: envío a sus estudiantes', () => {
  let n = 0;
  const base = { envioId: 'env-1', generarId: () => `m-${++n}`, aulaId: 'a-1', docenteId: 'd-1', paraTodaElAula: true, sticker: 'ESTRELLA', texto: '¡Bien!', ahora: AHORA };

  it('crea un mensaje por estudiante, todos del mismo envío y sin leer', () => {
    const mensajes = MensajeDocente.enviar({ ...base, estudianteIds: ['e-1', 'e-2'] });
    expect(mensajes.map((m) => m.datos.estudianteId)).toEqual(['e-1', 'e-2']);
    expect(mensajes.every((m) => m.datos.envioId === 'env-1' && m.datos.leidoEn === null)).toBe(true);
    expect(new Set(mensajes.map((m) => m.id)).size).toBe(2);
  });

  it('sin estudiantes, con un sticker desconocido o sin texto no envía nada', () => {
    expect(() => MensajeDocente.enviar({ ...base, estudianteIds: [] })).toThrow('Aún no hay estudiantes');
    expect(() => MensajeDocente.enviar({ ...base, estudianteIds: ['e-1'], sticker: 'X' })).toThrow('Elige uno de los stickers');
    expect(() => MensajeDocente.enviar({ ...base, estudianteIds: ['e-1'], texto: ' ' })).toThrow(DatoMensajeInvalidoError);
  });

  it('desde la base de datos conserva sus datos', () => {
    const [m] = MensajeDocente.enviar({ ...base, estudianteIds: ['e-1'] });
    expect(MensajeDocente.desdePersistencia({ ...m!.datos }).datos.texto).toBe('¡Bien!');
  });
});
