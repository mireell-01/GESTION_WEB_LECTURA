import { describe, expect, it } from 'vitest';

import { RecompensaNoEsTuyaError } from '../../../../src/modules/gamificacion/domain/errors/errores-gamificacion';
import { ponerse, quitarse, SIN_APARIENCIA } from '../../../../src/modules/gamificacion/domain/services/apariencia';

/** Nivel 1 — domain/services/apariencia.ts (RF-062): un accesorio y un personaje a la vez, solo lo que ya canjeó. */
describe('[Gamificacion][Menor][Fast] Lo que el niño tiene puesto (RF-062)', () => {
  it('al empezar no tiene nada puesto y ese valor no se puede cambiar', () => {
    expect(SIN_APARIENCIA).toEqual({ accesorioId: null, personajeId: null });
    expect(Object.isFrozen(SIN_APARIENCIA)).toBe(true);
  });

  it('ponerse un accesorio cambia solo el accesorio; un personaje, solo el personaje', () => {
    const conLupa = ponerse(SIN_APARIENCIA, { id: 'lupa', tipo: 'ACCESORIO' }, true);
    expect(conLupa).toEqual({ accesorioId: 'lupa', personajeId: null });
    const conLlama = ponerse(conLupa, { id: 'llama', tipo: 'PERSONAJE' }, true);
    expect(conLlama).toEqual({ accesorioId: 'lupa', personajeId: 'llama' });
    expect(ponerse(conLlama, { id: 'gorra', tipo: 'ACCESORIO' }, true)).toEqual({ accesorioId: 'gorra', personajeId: 'llama' });
    expect(conLupa).toEqual({ accesorioId: 'lupa', personajeId: null });
  });

  it('lo que no canjeó no se lo puede poner', () => {
    expect(() => ponerse(SIN_APARIENCIA, { id: 'corona', tipo: 'ACCESORIO' }, false)).toThrow(RecompensaNoEsTuyaError);
  });

  it('quitarse saca solo esa recompensa; si no la tenía puesta, nada cambia', () => {
    const puesta = { accesorioId: 'lupa', personajeId: 'llama' };
    expect(quitarse(puesta, 'lupa')).toEqual({ accesorioId: null, personajeId: 'llama' });
    expect(quitarse(puesta, 'llama')).toEqual({ accesorioId: 'lupa', personajeId: null });
    expect(quitarse(puesta, 'dragon')).toEqual(puesta);
  });
});
