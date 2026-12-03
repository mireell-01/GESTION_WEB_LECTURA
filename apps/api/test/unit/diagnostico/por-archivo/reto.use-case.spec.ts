import { describe, expect, it } from 'vitest';

import { TransicionDiagnosticoError } from '../../../../src/modules/diagnostico/domain/errors/errores-diagnostico';
import { EVENTOS_DIAGNOSTICO } from '../../../../src/modules/diagnostico/domain/events/eventos-diagnostico';
import { Diagnostico } from '../../../../src/modules/diagnostico/domain/entities/diagnostico';
import { NoEncontradoError } from '../../../../src/modules/shared-kernel/public-api';
import { crearEntornoDiagnostico } from '../dobles';

/**
 * Nivel 1 — reto.use-case.ts (RF-034 a RF-036, RN-05): el reto del niño de principio a fin, lo que anuncia en cada paso
 * y que el reto de otro niño responde como si no existiera.
 */
const NINO = 'nino-1';

function preparar(rango: 'R1' | 'R2' = 'R2') {
  const e = crearEntornoDiagnostico();
  e.identidad.agregar(NINO, 'Mateo', rango);
  /** Responde n preguntas (todas bien si acierta). */
  const responder = async (id: string, n: number, acierta = true) => {
    let ultima;
    for (let i = 0; i < n; i++) {
      const item = await e.reto.siguiente(NINO, id);
      ultima = await e.reto.responder(NINO, id, item!.itemId, acierta ? 1 : 0);
    }
    return ultima;
  };
  return { e, responder };
}

describe('[Diagnostico][Core][Fast] Reto del estudiante (RF-034 a RF-036)', () => {
  it('actual: sin nada empezado, el inicial por empezar con las preguntas de su edad', async () => {
    const { e } = preparar('R1');
    expect(await e.reto.actual(NINO)).toEqual({ inicialFinalizado: false, pendiente: { id: null, tipo: 'INICIAL', estado: 'NO_INICIADO', respondidos: 0, total: 10 } });
    await expect(e.reto.actual('nadie')).rejects.toBeInstanceOf(NoEncontradoError);
  });

  it('comenzar anuncia el inicio una sola vez; reanudar tras pausar no lo repite', async () => {
    const { e, responder } = preparar();
    const { id } = await e.reto.comenzar(NINO);
    await responder(id!, 2);
    expect(await e.reto.pausar(NINO, id!)).toMatchObject({ estado: 'PAUSADO', respondidos: 2 });
    expect(await e.reto.comenzar(NINO)).toMatchObject({ id, estado: 'EN_CURSO', respondidos: 2 });
    expect(e.bus.nombres()).toEqual([EVENTOS_DIAGNOSTICO.INICIADO, EVENTOS_DIAGNOSTICO.PAUSADO]);
    expect(e.bus.publicados[0]?.datos).toEqual({ estudianteId: NINO, diagnosticoId: id, tipo: 'INICIAL', secuencia: 1 });
    expect(e.bus.publicados[1]?.datos).toMatchObject({ respondidos: 2 });
  });

  it('responder dice cuántas van y si ya terminó; respondidas todas, no hay pregunta siguiente', async () => {
    const { e, responder } = preparar('R1');
    const { id } = await e.reto.comenzar(NINO);
    expect(await responder(id!, 1)).toEqual({ respondidos: 1, total: 10, terminado: false });
    expect(await responder(id!, 9)).toEqual({ respondidos: 10, total: 10, terminado: true });
    expect(await e.reto.siguiente(NINO, id!)).toBeNull();
  });

  it('finalizar anuncia maestrías, preguntas por habilidad y aciertos; el resultado se puede volver a ver', async () => {
    const { e, responder } = preparar('R1');
    const { id } = await e.reto.comenzar(NINO);
    await expect(e.reto.resultado(NINO, id!)).rejects.toBeInstanceOf(TransicionDiagnosticoError);
    await responder(id!, 10);
    const resultado = await e.reto.finalizar(NINO, id!);
    expect(resultado).toMatchObject({ diagnosticoId: id, tipo: 'INICIAL', aciertos: 10, total: 10 });
    expect(e.bus.publicados.at(-1)).toMatchObject({
      nombreEvento: EVENTOS_DIAGNOSTICO.FINALIZADO,
      agregadoId: id,
      datos: { estudianteId: NINO, diagnosticoId: id, tipo: 'INICIAL', secuencia: 1, items: { LIT: 2, INF: 2, VOC: 2, CRI: 2, ARG: 2 }, aciertos: 10, total: 10 },
    });
    expect(await e.reto.resultado(NINO, id!)).toEqual(resultado);
    await expect(e.reto.siguiente(NINO, id!)).rejects.toBeInstanceOf(TransicionDiagnosticoError);
  });

  it('terminado el inicial, actual lo dice; una reevaluación asignada se empieza con su tipo y secuencia', async () => {
    const { e, responder } = preparar('R1');
    const { id } = await e.reto.comenzar(NINO);
    await responder(id!, 10);
    await e.reto.finalizar(NINO, id!);
    expect(await e.reto.actual(NINO)).toEqual({ inicialFinalizado: true, pendiente: null });
    await e.repo.crear(Diagnostico.crearReevaluacion({ id: 'reev-1', estudianteId: NINO, rangoEdad: 'R1', secuencia: 1, asignadoPor: 'docente' }));
    expect((await e.reto.actual(NINO)).pendiente).toMatchObject({ id: 'reev-1', tipo: 'REEVALUACION', estado: 'NO_INICIADO' });
    await e.reto.comenzar(NINO);
    expect(e.bus.publicados.at(-1)).toMatchObject({ nombreEvento: EVENTOS_DIAGNOSTICO.INICIADO, datos: { tipo: 'REEVALUACION', secuencia: 1 } });
  });

  it('el reto de otro niño no se ve ni se toca', async () => {
    const { e } = preparar();
    const { id } = await e.reto.comenzar(NINO);
    e.identidad.agregar('otro', 'Luz');
    for (const intento of [
      e.reto.siguiente('otro', id!),
      e.reto.responder('otro', id!, 'x', 0),
      e.reto.pausar('otro', id!),
      e.reto.finalizar('otro', id!),
      e.reto.resultado('otro', id!),
    ]) {
      await expect(intento).rejects.toBeInstanceOf(NoEncontradoError);
    }
  });
});
