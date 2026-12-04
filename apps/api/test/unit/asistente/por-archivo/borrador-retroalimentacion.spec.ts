import { describe, expect, it } from 'vitest';

import { borradorRetroalimentacion, criteriosDe } from '../../../../src/modules/asistente/domain/services/borrador-retroalimentacion';
import { TEXTO_KILLA } from '../dobles';

/**
 * Nivel 1 — borrador-retroalimentacion.ts (RF-075, RN-19): los criterios de una respuesta abierta y el borrador para la
 * docente (algo que hizo bien, una sola mejora y una pregunta según la habilidad). Es solo una propuesta.
 */
const base = { minPalabras: null, rangoEdad: 'R2' as const, texto: TEXTO_KILLA };

describe('[Asistente][Core][Fast] Criterios de una respuesta abierta (RN-19)', () => {
  it('lo mínimo depende de la edad, salvo que la actividad lo fije', () => {
    const respuesta = 'Le quitó la espina';
    expect(criteriosDe({ ...base, respuesta, rangoEdad: 'R1' }).suficiente).toBe(true);
    expect(criteriosDe({ ...base, respuesta, rangoEdad: 'R2' }).suficiente).toBe(false);
    expect(criteriosDe({ ...base, respuesta, rangoEdad: 'R3' }).suficiente).toBe(false);
    expect(criteriosDe({ ...base, respuesta, rangoEdad: 'R3', minPalabras: 3 }).suficiente).toBe(true);
  });

  it('cuenta las palabras, ve si da razones y si se apoya en al menos dos palabras del texto', () => {
    expect(criteriosDe({ ...base, respuesta: 'Se fue ya que tenía miedo' })).toEqual({ palabras: 6, suficiente: true, daRazones: true, usaElTexto: false });
    expect(criteriosDe({ ...base, respuesta: 'La espina dolía' }).usaElTexto).toBe(false);
    expect(criteriosDe({ ...base, respuesta: 'Pancho tenía una espina en la pata' })).toEqual({ palabras: 7, suficiente: true, daRazones: false, usaElTexto: true });
  });
});

describe('[Asistente][Core][Fast] Borrador de retroalimentación para la docente (RF-075)', () => {
  it('respuesta corta: agradece y pide más detalle', () => {
    expect(borradorRetroalimentacion({ ...base, respuesta: 'No sé', habilidad: 'LIT' })).toEqual({
      borrador: 'Gracias por compartir lo que piensas. Intenta escribir un poco más: cuéntame tu idea con más detalle. ¿En qué parte del texto lo encontraste?',
      criterios: { palabras: 2, suficiente: false, daRazones: false, usaElTexto: false },
    });
  });

  it('con razones pero sin el texto: le pide buscar una parte que lo respalde', () => {
    expect(borradorRetroalimentacion({ ...base, respuesta: 'Creo que estaba triste porque extrañaba su casa', habilidad: 'INF' }).borrador).toBe(
      'Me gusta que expliques por qué lo piensas. Busca en el texto una parte que respalde tu idea. ¿Qué pista del texto te ayudó a darte cuenta?',
    );
  });

  it('con el texto pero sin razones: le pide agregar un «porque»', () => {
    expect(borradorRetroalimentacion({ ...base, respuesta: 'Pancho tenía una espina en la pata', habilidad: 'VOC' }).borrador).toBe(
      'Me gusta que uses lo que dice el texto. La próxima vez, agrega una razón con «porque…». ¿Puedes usar esa palabra en otra oración?',
    );
  });

  it('completa: lo celebra y la pregunta depende de la habilidad', () => {
    const respuesta = 'Pancho no quiso comer porque tenía una espina';
    expect(borradorRetroalimentacion({ ...base, respuesta, habilidad: 'ARG' }).borrador).toBe(
      'Me gusta que uses lo que dice el texto. ¡Tu respuesta está muy completa! ¿Qué otra razón podrías dar?',
    );
    expect(borradorRetroalimentacion({ ...base, respuesta, habilidad: 'CRI' }).borrador).toMatch(/¿Qué habrías hecho tú en su lugar\?$/);
  });

  it('nunca repite lo que escribió el niño', () => {
    const { borrador } = borradorRetroalimentacion({ ...base, respuesta: 'Mi perro Toby también se enfermó', habilidad: 'CRI' });
    expect(borrador).not.toMatch(/Toby|perro/);
  });
});
