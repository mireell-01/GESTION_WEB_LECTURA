import { describe, expect, it } from 'vitest';

import { ListarPerfilesUseCase } from '../../../../src/modules/iam/application/use-cases/listar-perfiles.use-case';
import { crearEntorno, cuentaActiva, perfilEstudiante } from '../dobles';

/**
 * Nivel 1 — listar-perfiles.use-case.ts (RF-068, RF-071, RN-17): primero los hijos propios y luego los que la cuenta
 * acompaña por un vínculo (RF-019), en orden alfabético; nunca perfiles eliminados ni de otras familias.
 */
describe('[IAM][Core][Fast] ListarPerfiles (RN-17)', () => {
  it('muestra propios y vinculados, cada uno con su relación', async () => {
    const e = crearEntorno();
    const yo = await cuentaActiva(e);
    const otra = await cuentaActiva(e);
    await perfilEstudiante(e, yo.id, { alias: 'Diego' });
    const zoe = await perfilEstudiante(e, otra.id, { alias: 'Zoe' });
    const ana = await perfilEstudiante(e, otra.id, { alias: 'Ana' });
    await perfilEstudiante(e, otra.id, { alias: 'Ajeno' });
    await e.vinculos.agregar({ id: 'v1', perfilId: zoe.id, cuentaId: yo.id, origen: 'INVITACION_DOCENTE', vinculadoEn: e.reloj.ahora() });
    await e.vinculos.agregar({ id: 'v2', perfilId: ana.id, cuentaId: yo.id, origen: 'INVITACION_FAMILIAR', vinculadoEn: e.reloj.ahora() });

    const lista = await new ListarPerfilesUseCase(e.perfiles, e.vinculos, e.reloj.ahora).ejecutar(yo.id);
    expect(lista.map((p) => [p.alias, p.relacion])).toEqual([
      ['Diego', 'RESPONSABLE'],
      ['Ana', 'VINCULADO'],
      ['Zoe', 'VINCULADO'],
    ]);
  });

  it('no muestra un perfil vinculado que fue eliminado', async () => {
    const e = crearEntorno();
    const yo = await cuentaActiva(e);
    const otra = await cuentaActiva(e);
    const borrado = await perfilEstudiante(e, otra.id, { alias: 'Pedro' });
    borrado.anonimizar(e.reloj.ahora());
    await e.vinculos.agregar({ id: 'v1', perfilId: borrado.id, cuentaId: yo.id, origen: 'INVITACION_DOCENTE', vinculadoEn: e.reloj.ahora() });
    expect(await new ListarPerfilesUseCase(e.perfiles, e.vinculos, e.reloj.ahora).ejecutar(yo.id)).toEqual([]);
  });

  it('una cuenta sin hijos recibe una lista vacía', async () => {
    const e = crearEntorno();
    expect(await new ListarPerfilesUseCase(e.perfiles, e.vinculos, e.reloj.ahora).ejecutar('sin-hijos')).toEqual([]);
  });
});
