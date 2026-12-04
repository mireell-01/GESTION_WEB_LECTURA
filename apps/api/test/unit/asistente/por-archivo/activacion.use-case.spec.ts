import { beforeEach, describe, expect, it, vi } from 'vitest';

import { NoEncontradoError } from '../../../../src/modules/shared-kernel/public-api';
import { crearEntornoAsistente, EntornoAsistente } from '../dobles';

/**
 * Nivel 1 — activacion.use-case.ts (RF-072, RN-17): el asistente se activa por estudiante. Decide la familia que creó
 * el perfil o la docente de su aula; gana el último cambio y queda quién lo hizo. Para cualquier otro, 404.
 */
describe('[Asistente][Core][Fast] ActivacionUseCase: familia y docente (RF-072, RN-17)', () => {
  let e: EntornoAsistente;

  beforeEach(() => {
    e = crearEntornoAsistente();
    e.acceso.responsables.add('familia-1:nino-1');
    e.acceso.aulas.set('aula-1', { docenteId: 'docente-1', estudianteIds: ['nino-1', 'nino-2', 'nino-3'] });
    e.identidad.perfilesPorId.set('nino-1', { alias: 'Beto', avatar: 'llama' });
    e.identidad.perfilesPorId.set('nino-2', { alias: 'Ángel', avatar: 'cóndor' });
    e.identidad.perfilesPorId.set('nino-3', { alias: 'Ñusta', avatar: 'vicuña' });
  });

  it('la familia ve el estado (desactivado si nadie lo cambió) y lo cambia con su rol y la hora', async () => {
    expect(await e.activacion.deFamilia('familia-1', 'nino-1')).toEqual({ estudianteId: 'nino-1', activo: false });
    expect(await e.activacion.cambiarFamilia('familia-1', 'nino-1', true)).toEqual({ estudianteId: 'nino-1', activo: true });
    expect(e.activaciones.filas.get('nino-1')).toEqual({ activo: true, cambiadoPor: 'familia-1', rol: 'FAMILIAR', cambiadoEn: e.reloj.ahora() });
  });

  it('otra familia no lo ve ni lo cambia', async () => {
    await expect(e.activacion.deFamilia('familia-2', 'nino-1')).rejects.toBeInstanceOf(NoEncontradoError);
    await expect(e.activacion.cambiarFamilia('familia-2', 'nino-1', true)).rejects.toBeInstanceOf(NoEncontradoError);
    expect(e.activaciones.filas.size).toBe(0);
  });

  it('la docente ve su aula ordenada por nombre en español, desactivados por defecto', async () => {
    e.activaciones.filas.set('nino-3', { activo: true, cambiadoPor: 'familia-3', rol: 'FAMILIAR', cambiadoEn: e.reloj.ahora() });
    expect(await e.activacion.deAula('docente-1', 'aula-1')).toEqual({
      aulaId: 'aula-1',
      estudiantes: [
        { estudianteId: 'nino-2', alias: 'Ángel', avatar: 'cóndor', activo: false },
        { estudianteId: 'nino-1', alias: 'Beto', avatar: 'llama', activo: false },
        { estudianteId: 'nino-3', alias: 'Ñusta', avatar: 'vicuña', activo: true },
      ],
    });
  });

  it('sin indicar estudiantes cambia toda el aula; con lista, solo a esos (gana el último cambio)', async () => {
    e.reloj.avanzarMin(5);
    await e.activacion.cambiarAula('docente-1', 'aula-1', undefined, true);
    expect([...e.activaciones.filas].map(([id, f]) => [id, f.activo, f.rol, f.cambiadoPor])).toEqual([
      ['nino-1', true, 'DOCENTE', 'docente-1'],
      ['nino-2', true, 'DOCENTE', 'docente-1'],
      ['nino-3', true, 'DOCENTE', 'docente-1'],
    ]);
    const aula = await e.activacion.cambiarAula('docente-1', 'aula-1', ['nino-2'], false);
    expect(aula.estudiantes.map((x) => [x.alias, x.activo])).toEqual([
      ['Ángel', false],
      ['Beto', true],
      ['Ñusta', true],
    ]);
  });

  it('una lista vacía no guarda nada', async () => {
    const guardar = vi.spyOn(e.activaciones, 'guardar');
    expect((await e.activacion.cambiarAula('docente-1', 'aula-1', [], true)).estudiantes).toHaveLength(3);
    expect(guardar).not.toHaveBeenCalled();
  });

  it('RN-17: otra docente, otra aula o un estudiante ajeno en la lista responden 404 sin guardar', async () => {
    await expect(e.activacion.deAula('docente-2', 'aula-1')).rejects.toBeInstanceOf(NoEncontradoError);
    await expect(e.activacion.cambiarAula('docente-1', 'aula-9', undefined, true)).rejects.toBeInstanceOf(NoEncontradoError);
    await expect(e.activacion.cambiarAula('docente-1', 'aula-1', ['nino-1', 'nino-ajeno'], true)).rejects.toBeInstanceOf(NoEncontradoError);
    expect(e.activaciones.filas.size).toBe(0);
  });
});
