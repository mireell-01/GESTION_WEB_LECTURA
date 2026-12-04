import { describe, expect, it } from 'vitest';

import { respuestaEnTexto, vistaRespuestaAbierta, vistaSesion } from '../../../../src/modules/lectura/application/dto/lectura.dto';
import { RespuestaItem, SesionLectura } from '../../../../src/modules/lectura/domain/entities/sesion-lectura';
import { ordenMostrado } from '../../../../src/modules/lectura/domain/services/correccion';
import { Guion } from '../../../../src/modules/lectura/domain/services/guion';
import { lecturaDeEjemplo } from '../dobles';

/**
 * Nivel 1 — dto/lectura.dto.ts: lo que ve el niño (sin claves), lo que respondió dicho en palabras (para defenderlo y
 * para la docente) y la respuesta abierta en la revisión.
 */
const AHORA = new Date('2026-12-02T15:00:00.000Z');
const g = new Guion(lecturaDeEjemplo());
const s = SesionLectura.iniciar({ id: 'ses-1', estudianteId: 'nino-1', lecturaId: 'lectura-killa', versionLecturaId: 'version-killa-1', asignacionId: null, esRepeticion: false, ahora: AHORA });
const r = (contenido: RespuestaItem['contenido']) => ({ contenido }) as RespuestaItem;

describe('[Lectura][Menor][Fast] Vistas de Lectura', () => {
  it('lo respondido en palabras, para cada forma de responder', () => {
    const item = (id: string) => g.paso(id)!.item;
    expect(respuestaEnTexto(g, s.id, item('it-sel'), r({ indice: 1 }))).toBe('Le dolía algo');
    expect(respuestaEnTexto(g, s.id, { ...item('it-sel'), multiple: true }, r({ indices: [0, 2] }))).toBe('Estaba feliz · Tenía sueño');
    const orden = [0, 1, 2].map((k) => ordenMostrado(3, 'ses-1:it-ord').indexOf(k));
    expect(respuestaEnTexto(g, s.id, item('it-ord'), r({ orden }))).toBe('No quiso comer → Vio la espina → Le quitó la espina');
    expect(respuestaEnTexto(g, s.id, item('it-evid'), r({ oraciones: ['o3', 'o4'] }))).toBe('Un día Pancho no quiso comer. Killa vio que tenía una espina en la pata.');
    expect(respuestaEnTexto(g, s.id, item('it-esc'), r({ texto: 'Por la espina', porVoz: false }))).toBe('Por la espina');
    expect(respuestaEnTexto(g, s.id, item('it-esc'), undefined)).toBe('');
  });

  it('a los 6–7 años la lectura se ofrece en voz alta; la predicción todavía no tiene respuesta', () => {
    const r1 = new Guion(lecturaDeEjemplo({ rangoEdad: 'R1' }));
    expect(vistaSesion(s, r1).lectura.leerEnVozAlta).toBe(true);
    expect(vistaSesion(s, g)).toMatchObject({ lectura: { leerEnVozAlta: false }, prediccion: { respuesta: null }, progreso: { hechas: 0, total: 6 }, cierre: null, resumen: null, historia: null });
  });

  it('la pregunta en pantalla nunca lleva sus índices correctos ni la explicación', () => {
    const viva = SesionLectura.desdePersistencia(structuredClone(s.propsSnapshot) as SesionLectura['propsSnapshot']);
    viva.predecir(g, { texto: 'Algo pasará' }, AHORA);
    const texto = JSON.stringify(vistaSesion(viva, g).pregunta);
    expect(texto).not.toContain('indicesCorrectos');
    expect(texto).not.toContain('Explicación de');
  });

  it('la respuesta abierta para la docente: dictada, con su defensa y fecha en ISO', () => {
    const base = s.propsSnapshot;
    const conRespuestas = SesionLectura.desdePersistencia({
      ...base,
      respuestas: [
        { id: 'r-esc', itemId: 'it-esc', habilidad: 'ARG', modalidad: 'ESCRITURA', contenido: { texto: 'Le dolía la pata', porVoz: true }, esCorrecta: null, pistasUsadas: 0, puntajeItem: null, estado: 'PENDIENTE_REVISION', idempotencyKey: 'k', respondidaEn: AHORA, usos: [], justificacion: { modalidad: 'SELECCION', texto: null, opcionElegida: { indices: [0], texto: 'Porque lo dice el texto' }, creadaEn: AHORA }, valoracion: null },
      ],
    });
    const vista = vistaRespuestaAbierta(conRespuestas, g, conRespuestas.respuestas[0]!, { id: 'nino-1', alias: 'Puma', avatar: 'zorro' });
    expect(vista).toEqual({
      respuestaId: 'r-esc', estado: 'PENDIENTE_REVISION', estudiante: { id: 'nino-1', alias: 'Puma', avatar: 'zorro' },
      lectura: { id: 'lectura-killa', titulo: 'Killa y la llama' }, pregunta: { enunciado: 'Pregunta it-esc', habilidad: 'ARG' },
      respuesta: 'Le dolía la pata', porVoz: true, defiende: null, justificacion: 'Porque lo dice el texto', respondidaEn: '2026-12-02T15:00:00.000Z', valoracion: null,
    });
  });
});
