import { describe, expect, it } from 'vitest';

import {
  AutorNoPuedeAprobarError,
  DatoLecturaInvalidoError,
  GrafoInvalidoError,
  LecturaIncompletaError,
  NoEsAutorError,
  RecursoInvalidoError,
  TransicionInvalidaError,
  VersionNoEditableError,
} from '../../../../src/modules/contenido/domain/errors/errores-contenido';
import { ErrorDeNegocio, TipoErrorNegocio } from '../../../../src/modules/shared-kernel/public-api';

/** Nivel 1 — errores-contenido.ts: tipo (código HTTP) y mensaje de cada error de Contenido. */
describe('[Contenido][Menor][Fast] Errores de Contenido', () => {
  it.each<[string, ErrorDeNegocio, TipoErrorNegocio, RegExp]>([
    ['dato inválido', new DatoLecturaInvalidoError('Falta título'), 'VALIDACION', /^Falta título$/],
    ['versión no editable', new VersionNoEditableError(), 'CONFLICTO', /crea una nueva versión/],
    ['transición inválida', new TransicionInvalidaError('No se puede'), 'CONFLICTO', /^No se puede$/],
    ['autor no aprueba', new AutorNoPuedeAprobarError(), 'PROHIBIDO', /debe revisarla otra persona/],
    ['no es autor', new NoEsAutorError(), 'PROHIBIDO', /Solo la persona que escribe/],
    ['recurso inválido', new RecursoInvalidoError('Muy pesado'), 'VALIDACION', /^Muy pesado$/],
  ])('%s', (_caso, error, tipo, mensaje) => {
    expect(error.tipo).toBe(tipo);
    expect(error.message).toMatch(mensaje);
  });

  it('lectura incompleta y grafo inválido listan cada problema', () => {
    const incompleta = new LecturaIncompletaError(['falta texto', 'faltan preguntas']);
    expect(incompleta.message).toBe('La lectura aún no está lista: falta texto · faltan preguntas');
    expect(incompleta.detalle).toEqual({ problemas: ['falta texto', 'faltan preguntas'] });
    const grafo = new GrafoInvalidoError(['nodo suelto']);
    expect(grafo.problemas).toEqual(['nodo suelto']);
    expect(grafo.message).toMatch(/historia ramificada tiene problemas: nodo suelto/);
  });
});
