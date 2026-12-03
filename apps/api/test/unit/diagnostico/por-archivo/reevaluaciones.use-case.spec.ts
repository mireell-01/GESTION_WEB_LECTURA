import { describe, expect, it } from 'vitest';

import { EVENTOS_DIAGNOSTICO } from '../../../../src/modules/diagnostico/domain/events/eventos-diagnostico';
import { ErrorDeNegocio, NoEncontradoError } from '../../../../src/modules/shared-kernel/public-api';
import { crearEntornoDiagnostico } from '../dobles';

/**
 * Nivel 1 — reevaluaciones.use-case.ts (RF-037, RN-17): el docente reevalúa a su aula con ítems equivalentes y ve
 * cuánto cambió cada niño en cada habilidad.
 */
const DOCENTE = 'docente-1';
const AULA = 'aula-1';

function preparar() {
  const e = crearEntornoDiagnostico();
  for (const [id, alias] of [['n-beto', 'Beto'], ['n-angel', 'Ángel'], ['n-carla', 'Carla']] as const) e.identidad.agregar(id, alias, 'R1');
  e.aulas.aulas.set(AULA, { id: AULA, nombre: '2.° A', activa: true, docenteId: DOCENTE, estudiantes: ['n-beto', 'n-angel', 'n-carla'] });
  /** El niño responde todo el reto que tiene pendiente; acierta las primeras `correctas`. */
  const completar = async (nino: string, correctas = 10) => {
    const { id } = await e.reto.comenzar(nino);
    for (let i = 0; ; i++) {
      const item = await e.reto.siguiente(nino, id!);
      if (!item) break;
      await e.reto.responder(nino, id!, item.itemId, i < correctas ? 1 : 0);
    }
    return e.reto.finalizar(nino, id!);
  };
  return { e, completar };
}

describe('[Diagnostico][Core][Fast] Reevaluación del aula (RF-037)', () => {
  it('solo el docente de esa aula; un aula archivada ya no recibe reevaluaciones', async () => {
    const { e } = preparar();
    await expect(e.reevaluaciones.asignar({ docenteId: 'otro', aulaId: AULA })).rejects.toBeInstanceOf(NoEncontradoError);
    await expect(e.reevaluaciones.resumen('otro', AULA)).rejects.toBeInstanceOf(NoEncontradoError);
    e.aulas.aulas.get(AULA)!.activa = false;
    await expect(e.reevaluaciones.asignar({ docenteId: DOCENTE, aulaId: AULA })).rejects.toMatchObject({ tipo: 'CONFLICTO', message: 'El aula está archivada: ya no se pueden asignar reevaluaciones' });
  });

  it('elegidos que no son del aula, o ninguno: aviso de validación', async () => {
    const { e } = preparar();
    for (const estudianteIds of [['ajeno'], ['n-beto', 'ajeno']]) {
      await expect(e.reevaluaciones.asignar({ docenteId: DOCENTE, aulaId: AULA, estudianteIds })).rejects.toBeInstanceOf(ErrorDeNegocio);
    }
    e.aulas.aulas.get(AULA)!.estudiantes = [];
    await expect(e.reevaluaciones.asignar({ docenteId: DOCENTE, aulaId: AULA })).rejects.toThrow('Elige estudiantes matriculados en esta aula');
  });

  it('un niño repetido en la lista recibe una sola; sin asignados no se anuncia nada', async () => {
    const { e, completar } = preparar();
    expect(await e.reevaluaciones.asignar({ docenteId: DOCENTE, aulaId: AULA, estudianteIds: ['n-beto'] })).toEqual({
      asignados: 0, omitidos: [{ estudianteId: 'n-beto', alias: 'Beto', motivo: 'Aún no termina su reto inicial' }],
    });
    expect(e.bus.nombres()).not.toContain(EVENTOS_DIAGNOSTICO.REEVALUACION_ASIGNADA);
    await completar('n-beto');
    expect(await e.reevaluaciones.asignar({ docenteId: DOCENTE, aulaId: AULA, estudianteIds: ['n-beto', 'n-beto'] })).toEqual({ asignados: 1, omitidos: [] });
    expect(e.bus.publicados.at(-1)).toMatchObject({ nombreEvento: EVENTOS_DIAGNOSTICO.REEVALUACION_ASIGNADA, agregadoId: AULA, datos: { actorId: DOCENTE, aulaId: AULA, cantidad: 1 } });
  });

  it('cada nueva reevaluación sigue la secuencia y alterna la forma', async () => {
    const { e, completar } = preparar();
    await completar('n-beto');
    await e.reevaluaciones.asignar({ docenteId: DOCENTE, aulaId: AULA, estudianteIds: ['n-beto'] });
    await completar('n-beto');
    await e.reevaluaciones.asignar({ docenteId: DOCENTE, aulaId: AULA, estudianteIds: ['n-beto'] });
    const reev = (await e.repo.deEstudiantes(['n-beto'])).filter((d) => d.tipo === 'REEVALUACION').sort((a, b) => a.secuencia - b.secuencia);
    expect(reev.map((d) => [d.secuencia, d.forma, d.snapshot.asignadoPor])).toEqual([[1, 'B', DOCENTE], [2, 'A', DOCENTE]]);
  });

  it('el resumen: por alias, sin empezar, en curso y cuánto cambió (solo con la reevaluación terminada)', async () => {
    const { e, completar } = preparar();
    await completar('n-beto', 5);
    await completar('n-carla', 10);
    await e.reevaluaciones.asignar({ docenteId: DOCENTE, aulaId: AULA });
    await completar('n-beto', 10);
    const resumen = await e.reevaluaciones.resumen(DOCENTE, AULA);
    expect(resumen.map((r) => r.alias)).toEqual(['Ángel', 'Beto', 'Carla']);
    const [angel, beto, carla] = resumen;
    expect(angel).toMatchObject({ inicial: { estado: 'SIN_EMPEZAR', valores: null }, reevaluacion: null, cambios: null });
    expect(beto?.reevaluacion).toMatchObject({ secuencia: 1, estado: 'FINALIZADO', respondidos: 10, total: 10 });
    // Inicial: 1 de 2 bien en cada habilidad (45); reevaluación: todas bien (95).
    expect(beto?.inicial.valores).toEqual({ LIT: 45, INF: 45, VOC: 45, CRI: 45, ARG: 45 });
    expect(beto?.cambios).toEqual({ LIT: 50, INF: 50, VOC: 50, CRI: 50, ARG: 50 });
    expect(carla?.reevaluacion).toMatchObject({ estado: 'NO_INICIADO', respondidos: 0, valores: null });
    expect(carla?.cambios).toBeNull();
  });
});
