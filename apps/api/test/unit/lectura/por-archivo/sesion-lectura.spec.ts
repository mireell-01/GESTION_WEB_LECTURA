import { describe, expect, it } from 'vitest';

import {
  DIAS_PARA_ABANDONO,
  estaResuelta,
  MAX_CARACTERES_COMENTARIO,
  palabrasDeRespuesta,
  RespuestaItem,
  SesionLectura,
} from '../../../../src/modules/lectura/domain/entities/sesion-lectura';
import { LecturaIncompletaError, RespuestaInvalidaError, TransicionSesionError } from '../../../../src/modules/lectura/domain/errors/errores-lectura';
import { Guion } from '../../../../src/modules/lectura/domain/services/guion';
import { lecturaDeEjemplo } from '../dobles';

/**
 * Nivel 1 — entities/sesion-lectura.ts: bordes del agregado que no cubre el recorrido principal — el abandono a los 7
 * días exactos, el resumen del cierre, la rúbrica y lo que se guarda al nacer.
 */
const AHORA = new Date('2026-12-02T15:00:00.000Z');
const g = new Guion(lecturaDeEjemplo());
let n = 0;
const id = () => `gen-${++n}`;
const nueva = () => SesionLectura.iniciar({ id: 'ses-1', estudianteId: 'nino-1', lecturaId: 'lectura-killa', versionLecturaId: 'version-killa-1', asignacionId: null, esRepeticion: false, ahora: AHORA });
const responder = (s: SesionLectura, itemId: string, entrada: object) => s.responder(g, { itemId, entrada, idempotencyKey: id(), ahora: AHORA, generarId: id });
const respuesta = (p: Partial<RespuestaItem>): RespuestaItem => ({
  id: 'r', itemId: 'it-esc', habilidad: 'ARG', modalidad: 'ESCRITURA', contenido: {}, esCorrecta: null, pistasUsadas: 0, puntajeItem: null,
  estado: 'ENVIADA', idempotencyKey: 'k', respondidaEn: AHORA, usos: [], justificacion: null, valoracion: null, ...p,
});

describe('[Lectura][Core][Fast] SesionLectura: bordes', () => {
  it('al nacer guarda solo su estado (la hora va a las fechas, no como dato suelto)', () => {
    const s = nueva();
    expect(Object.keys(s.propsSnapshot)).not.toContain('ahora');
    expect(s.propsSnapshot).toMatchObject({ estado: 'INICIADA', iniciadaEn: AHORA, ultimaActividadEn: AHORA, finalizadaEn: null, respuestas: [], decisiones: [] });
  });

  it('desdePersistencia copia lo recibido: cambiar la sesión no toca el original', () => {
    const original = { ...nueva().propsSnapshot, respuestas: [respuesta({ usos: [{ nivel: 'P1', usadaEn: AHORA }] })], decisiones: [] };
    const s = SesionLectura.desdePersistencia(original);
    (s.respuestas[0]!.usos as unknown[]).push('otra');
    expect(original.respuestas[0]!.usos).toHaveLength(1);
  });

  it('el abandono llega a los 7 días exactos sin actividad, no un milisegundo antes; terminada no se abandona', () => {
    const limite = AHORA.getTime() + DIAS_PARA_ABANDONO * 24 * 3600_000;
    const s = nueva();
    expect(s.abandonarSiInactiva(new Date(limite - 1))).toBe(false);
    expect(s.abandonarSiInactiva(new Date(limite))).toBe(true);
    expect(s.estado).toBe('ABANDONADA');
    expect(s.abandonarSiInactiva(new Date(limite * 2))).toBe(false);
    expect(() => s.predecir(g, { texto: 'algo' }, AHORA)).toThrow('se cerró por falta de actividad');
  });

  it('el cierre sin todo hecho dice cuántas faltan; sin reflexión no termina', () => {
    const s = nueva();
    s.predecir(g, { texto: 'Se enfermará' }, AHORA);
    expect(() => s.finalizar(g, { reflexion: 'listo', ahora: AHORA, conDocente: false })).toThrow(LecturaIncompletaError);
    try {
      s.finalizar(g, { reflexion: 'listo', ahora: AHORA, conDocente: false });
    } catch (e) {
      expect((e as LecturaIncompletaError).detalle).toEqual({ faltan: 6 });
    }
  });

  it('el resumen cuenta sin ayuda, con pista, con explicación y abiertas', () => {
    const s = nueva();
    s.predecir(g, { texto: 'Se enfermará' }, AHORA);
    responder(s, 'it-antes', { indice: 0 });
    responder(s, 'it-sel', { indice: 0 });
    responder(s, 'it-sel', { indice: 1 });
    // Falla la evidencia hasta agotar sus pistas: recibe la explicación.
    while (!responder(s, 'it-evid', { oraciones: ['o1'] }).resuelta);
    expect(s.resumen(g)).toEqual({ preguntas: 6, sinAyuda: 1, conPista: 1, conExplicacion: 1, abiertas: 1 });
  });

  it('la rúbrica: nivel 1 a 3 y comentario de hasta 300; vacío se guarda como null', () => {
    const base = nueva().propsSnapshot;
    const s = SesionLectura.desdePersistencia({ ...base, estado: 'FINALIZADA', respuestas: [respuesta({ id: 'r-1', contenido: { texto: 'Porque sí', porVoz: false }, estado: 'PENDIENTE_REVISION' })] });
    const valorar = (nivel: number, comentario?: string) => s.valorar({ respuestaId: 'r-1', docenteId: 'd', nivel, comentario, ahora: AHORA });
    for (const nivel of [0, 4, 2.5]) expect(() => valorar(nivel)).toThrow(RespuestaInvalidaError);
    expect(() => valorar(2, 'x'.repeat(MAX_CARACTERES_COMENTARIO + 1))).toThrow('hasta 300 caracteres');
    expect(valorar(1, '   ')).toMatchObject({ estado: 'VALORADA', puntajeItem: 0.33, valoracion: { nivel: 1, comentario: null } });
  });

  it('estaResuelta y palabrasDeRespuesta', () => {
    const cerrada = g.paso('it-sel')!.item;
    const abierta = g.paso('it-esc')!.item;
    expect(estaResuelta(undefined, cerrada)).toBe(false);
    expect(estaResuelta(respuesta({ esCorrecta: false, usos: [{ nivel: 'P1', usadaEn: AHORA }] }), cerrada)).toBe(false);
    expect(estaResuelta(respuesta({ esCorrecta: false, usos: [{ nivel: 'EXPLICACION', usadaEn: AHORA }] }), cerrada)).toBe(true);
    expect(estaResuelta(respuesta({ contenido: {} }), abierta)).toBe(false);
    expect(estaResuelta(respuesta({ contenido: { texto: 'Hola', porVoz: true } }), abierta)).toBe(true);
    expect(palabrasDeRespuesta(respuesta({ contenido: { texto: 'Killa cuidó a su llama', porVoz: false } }))).toBe(5);
    expect(palabrasDeRespuesta(respuesta({ contenido: { indice: 1 } }))).toBeNull();
  });

  it('predecir dos veces o en una sesión terminada no se puede', () => {
    const s = nueva();
    s.predecir(g, { texto: 'Algo' }, AHORA);
    expect(() => s.predecir(g, { texto: 'Otra' }, AHORA)).toThrow(TransicionSesionError);
  });
});
