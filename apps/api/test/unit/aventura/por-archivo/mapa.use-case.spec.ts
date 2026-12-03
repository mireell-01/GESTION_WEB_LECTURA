import { describe, expect, it } from 'vitest';

import { DiagnosticoPendienteError, MundoBloqueadoError } from '../../../../src/modules/aventura/domain/errors/errores-aventura';
import { Mision } from '../../../../src/modules/aventura/domain/entities/mision';
import { NoEncontradoError } from '../../../../src/modules/shared-kernel/public-api';
import { crearEntornoAventura } from '../dobles';

/** Nivel 1 — mapa.use-case.ts (RF-030 a RF-032): el mapa del niño y las misiones de un mundo abierto. */
const NINO = 'nino-1';

function preparar() {
  const e = crearEntornoAventura();
  e.identidad.rangos.set(NINO, 'R2');
  const mision = async (mundoId: string, orden: number, lecturaIds: string[], rangoEdad: 'R2' | 'R3' = 'R2') => {
    const m = Mision.crear({ id: `m-${mundoId}-${rangoEdad}-${orden}`, mundoId, rangoEdad, orden, datos: { titulo: `Misión ${orden}`, descripcion: '', lecturaIds } });
    await e.repo.guardarMision(m);
    return m;
  };
  return { e, mision };
}

describe('[Aventura][Core][Fast] Mapa de aventuras (RF-030, RF-031)', () => {
  it('un niño sin perfil activo no tiene mapa ni misiones', async () => {
    const { e } = preparar();
    await expect(e.mapa.mapa('otro')).rejects.toBeInstanceOf(NoEncontradoError);
    await expect(e.mapa.misiones('otro', 'mundo-1')).rejects.toBeInstanceOf(NoEncontradoError);
  });

  it('con el diagnóstico pendiente: todo bloqueado, sin mundo actual, pero se ve cuántas misiones tiene cada mundo', async () => {
    const { e, mision } = preparar();
    e.diagnostico.resultados.set(NINO, { estado: 'PENDIENTE' });
    await mision('mundo-1', 1, [e.fichas.publicar('A')]);
    const mapa = await e.mapa.mapa(NINO);
    expect(mapa).toMatchObject({ diagnosticoPendiente: true, mundoActual: null });
    expect(mapa.mundos.every((m) => m.estado === 'BLOQUEADO' && !m.celebrar)).toBe(true);
    expect(mapa.mundos[0]?.misiones).toEqual({ completadas: 0, total: 1, necesarias: 3 });
  });

  it('las habilidades foco con su nombre y la maestría si se conoce (si no, null)', async () => {
    const { e } = preparar();
    expect((await e.mapa.mapa(NINO)).mundos[0]?.habilidadesFoco).toEqual([
      { codigo: 'LIT', nombre: 'Comprensión literal', maestria: null },
      { codigo: 'VOC', nombre: expect.any(String), maestria: null },
    ]);
    e.maestria.valores.set(NINO, { LIT: 70, INF: 0, VOC: 40, CRI: 0, ARG: 0 });
    expect((await e.mapa.mapa(NINO)).mundos[0]?.habilidadesFoco.map((h) => h.maestria)).toEqual([70, 40]);
  });

  it('las misiones de un mundo abierto: solo de su edad, con lecturas aún publicadas y su avance', async () => {
    const { e, mision } = preparar();
    const [a, b] = [e.fichas.publicar('El zorro'), e.fichas.publicar('La llama')];
    await mision('mundo-1', 2, [b]);
    await mision('mundo-1', 1, [a, b]);
    await mision('mundo-1', 1, [e.fichas.publicar('Otra', 'R3')], 'R3');
    e.fichas.archivar(b);
    e.avance.marcar(NINO, a, 'EN_CURSO');
    const vista = await e.mapa.misiones(NINO, 'mundo-1');
    expect(vista.mundo).toMatchObject({ numero: 1, estado: 'DISPONIBLE' });
    expect(vista.misiones.map((m) => [m.orden, m.estado, m.lecturas.map((l) => [l.titulo, l.avance])])).toEqual([
      [1, 'PENDIENTE', [['El zorro', 'EN_CURSO']]],
      [2, 'PENDIENTE', []],
    ]);
  });

  it('un mundo que no existe da 404; uno bloqueado no se abre; sin diagnóstico, tampoco', async () => {
    const { e } = preparar();
    await expect(e.mapa.misiones(NINO, 'mundo-9')).rejects.toBeInstanceOf(NoEncontradoError);
    await expect(e.mapa.misiones(NINO, 'mundo-2')).rejects.toBeInstanceOf(MundoBloqueadoError);
    e.identidad.rangos.set('nuevo', 'R2');
    e.diagnostico.resultados.set('nuevo', { estado: 'PENDIENTE' });
    await expect(e.mapa.misiones('nuevo', 'mundo-1')).rejects.toBeInstanceOf(DiagnosticoPendienteError);
  });

  it('cerrar la celebración la marca con la hora del reloj', async () => {
    const { e } = preparar();
    await e.mapa.mapa(NINO);
    const filas = e.repo.progresos.get(NINO)!;
    filas[1] = { ...filas[1]!, estado: 'DISPONIBLE', desbloqueadoEn: e.reloj.ahora(), celebradoEn: null };
    filas[0] = { ...filas[0]!, estado: 'COMPLETADO', completadoEn: e.reloj.ahora() };
    expect((await e.mapa.mapa(NINO)).mundos.map((m) => m.celebrar)).toEqual([false, true, false, false, false]);
    e.reloj.avanzarMin(5);
    await e.mapa.marcarCelebrado(NINO, 'mundo-2');
    expect(e.repo.progresos.get(NINO)?.[1]?.celebradoEn).toEqual(e.reloj.ahora());
  });
});
