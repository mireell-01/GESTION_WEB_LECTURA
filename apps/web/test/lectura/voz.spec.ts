import { afterEach, describe, expect, it, vi } from 'vitest';

import { dictar, leerEnVozAlta, puedeDictar, puedeLeerEnVozAlta, VELOCIDADES } from '@/features/lectura/voz';

/**
 * Nivel 1 — voz.ts: lectura en voz alta (RF-050) y dictado (RF-049). El navegador se reemplaza por dobles: una
 * síntesis de voz que anota cada frase sin sonar y un reconocimiento que entrega lo que la prueba le dicta. Así se
 * comprueba que LectoAventura no recibe audio: solo el texto que el niño confirma.
 */
class FraseFalsa {
  lang = '';
  rate = 1;
  onstart: (() => void) | null = null;
  onend: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(readonly text: string) {}
}

function sintesisFalsa() {
  const habladas: FraseFalsa[] = [];
  const voz = { speak: vi.fn((f: FraseFalsa) => habladas.push(f)), cancel: vi.fn() };
  vi.stubGlobal('window', { speechSynthesis: voz });
  vi.stubGlobal('SpeechSynthesisUtterance', FraseFalsa);
  return { voz, habladas };
}

class ReconocimientoFalso {
  static ultimo: ReconocimientoFalso | null = null;
  lang = '';
  interimResults = true;
  maxAlternatives = 5;
  onresult: ((e: { results: { transcript: string }[][] }) => void) | null = null;
  onerror: ((e: { error: string }) => void) | null = null;
  onend: (() => void) | null = null;
  start = vi.fn();
  stop = vi.fn();
  constructor() {
    ReconocimientoFalso.ultimo = this;
  }
}

const avisos = () => ({ alTexto: vi.fn(), alError: vi.fn(), alTerminar: vi.fn() });

afterEach(() => {
  vi.unstubAllGlobals();
  ReconocimientoFalso.ultimo = null;
});

describe('[Lectura][Core][Fast] Lectura en voz alta, oración por oración (RF-050)', () => {
  it('las tres velocidades del SRS: 0,75×, 1× y 1,25×', () => {
    expect(VELOCIDADES).toEqual([0.75, 1, 1.25]);
  });

  it('sin navegador o sin síntesis de voz, no se ofrece leer en voz alta', () => {
    expect(puedeLeerEnVozAlta()).toBe(false);
    vi.stubGlobal('window', {});
    expect(puedeLeerEnVozAlta()).toBe(false);
    sintesisFalsa();
    expect(puedeLeerEnVozAlta()).toBe(true);
  });

  it('lee en orden, en español de Perú y a la velocidad elegida; avisa cada inicio y el final', () => {
    const { voz, habladas } = sintesisFalsa();
    const p = { velocidad: 0.75, alEmpezar: vi.fn(), alTerminar: vi.fn() };
    leerEnVozAlta(['Killa vio a Pancho.', 'Tenía una espina.'], p);
    expect(voz.cancel).toHaveBeenCalledTimes(1); // calla lo que estuviera sonando antes
    expect(habladas).toHaveLength(1);
    expect(habladas[0]).toMatchObject({ text: 'Killa vio a Pancho.', lang: 'es-PE', rate: 0.75 });
    habladas[0]!.onstart!();
    expect(p.alEmpezar).toHaveBeenLastCalledWith(0);
    habladas[0]!.onend!();
    expect(habladas[1]!.text).toBe('Tenía una espina.');
    habladas[1]!.onstart!();
    expect(p.alEmpezar).toHaveBeenLastCalledWith(1);
    expect(p.alTerminar).not.toHaveBeenCalled();
    habladas[1]!.onend!();
    expect(p.alTerminar).toHaveBeenCalledTimes(1);
  });

  it('si una frase falla, sigue con la siguiente', () => {
    const { habladas } = sintesisFalsa();
    leerEnVozAlta(['Uno.', 'Dos.'], { velocidad: 1 });
    habladas[0]!.onerror!();
    expect(habladas.map((f) => f.text)).toEqual(['Uno.', 'Dos.']);
  });

  it('al detener, calla la voz y no lee nada más', () => {
    const { voz, habladas } = sintesisFalsa();
    const alTerminar = vi.fn();
    const detener = leerEnVozAlta(['Uno.', 'Dos.'], { velocidad: 1.25, alTerminar });
    detener();
    expect(voz.cancel).toHaveBeenCalledTimes(2);
    habladas[0]!.onend!();
    expect(habladas).toHaveLength(1);
    expect(alTerminar).not.toHaveBeenCalled();
  });

  it('sin textos, termina enseguida', () => {
    sintesisFalsa();
    const alTerminar = vi.fn();
    leerEnVozAlta([], { velocidad: 1, alTerminar });
    expect(alTerminar).toHaveBeenCalledTimes(1);
  });
});

describe('[Lectura][Core][Fast] Dictado: solo llega el texto que el niño confirma (RF-049)', () => {
  it('se ofrece si el navegador tiene reconocimiento, con o sin prefijo webkit', () => {
    expect(puedeDictar()).toBe(false);
    vi.stubGlobal('window', {});
    expect(puedeDictar()).toBe(false);
    vi.stubGlobal('window', { webkitSpeechRecognition: ReconocimientoFalso });
    expect(puedeDictar()).toBe(true);
    vi.stubGlobal('window', { SpeechRecognition: ReconocimientoFalso });
    expect(puedeDictar()).toBe(true);
  });

  it('sin reconocimiento: pide escribir la respuesta y termina', () => {
    vi.stubGlobal('window', {});
    const p = avisos();
    dictar(p)();
    expect(p.alError).toHaveBeenCalledWith('Tu dispositivo no permite dictar. Escribe tu respuesta.');
    expect(p.alTerminar).toHaveBeenCalledTimes(1);
  });

  it('escucha en español de Perú una sola frase y entrega la transcripción limpia', () => {
    vi.stubGlobal('window', { SpeechRecognition: ReconocimientoFalso });
    const p = avisos();
    const detener = dictar(p);
    const r = ReconocimientoFalso.ultimo!;
    expect(r).toMatchObject({ lang: 'es-PE', interimResults: false, maxAlternatives: 1 });
    expect(r.start).toHaveBeenCalledTimes(1);
    r.onresult!({ results: [[{ transcript: ' tenía una' }], [{ transcript: 'espina ' }]] });
    expect(p.alTexto).toHaveBeenCalledWith('tenía una espina');
    r.onend!();
    expect(p.alTerminar).toHaveBeenCalledTimes(1);
    detener();
    expect(r.stop).toHaveBeenCalledTimes(1);
  });

  it('si no entendió nada, no entrega texto vacío', () => {
    vi.stubGlobal('window', { SpeechRecognition: ReconocimientoFalso });
    const p = avisos();
    dictar(p);
    ReconocimientoFalso.ultimo!.onresult!({ results: [[{ transcript: '   ' }], []] });
    expect(p.alTexto).not.toHaveBeenCalled();
  });

  it.each([
    ['not-allowed', 'Para dictar, permite el uso del micrófono.'],
    ['no-speech', 'No te escuchamos bien. Inténtalo otra vez.'],
    ['network', 'No te escuchamos bien. Inténtalo otra vez.'],
  ])('error «%s»: «%s»', (codigo, mensaje) => {
    vi.stubGlobal('window', { SpeechRecognition: ReconocimientoFalso });
    const p = avisos();
    dictar(p);
    ReconocimientoFalso.ultimo!.onerror!({ error: codigo });
    expect(p.alError).toHaveBeenCalledWith(mensaje);
  });
});
