import { describe, expect, it } from 'vitest';

import {
  LecturaIncompletaError,
  PasoFueraDeOrdenError,
  RespuestaInvalidaError,
  SinPistasError,
  TransicionSesionError,
  ValoracionInvalidaError,
} from '../../../../src/modules/lectura/domain/errors/errores-lectura';
import { ErrorDeNegocio } from '../../../../src/modules/shared-kernel/public-api';

/** Nivel 1 — errores-lectura.ts: avisos para el niño y la docente (409 conflicto o 400 validación). */
describe('[Lectura][Menor][Fast] Errores de Lectura', () => {
  it('conflictos con su mensaje; el de la pregunta en pantalla tiene uno por defecto', () => {
    expect(new TransicionSesionError('Esta lectura ya terminó')).toMatchObject({ tipo: 'CONFLICTO', message: 'Esta lectura ya terminó' });
    expect(new PasoFueraDeOrdenError()).toMatchObject({ tipo: 'CONFLICTO', message: 'Responde primero la pregunta que tienes en pantalla' });
    expect(new PasoFueraDeOrdenError('Ya respondiste esta pregunta').message).toBe('Ya respondiste esta pregunta');
    expect(new SinPistasError()).toMatchObject({ tipo: 'CONFLICTO', message: 'Ya usaste todas las pistas de esta pregunta: ¡inténtalo!' });
    expect(new ValoracionInvalidaError('Esta respuesta ya fue valorada')).toMatchObject({ tipo: 'CONFLICTO', name: 'ValoracionInvalidaError' });
  });

  it('una respuesta mal formada es de validación', () => {
    expect(new RespuestaInvalidaError('Elige una opción')).toMatchObject({ tipo: 'VALIDACION', message: 'Elige una opción' });
  });

  it('la lectura incompleta dice cuántas actividades faltan, en singular o plural', () => {
    expect(new LecturaIncompletaError(1)).toMatchObject({ message: 'Aún te falta 1 actividad para terminar la lectura', detalle: { faltan: 1 } });
    expect(new LecturaIncompletaError(3)).toMatchObject({ message: 'Aún te faltan 3 actividades para terminar la lectura', detalle: { faltan: 3 } });
  });

  it('todos son errores de negocio', () => {
    for (const e of [new TransicionSesionError('x'), new PasoFueraDeOrdenError(), new RespuestaInvalidaError('x'), new SinPistasError(), new LecturaIncompletaError(2), new ValoracionInvalidaError('x')]) {
      expect(e).toBeInstanceOf(ErrorDeNegocio);
    }
  });
});
