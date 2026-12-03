import { describe, expect, it } from 'vitest';

import {
  DiagnosticoIncompletoError,
  ItemFueraDeOrdenError,
  RespuestaInvalidaError,
  SinRetoPendienteError,
  TransicionDiagnosticoError,
} from '../../../../src/modules/diagnostico/domain/errors/errores-diagnostico';
import { ErrorDeNegocio } from '../../../../src/modules/shared-kernel/public-api';

/** Nivel 1 — errores-diagnostico.ts: avisos para el niño, en palabras sencillas (409 conflicto o 400 validación). */
describe('[Diagnostico][Menor][Fast] Errores del Diagnóstico', () => {
  it('conflictos del reto con su mensaje', () => {
    expect(new SinRetoPendienteError()).toMatchObject({ tipo: 'CONFLICTO', message: 'No tienes retos pendientes: ¡ya completaste tu reto!' });
    expect(new TransicionDiagnosticoError('Este reto ya terminó')).toMatchObject({ tipo: 'CONFLICTO', message: 'Este reto ya terminó', name: 'TransicionDiagnosticoError' });
    expect(new ItemFueraDeOrdenError()).toMatchObject({ tipo: 'CONFLICTO', message: 'Responde la pregunta que tienes en pantalla' });
  });

  it('una opción que no existe es de validación', () => {
    expect(new RespuestaInvalidaError()).toMatchObject({ tipo: 'VALIDACION', message: 'Elige una de las opciones' });
  });

  it('el reto incompleto dice cuántas faltan, en singular o plural, y lo entrega como dato', () => {
    expect(new DiagnosticoIncompletoError(1)).toMatchObject({ message: 'Aún faltan 1 pregunta para terminar el reto', detalle: { faltan: 1 }, tipo: 'CONFLICTO' });
    expect(new DiagnosticoIncompletoError(4)).toMatchObject({ message: 'Aún faltan 4 preguntas para terminar el reto', detalle: { faltan: 4 } });
  });

  it('todos son errores de negocio', () => {
    for (const e of [new SinRetoPendienteError(), new TransicionDiagnosticoError('x'), new ItemFueraDeOrdenError(), new RespuestaInvalidaError(), new DiagnosticoIncompletoError(2)]) {
      expect(e).toBeInstanceOf(ErrorDeNegocio);
    }
  });
});
