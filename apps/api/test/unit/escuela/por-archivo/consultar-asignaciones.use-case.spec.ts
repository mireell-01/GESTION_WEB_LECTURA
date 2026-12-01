import { describe, expect, it } from 'vitest';

import {
  CatalogoDelAulaUseCase,
  ListarAsignacionesUseCase,
  MisionesDelDocenteUseCase,
} from '../../../../src/modules/escuela/application/use-cases/consultar-asignaciones.use-case';
import { Asignacion } from '../../../../src/modules/escuela/domain/entities/asignacion';
import { FechaLima } from '../../../../src/modules/escuela/domain/value-objects/fecha-lima';
import { NoEncontradoError } from '../../../../src/modules/shared-kernel/public-api';
import { aulaDe, crearEntornoEscuela, EntornoEscuela, estudianteEn } from '../dobles';

/**
 * Nivel 1 — consultar-asignaciones.use-case.ts (RF-017, RF-018): lo que la docente asignó, ordenado por estado y fecha,
 * y las misiones vigentes que ve cada niño. Hoy es jueves 15/10/2026 en Lima.
 */
async function asignar(e: EntornoEscuela, aulaId: string, p: { titulo: string; desde: string; hasta: string; estudianteIds?: string[]; tipo?: 'LECTURA' | 'MISION' }) {
  const a = Asignacion.crear({
    id: e.generarId(), aulaId, docenteId: 'doc', tipo: p.tipo ?? 'MISION', contenidoId: `c-${p.titulo}`, titulo: p.titulo,
    estudianteIds: p.estudianteIds ?? [], desde: FechaLima.de(p.desde), hasta: FechaLima.de(p.hasta), ahora: e.reloj.ahora(),
  });
  await e.asignaciones.guardar(a);
  return a;
}

describe('[Escuela][Core][Fast] ListarAsignaciones: orden por estado y fecha (RF-017)', () => {
  it('primero las activas, luego programadas, vencidas y cerradas; con sus estudiantes en orden alfabético', async () => {
    const e = crearEntornoEscuela();
    const aula = await aulaDe(e, 'doc');
    const zoe = await estudianteEn(e, aula, 'Zoe', 'panda');
    const ana = await estudianteEn(e, aula, 'Ana', 'zorro');
    await asignar(e, aula.id, { titulo: 'Programada', desde: '2026-10-20', hasta: '2026-10-25' });
    await asignar(e, aula.id, { titulo: 'Activa tarde', desde: '2026-10-15', hasta: '2026-10-30' });
    await asignar(e, aula.id, { titulo: 'Activa pronto', desde: '2026-10-15', hasta: '2026-10-16', estudianteIds: [zoe, ana] });
    const cerrada = await asignar(e, aula.id, { titulo: 'Cerrada', desde: '2026-10-15', hasta: '2026-10-20' });
    cerrada.cerrar();
    const vence = await asignar(e, aula.id, { titulo: 'Vence', desde: '2026-10-15', hasta: '2026-10-15' });

    e.reloj.actual = new Date('2026-10-16T12:00:00Z');
    const lista = await new ListarAsignacionesUseCase(e.aulas, e.asignaciones, e.identidad, e.reloj.ahora).ejecutar({ docenteId: 'doc', aulaId: aula.id });
    expect(lista.map((a) => [a.titulo, a.estado])).toEqual([
      ['Activa pronto', 'ACTIVA'],
      ['Activa tarde', 'ACTIVA'],
      ['Programada', 'PROGRAMADA'],
      ['Vence', 'VENCIDA'],
      ['Cerrada', 'CERRADA'],
    ]);
    expect(lista[0]!.estudiantes.map((x) => x.alias)).toEqual(['Ana', 'Zoe']);
    expect(vence.estado).toBe('VENCIDA');
  });

  it('el aula de otra docente no existe para ella', async () => {
    const e = crearEntornoEscuela();
    const aula = await aulaDe(e, 'doc');
    await expect(new ListarAsignacionesUseCase(e.aulas, e.asignaciones, e.identidad, e.reloj.ahora).ejecutar({ docenteId: 'otra', aulaId: aula.id })).rejects.toBeInstanceOf(NoEncontradoError);
  });
});

describe('[Escuela][Core][Fast] MisionesDelDocente: lo que ve el niño (RF-018)', () => {
  it('solo las activas que son para él o para toda el aula, de aulas activas, ordenadas por fecha límite', async () => {
    const e = crearEntornoEscuela();
    const aula = await aulaDe(e, 'doc', { nombre: 'magicos' });
    const mateo = await estudianteEn(e, aula, 'Mateo');
    const otro = await estudianteEn(e, aula, 'Otro', 'zorro');
    await asignar(e, aula.id, { titulo: 'Para todos', desde: '2026-10-15', hasta: '2026-10-22' });
    await asignar(e, aula.id, { titulo: 'Solo Mateo', desde: '2026-10-15', hasta: '2026-10-18', estudianteIds: [mateo] });
    await asignar(e, aula.id, { titulo: 'Solo el otro', desde: '2026-10-15', hasta: '2026-10-18', estudianteIds: [otro] });
    await asignar(e, aula.id, { titulo: 'Aún no empieza', desde: '2026-10-20', hasta: '2026-10-22' });

    const caso = new MisionesDelDocenteUseCase(e.aulas, e.matriculas, e.asignaciones, e.reloj.ahora);
    const misiones = await caso.ejecutar(mateo);
    expect(misiones.map((m) => [m.titulo, m.fechaLimite, m.aula])).toEqual([
      ['Solo Mateo', '2026-10-18', 'magicos'],
      ['Para todos', '2026-10-22', 'magicos'],
    ]);

    aula.archivar(e.reloj.ahora());
    expect(await caso.ejecutar(mateo)).toEqual([]);
  });
});

describe('[Escuela][Menor][Fast] CatalogoDelAula: qué puede asignar la docente', () => {
  it('separa lecturas y misiones', async () => {
    const e = crearEntornoEscuela();
    const aula = await aulaDe(e, 'doc');
    const r = await new CatalogoDelAulaUseCase(e.aulas, e.catalogo).ejecutar({ docenteId: 'doc', aulaId: aula.id });
    expect(r.lecturas.map((l) => l.id)).toEqual(['lectura-1', 'lectura-2']);
    expect(r.misiones.map((m) => m.id)).toEqual(['mision-1']);
    await expect(new CatalogoDelAulaUseCase(e.aulas, e.catalogo).ejecutar({ docenteId: 'otra', aulaId: aula.id })).rejects.toBeInstanceOf(NoEncontradoError);
  });
});
