import { describe, expect, it, vi } from 'vitest';

import { PREGUNTA_EN_CURSO, RESPUESTAS_ABIERTAS } from '../../../src/modules/shared-kernel/application/asistencia-lectura';
import { RegistroPreguntaEnCursoDelegado, RegistroRespuestasAbiertasDelegado } from '../../../src/modules/shared-kernel/infrastructure/registros-integracion';

/**
 * Nivel 1 — asistencia-lectura.ts: lo que el asistente de lectura (Módulo 11) pide a Lectura sin depender de ella.
 * Sin Lectura registrada no hay pregunta en curso ni respuestas abiertas; con ella, se pregunta siempre con el niño o
 * la docente que pide, para que Lectura verifique que es suyo (RN-17).
 */
describe('[Compartido][Core][Fast] Puertos del asistente de lectura (RN-17)', () => {
  it('cada puerto se inyecta con su propio símbolo', () => {
    expect([PREGUNTA_EN_CURSO.description, RESPUESTAS_ABIERTAS.description]).toEqual(['PREGUNTA_EN_CURSO', 'RESPUESTAS_ABIERTAS']);
  });

  it('sin Lectura registrada, no hay pregunta en curso ni respuestas abiertas', async () => {
    expect(await new RegistroPreguntaEnCursoDelegado().preguntaDe('e-1', 's-1')).toBeNull();
    expect(await new RegistroRespuestasAbiertasDelegado().respuestaParaDocente('d-1', 'r-1')).toBeNull();
  });

  it('la pregunta en curso se pide con el niño y su sesión', async () => {
    const delegado = new RegistroPreguntaEnCursoDelegado();
    const lectura = { preguntaDe: vi.fn(async () => null) };
    delegado.registrar(lectura);
    await delegado.preguntaDe('e-1', 's-1');
    expect(lectura.preguntaDe).toHaveBeenCalledWith('e-1', 's-1');
  });

  it('la respuesta abierta se pide con la docente que la quiere ver', async () => {
    const delegado = new RegistroRespuestasAbiertasDelegado();
    const respuesta = { respuestaId: 'r-1' };
    const lectura = { respuestaParaDocente: vi.fn(async () => respuesta as never) };
    delegado.registrar(lectura);
    expect(await delegado.respuestaParaDocente('d-1', 'r-1')).toBe(respuesta);
    expect(lectura.respuestaParaDocente).toHaveBeenCalledWith('d-1', 'r-1');
  });
});
