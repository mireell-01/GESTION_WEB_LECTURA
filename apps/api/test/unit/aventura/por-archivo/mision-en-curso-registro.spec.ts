import { describe, expect, it, vi } from 'vitest';

import type { CasosUsoAventura } from '../../../../src/modules/aventura/application/casos-uso-aventura';
import { Mision } from '../../../../src/modules/aventura/domain/entities/mision';
import { MisionEnCursoRegistro, MundosCompletadosRegistro } from '../../../../src/modules/aventura/infrastructure/mision-en-curso-registro';
import {
  RegistroMisionEnCursoDelegado,
  RegistroMundosCompletadosDelegado,
} from '../../../../src/modules/shared-kernel/infrastructure/registros-integracion';
import type { PrismaService } from '../../../../src/modules/shared-kernel/public-api';
import { crearEntornoAventura } from '../dobles';

/**
 * Nivel 1 — mision-en-curso-registro.ts: Aventura le dice a Progreso cuál es la lectura que sigue en la misión en curso
 * (RN-20) y al Pasaporte qué mundos completó el niño (RF-059).
 */
const NINO = 'nino-1';

function preparar() {
  const e = crearEntornoAventura();
  e.identidad.rangos.set(NINO, 'R2');
  const registro = new RegistroMisionEnCursoDelegado();
  new MisionEnCursoRegistro(e as unknown as CasosUsoAventura, registro).onModuleInit();
  const mision = async (orden: number, lecturaIds: string[], mundoId = 'mundo-1') => {
    const m = Mision.crear({ id: `m-${mundoId}-${orden}`, mundoId, rangoEdad: 'R2', orden, datos: { titulo: `Misión ${orden}`, descripcion: '', lecturaIds } });
    await e.repo.guardarMision(m);
    return m;
  };
  return { e, registro, mision };
}

describe('[Aventura][Core][Fast] La lectura que sigue en la misión en curso (RN-20)', () => {
  it('sin perfil o con el diagnóstico pendiente no hay misión en curso', async () => {
    const { e, registro } = preparar();
    expect(await registro.lecturaSiguiente('sin-perfil')).toBeNull();
    e.diagnostico.resultados.set(NINO, { estado: 'PENDIENTE' });
    expect(await registro.lecturaSiguiente(NINO)).toBeNull();
  });

  it('salta las misiones completadas y prefiere la lectura que dejó a medias', async () => {
    const { e, registro, mision } = preparar();
    const [leida, pendiente, aMedias] = [e.fichas.publicar('Leída'), e.fichas.publicar('Pendiente'), e.fichas.publicar('A medias')];
    const hecha = await mision(1, [e.fichas.publicar('Ya hecha')]);
    const actual = await mision(2, [leida, pendiente, aMedias]);
    await e.repo.guardarEstadoMision(NINO, hecha.id, 'COMPLETADA', e.reloj.ahora());
    e.avance.marcar(NINO, leida, 'FINALIZADA');
    e.avance.marcar(NINO, aMedias, 'EN_CURSO');
    expect(await registro.lecturaSiguiente(NINO)).toEqual({ misionId: actual.id, mision: 'Misión 2', lecturaId: aMedias, enCurso: true });
    e.avance.marcar(NINO, aMedias, 'FINALIZADA');
    expect(await registro.lecturaSiguiente(NINO)).toEqual({ misionId: actual.id, mision: 'Misión 2', lecturaId: pendiente, enCurso: false });
  });

  it('si todo lo del mundo actual está leído, no hay sugerencia (no se mira otro mundo)', async () => {
    const { e, registro, mision } = preparar();
    const lectura = e.fichas.publicar('Única');
    await mision(1, [lectura]);
    await mision(1, [e.fichas.publicar('De otro mundo')], 'mundo-2');
    e.avance.marcar(NINO, lectura, 'FINALIZADA');
    expect(await registro.lecturaSiguiente(NINO)).toBeNull();
  });
});

describe('[Aventura][Core][Fast] Los mundos completados, para el Pasaporte (RF-059)', () => {
  it('pide solo los completados de ese niño, por número, y los entrega con su fecha', async () => {
    const completadoEn = new Date('2026-11-20T15:00:00Z');
    const prisma = { progresoMundo: { findMany: vi.fn(async () => [{ mundo: { numero: 1, nombre: 'Bosque' }, completadoEn }]) } };
    const registro = new RegistroMundosCompletadosDelegado();
    new MundosCompletadosRegistro(prisma as unknown as PrismaService, registro).onModuleInit();
    expect(await registro.completadosDe(NINO)).toEqual([{ numero: 1, nombre: 'Bosque', completadoEn }]);
    expect(prisma.progresoMundo.findMany).toHaveBeenCalledWith({
      where: { estudianteId: NINO, estado: 'COMPLETADO' },
      include: { mundo: { select: { numero: true, nombre: true } } },
      orderBy: { mundo: { numero: 'asc' } },
    });
  });
});
