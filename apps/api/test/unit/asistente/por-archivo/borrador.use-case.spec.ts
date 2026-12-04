import { describe, expect, it, vi } from 'vitest';

import { BorradorUseCase } from '../../../../src/modules/asistente/application/use-cases/borrador.use-case';
import { borradorRetroalimentacion } from '../../../../src/modules/asistente/domain/services/borrador-retroalimentacion';
import { NoEncontradoError, RespuestaAbiertaParaDocente } from '../../../../src/modules/shared-kernel/public-api';
import { TEXTO_KILLA } from '../dobles';

/**
 * Nivel 1 — borrador.use-case.ts (RF-075, RN-17): un borrador de retroalimentación para una respuesta abierta de un
 * estudiante de la docente. No se guarda: la docente lo edita y decide.
 */
const RESPUESTA: RespuestaAbiertaParaDocente = {
  respuestaId: 'resp-1',
  estudianteId: 'est-a',
  rangoEdad: 'R2',
  enunciado: '¿Qué harías tú?',
  habilidad: 'CRI',
  minPalabras: null,
  respuesta: 'Lo ayudaría',
  texto: TEXTO_KILLA,
};

describe('[Asistente][Core][Fast] BorradorUseCase: propuesta para la docente (RF-075)', () => {
  it('pide la respuesta solo para esa docente y devuelve el borrador con sus criterios', async () => {
    const respuestas = { respuestaParaDocente: vi.fn(async () => RESPUESTA) };
    const r = await new BorradorUseCase(respuestas).borrador('docente-1', 'resp-1');
    expect(respuestas.respuestaParaDocente).toHaveBeenCalledWith('docente-1', 'resp-1');
    expect(r).toEqual({ respuestaId: 'resp-1', ...borradorRetroalimentacion(RESPUESTA) });
    expect(r.criterios).toEqual({ palabras: 2, suficiente: false, daRazones: false, usaElTexto: false });
  });

  it('no devuelve datos del niño ni lo que escribió', async () => {
    const r = await new BorradorUseCase({ respuestaParaDocente: async () => RESPUESTA }).borrador('docente-1', 'resp-1');
    expect(Object.keys(r).sort()).toEqual(['borrador', 'criterios', 'respuestaId']);
    expect(JSON.stringify(r)).not.toMatch(/est-a|Lo ayudaría/);
  });

  it('RN-17: si no es de su aula, no existe o no es abierta, responde 404', async () => {
    await expect(new BorradorUseCase({ respuestaParaDocente: async () => null }).borrador('docente-2', 'resp-1')).rejects.toBeInstanceOf(NoEncontradoError);
  });
});
