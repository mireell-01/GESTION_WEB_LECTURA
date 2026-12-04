import { afterEach, describe, expect, it, vi } from 'vitest';

import { AUDIOS, convertirAWebp, duracionDeAudio, MAX_BYTES_AUDIO, MAX_BYTES_IMAGEN } from '@/features/contenido/archivos';

/**
 * Nivel 1 — archivos.ts (RF-023): la imagen se convierte a WebP de hasta 200 KB en el navegador de la docente y el
 * audio se mide antes de subirlo. Dobles: createImageBitmap, un lienzo que "comprime" a un tamaño que decide la prueba
 * y un Audio que entrega la duración que la prueba le da.
 */
const KB = 1024;
const archivo = (bytes: number, tipo: string, nombre = 'imagen') => new File([new Uint8Array(bytes)], nombre, { type: tipo });

/** Lienzo de mentira: el tamaño del WebP depende de la escala y la calidad, según la regla que le pase la prueba. */
function lienzoFalso(tamano: (ancho: number, calidad: number) => number, tipo = 'image/webp', nulo = false) {
  const lienzos: { width: number; height: number; drawImage: ReturnType<typeof vi.fn> }[] = [];
  vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width: 4000, height: 3000 })));
  vi.stubGlobal('document', {
    createElement: () => {
      const ctx = { drawImage: vi.fn() };
      const lienzo = {
        width: 0,
        height: 0,
        drawImage: ctx.drawImage,
        getContext: () => ctx,
        toBlob: (listo: (b: Blob | null) => void, _tipo: string, calidad: number) =>
          listo(nulo ? null : new Blob([new Uint8Array(tamano(lienzo.width, calidad))], { type: tipo })),
      };
      lienzos.push(lienzo);
      return lienzo;
    },
  });
  return lienzos;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('[Contenido][Core][Fast] Imágenes en WebP de hasta 200 KB (RF-023)', () => {
  it('los límites del SRS: imagen 200 KB, audio 2 MB y cuatro formatos de audio', () => {
    expect(MAX_BYTES_IMAGEN).toBe(200 * KB);
    expect(MAX_BYTES_AUDIO).toBe(2 * KB * KB);
    expect(AUDIOS).toEqual(['audio/mpeg', 'audio/ogg', 'audio/webm', 'audio/mp4']);
  });

  it.each([
    ['WebP', 'image/webp'],
    ['AVIF', 'image/avif'],
  ])('un %s de 200 KB justos se sube tal cual, sin convertir', async (_n, tipo) => {
    const bitmap = vi.fn();
    vi.stubGlobal('createImageBitmap', bitmap);
    const original = archivo(200 * KB, tipo);
    expect(await convertirAWebp(original)).toBe(original);
    expect(bitmap).not.toHaveBeenCalled();
  });

  it('un WebP de 200 KB + 1 byte sí se convierte', async () => {
    lienzoFalso(() => 150 * KB);
    const resultado = await convertirAWebp(archivo(200 * KB + 1, 'image/webp'));
    expect(resultado.type).toBe('image/webp');
    expect(resultado.size).toBe(150 * KB);
  });

  it('una foto grande se reduce a 1600 px por lado y baja la calidad hasta entrar en 200 KB', async () => {
    const calidades: number[] = [];
    const lienzos = lienzoFalso((_ancho, calidad) => {
      calidades.push(calidad);
      return calidad > 0.6 ? 260 * KB : 199 * KB;
    });
    const resultado = await convertirAWebp(archivo(3 * KB * KB, 'image/jpeg'));
    expect(resultado.size).toBe(199 * KB);
    expect(lienzos[0]).toMatchObject({ width: 1600, height: 1200 });
    expect(lienzos[0]!.drawImage).toHaveBeenCalledTimes(1);
    expect(calidades).toEqual([0.85, 0.72, 0.6]);
  });

  it('si ninguna calidad alcanza, prueba con un tamaño menor', async () => {
    const lienzos = lienzoFalso((ancho) => (ancho > 1000 ? 300 * KB : 120 * KB));
    await convertirAWebp(archivo(KB * KB, 'image/png'));
    expect(lienzos.map((l) => l.width)).toEqual([1600, 1280, 960]);
  });

  it('si no hay forma de bajar de 200 KB, lo dice', async () => {
    lienzoFalso(() => 201 * KB);
    await expect(convertirAWebp(archivo(KB * KB, 'image/png'))).rejects.toThrow('No se pudo reducir la imagen a 200 KB. Prueba con una imagen más pequeña.');
  });

  it.each([
    ['devuelve PNG en vez de WebP', false, 'image/png'],
    ['no devuelve nada', true, 'image/webp'],
  ])('si el navegador %s, pide usar otro navegador', async (_caso, nulo, tipo) => {
    lienzoFalso(() => 10 * KB, tipo, nulo);
    await expect(convertirAWebp(archivo(KB * KB, 'image/jpeg'))).rejects.toThrow('Este navegador no puede convertir imágenes a WebP. Usa Chrome, Edge o Firefox.');
  });
});

describe('[Contenido][Menor][Fast] Duración del audio de un cuento', () => {
  /** Audio de mentira: al recibir su src, entrega la duración indicada (o falla). */
  function audioFalso(duracion: number | 'error') {
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:audio-1');
    const liberar = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    vi.stubGlobal(
      'Audio',
      class {
        preload = '';
        duration = Number.NaN;
        onloadedmetadata: (() => void) | null = null;
        onerror: (() => void) | null = null;
        set src(_url: string) {
          if (duracion === 'error') this.onerror?.();
          else {
            this.duration = duracion;
            this.onloadedmetadata?.();
          }
        }
      },
    );
    return liberar;
  }

  it.each([
    [12.4, 12],
    [12.5, 13],
    [0.3, 1],
  ])('%s s se muestran como %s s (nunca menos de 1)', async (duracion, esperado) => {
    const liberar = audioFalso(duracion);
    expect(await duracionDeAudio(archivo(KB, 'audio/mpeg', 'cuento.mp3'))).toBe(esperado);
    expect(liberar).toHaveBeenCalledWith('blob:audio-1');
  });

  it('sin duración conocida (transmisión) o si el audio no se puede leer: null, y libera la URL', async () => {
    audioFalso(Number.POSITIVE_INFINITY);
    expect(await duracionDeAudio(archivo(KB, 'audio/ogg'))).toBeNull();
    vi.restoreAllMocks();
    const liberar = audioFalso('error');
    expect(await duracionDeAudio(archivo(KB, 'audio/webm'))).toBeNull();
    expect(liberar).toHaveBeenCalledWith('blob:audio-1');
  });
});
