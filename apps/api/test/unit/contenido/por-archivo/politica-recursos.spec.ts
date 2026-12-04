import { describe, expect, it } from 'vitest';

import { RecursoInvalidoError } from '../../../../src/modules/contenido/domain/errors/errores-contenido';
import {
  detectarTipoMime,
  MAX_BYTES_AUDIO,
  MAX_BYTES_IMAGEN,
  MAX_RECURSOS,
  validarArchivo,
  validarDeclaracion,
} from '../../../../src/modules/contenido/domain/services/politica-recursos';

/**
 * Nivel 1 — politica-recursos.ts (RF-023): imágenes y audios livianos (pensados para internet lento), del formato
 * que dicen ser (se revisa la "firma" de los primeros bytes) y con texto alternativo para quien no ve la imagen.
 */
const bytes = (...partes: (string | number[])[]) =>
  Uint8Array.from(partes.flatMap((p) => (typeof p === 'string' ? [...p].map((c) => c.charCodeAt(0)) : p)).concat(Array(12).fill(0)));

describe('[Contenido][Core][Fast] Formato real de cada archivo (firma de bytes)', () => {
  it.each([
    ['WebP', bytes('RIFF', [0, 0, 0, 0], 'WEBP'), 'image/webp'],
    ['AVIF', bytes([0, 0, 0, 0], 'ftypavif'), 'image/avif'],
    ['M4A', bytes([0, 0, 0, 0], 'ftypM4A '), 'audio/mp4'],
    ['MP3 con etiqueta ID3', bytes('ID3'), 'audio/mpeg'],
    ['MP3 sin etiqueta', bytes([0xff, 0xfb]), 'audio/mpeg'],
    ['OGG', bytes('OggS'), 'audio/ogg'],
    ['WebM', bytes([0x1a, 0x45, 0xdf, 0xa3]), 'audio/webm'],
    ['PNG (no permitido)', bytes([0x89], 'PNG'), null],
  ])('%s', (_caso, archivo, tipo) => {
    expect(detectarTipoMime(archivo)).toBe(tipo);
  });

  it('un archivo de menos de 12 bytes no se reconoce', () => {
    expect(detectarTipoMime(Uint8Array.from([0x49, 0x44, 0x33]))).toBeNull();
  });

  it('el archivo debe medir lo declarado y ser del formato declarado', () => {
    const webp = bytes('RIFF', [0, 0, 0, 0], 'WEBP');
    expect(() => validarArchivo(webp, { tipoMime: 'image/webp', bytes: webp.length })).not.toThrow();
    expect(() => validarArchivo(webp, { tipoMime: 'image/webp', bytes: webp.length + 1 })).toThrow('tamaño declarado');
    expect(() => validarArchivo(webp, { tipoMime: 'image/avif', bytes: webp.length })).toThrow('formato declarado');
  });
});

describe('[Contenido][Core][Fast] Declaración de un recurso: tipo, peso, texto alternativo y duración', () => {
  const imagen = { tipo: 'IMAGEN', tipoMime: 'image/webp', bytes: 1000, textoAlternativo: 'Una llama en el cerro' };
  const audio = { tipo: 'AUDIO', tipoMime: 'audio/mpeg', bytes: 1000, duracionSeg: 60 };

  it('límites: imagen 200 KB, audio 2 MB, hasta 20 recursos', () => {
    expect([MAX_BYTES_IMAGEN, MAX_BYTES_AUDIO, MAX_RECURSOS]).toEqual([204_800, 2_097_152, 20]);
  });

  it('valores límite del peso: 1 byte y el máximo sí; 0 y máximo + 1, no', () => {
    expect(() => validarDeclaracion({ ...imagen, bytes: 1 })).not.toThrow();
    expect(() => validarDeclaracion({ ...imagen, bytes: MAX_BYTES_IMAGEN })).not.toThrow();
    expect(() => validarDeclaracion({ ...imagen, bytes: MAX_BYTES_IMAGEN + 1 })).toThrow('200 KB');
    expect(() => validarDeclaracion({ ...imagen, bytes: 0 })).toThrow(RecursoInvalidoError);
    expect(() => validarDeclaracion({ ...audio, bytes: MAX_BYTES_AUDIO })).not.toThrow();
    expect(() => validarDeclaracion({ ...audio, bytes: MAX_BYTES_AUDIO + 1 })).toThrow('2 MB');
  });

  it('solo imágenes WebP/AVIF y audios MP3/OGG/WebM/M4A', () => {
    expect(() => validarDeclaracion({ ...imagen, tipoMime: 'image/png' })).toThrow('WebP o AVIF');
    expect(() => validarDeclaracion({ ...audio, tipoMime: 'audio/wav' })).toThrow('MP3, OGG, WebM o M4A');
    expect(() => validarDeclaracion({ ...imagen, tipo: 'VIDEO' })).toThrow('imagen o un audio');
  });

  it('la imagen necesita texto alternativo (3 a 250 caracteres); el audio no', () => {
    expect(() => validarDeclaracion({ ...imagen, textoAlternativo: '  ' })).toThrow('texto alternativo');
    expect(() => validarDeclaracion({ ...imagen, textoAlternativo: 'Ab' })).toThrow('texto alternativo');
    expect(() => validarDeclaracion({ ...imagen, textoAlternativo: 'a'.repeat(251) })).toThrow('250');
    expect(validarDeclaracion({ ...audio, textoAlternativo: null }).textoAlternativo).toBeNull();
  });

  it('la duración del audio va de 1 a 900 s; en una imagen se ignora', () => {
    expect(validarDeclaracion({ ...audio, duracionSeg: 900 }).duracionSeg).toBe(900);
    expect(() => validarDeclaracion({ ...audio, duracionSeg: 901 })).toThrow('1 a 900');
    expect(() => validarDeclaracion({ ...audio, duracionSeg: 0 })).toThrow('1 a 900');
    expect(validarDeclaracion({ ...imagen, duracionSeg: 30 }).duracionSeg).toBeNull();
  });
});
