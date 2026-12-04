import { beforeEach, describe, expect, it, vi } from 'vitest';

import { Conversacion } from '../../../../src/modules/asistente/domain/entities/conversacion';
import { NoEncontradoError, ProhibidoError } from '../../../../src/modules/shared-kernel/public-api';
import { crearEntornoAsistente, EntornoAsistente, preguntaEnCurso } from '../dobles';

/**
 * Nivel 1 — conversar.use-case.ts (RF-072 a RF-074): el estado del asistente en la lectura y cada mensaje del niño. El
 * motor recibe solo lo que está en pantalla, hay una sola conversación por sesión y, si otro mensaje se adelanta, se
 * reintenta con la conversación al día.
 */
const NINO = 'nino-1';
const SESION = 'sesion-1';

describe('[Asistente][Core][Fast] ConversarUseCase: estado y mensajes del niño (RF-072 a RF-074)', () => {
  let e: EntornoAsistente;
  const activar = () => e.activaciones.filas.set(NINO, { activo: true, cambiadoPor: 'familia', rol: 'FAMILIAR', cambiadoEn: e.reloj.ahora() });

  beforeEach(() => {
    e = crearEntornoAsistente();
    e.preguntas.poner(NINO, preguntaEnCurso());
  });

  it('antes de conversar: dice si está disponible y que quedan 10', async () => {
    expect(await e.conversar.estado(NINO, SESION)).toEqual({ disponible: false, intercambios: 0, restantes: 10, turnos: [] });
    activar();
    expect((await e.conversar.estado(NINO, SESION)).disponible).toBe(true);
  });

  it('la sesión de otro niño (o una que no existe) responde 404', async () => {
    activar();
    await expect(e.conversar.estado('otro-nino', SESION)).rejects.toBeInstanceOf(NoEncontradoError);
    await expect(e.conversar.conversar(NINO, 'no-existe', { atajo: 'PALABRA' })).rejects.toBeInstanceOf(NoEncontradoError);
  });

  it('sin mensaje ni atajo pide escribir algo, antes de buscar la sesión', async () => {
    const preguntaDe = vi.spyOn(e.preguntas, 'preguntaDe');
    await expect(e.conversar.conversar(NINO, SESION, { mensaje: '   ' })).rejects.toThrow('Escribe tu pregunta o elige una ayuda');
    await expect(e.conversar.conversar(NINO, SESION, {})).rejects.toThrow('Escribe tu pregunta o elige una ayuda');
    expect(preguntaDe).not.toHaveBeenCalled();
  });

  it('sin activar responde prohibido y no crea la conversación', async () => {
    await expect(e.conversar.conversar(NINO, SESION, { atajo: 'PALABRA' })).rejects.toBeInstanceOf(ProhibidoError);
    expect(e.conversaciones.filas.size).toBe(0);
    expect(e.motor.entradas).toHaveLength(0);
  });

  it('el motor recibe solo lo que está en pantalla: nunca las claves ni el texto de la lectura', async () => {
    activar();
    await e.conversar.conversar(NINO, SESION, { atajo: 'DONDE_BUSCO' });
    const contexto = e.motor.entradas[0]?.contexto;
    expect(Object.keys(contexto ?? {})).toEqual(['titulo', 'rangoEdad', 'fase', 'pregunta']);
    expect(contexto).toEqual({ titulo: 'Killa y la llama', rangoEdad: 'R2', fase: 'LECTURA', pregunta: preguntaEnCurso().pregunta });
    expect(e.conversaciones.filas.get(SESION)?.turnos[0]).toMatchObject({ emisor: 'ESTUDIANTE', texto: '¿Dónde busco?', filtrado: false });
  });

  it('sin pregunta en pantalla, acompaña según la fase de la lectura', async () => {
    activar();
    e.preguntas.poner(NINO, preguntaEnCurso({ fase: 'PREDICCION', pregunta: null }));
    const r = await e.conversar.conversar(NINO, SESION, { mensaje: '¿qué pasará?' });
    expect(r.texto).toMatch(/^Antes de leer, imagina: con el título «Killa y la llama»/);
  });

  it('si otro pedido creó la conversación primero, usa esa (una por sesión)', async () => {
    activar();
    const crear = e.conversaciones.crear.bind(e.conversaciones);
    vi.spyOn(e.conversaciones, 'crear').mockImplementationOnce(async (c) => {
      await crear(Conversacion.iniciar({ id: 'la-otra', estudianteId: NINO, sesionLecturaId: SESION, ahora: e.reloj.ahora() }));
      return crear(c);
    });
    expect((await e.conversar.conversar(NINO, SESION, { atajo: 'PALABRA' })).restantes).toBe(9);
    expect(e.conversaciones.filas.get(SESION)).toMatchObject({ id: 'la-otra', intercambios: 1 });
  });

  it('si otro mensaje se guardó antes, reintenta con la conversación al día', async () => {
    activar();
    await e.conversar.conversar(NINO, SESION, { atajo: 'PALABRA' });
    const registrar = e.conversaciones.registrarIntercambio.bind(e.conversaciones);
    vi.spyOn(e.conversaciones, 'registrarIntercambio').mockImplementationOnce(async (c, previos, turnos) => {
      const otra = (await e.conversaciones.deSesion(SESION)) as Conversacion;
      const suyos = otra.registrar({ texto: 'el otro mensaje', filtrado: false }, { texto: 'otra guía', filtrado: false }, e.reloj.ahora());
      await registrar(otra, 1, suyos);
      return registrar(c, previos, turnos);
    });
    const r = await e.conversar.conversar(NINO, SESION, { mensaje: '¿y ahora qué hago?' });
    expect(r.restantes).toBe(7);
    expect(e.motor.entradas.at(-1)).toMatchObject({ intercambio: 3, historial: { length: 4 } });
    expect(e.conversaciones.textos(SESION)).toHaveLength(6);
    expect(e.conversaciones.textos(SESION)[2]).toBe('el otro mensaje');
  });
});
