import { describe, expect, it } from 'vitest';

import { DetalleAulaUseCase, ListarAulasUseCase } from '../../../../src/modules/escuela/application/use-cases/consultar-aulas.use-case';
import { NoEncontradoError } from '../../../../src/modules/shared-kernel/public-api';
import { aulaDe, crearEntornoEscuela, estudianteEn } from '../dobles';

/** Nivel 1 — consultar-aulas.use-case.ts (RF-014, RF-016): las aulas de la docente y el detalle de una. */
describe('[Escuela][Core][Fast] Consultar aulas de la docente', () => {
  it('lista solo sus aulas, primero las activas, con cuántos estudiantes tiene cada una', async () => {
    const e = crearEntornoEscuela();
    const vieja = await aulaDe(e, 'doc', { nombre: 'Archivada' });
    vieja.archivar(e.reloj.ahora());
    const activa = await aulaDe(e, 'doc', { nombre: 'magicos' });
    await aulaDe(e, 'otra', { nombre: 'Ajena' });
    await estudianteEn(e, activa, 'Ana');
    await estudianteEn(e, activa, 'Beto', 'zorro');

    const lista = await new ListarAulasUseCase(e.aulas, e.matriculas).ejecutar('doc');
    expect(lista.map((a) => [a.nombre, a.estado, a.totalEstudiantes])).toEqual([
      ['magicos', 'ACTIVA', 2],
      ['Archivada', 'ARCHIVADA', 0],
    ]);
  });

  it('el detalle muestra a los estudiantes matriculados en orden alfabético con sus datos', async () => {
    const e = crearEntornoEscuela();
    const aula = await aulaDe(e, 'doc');
    await estudianteEn(e, aula, 'Zoe', 'panda');
    const ana = await estudianteEn(e, aula, 'Ana', 'zorro');
    e.identidad.vinculos.push({ perfilId: ana, cuentaFamiliarId: 'fam' });

    const r = await new DetalleAulaUseCase(e.aulas, e.matriculas, e.identidad).ejecutar({ docenteId: 'doc', aulaId: aula.id });
    expect(r.aula.totalEstudiantes).toBe(2);
    expect(r.estudiantes.map((x) => x.alias)).toEqual(['Ana', 'Zoe']);
    expect(r.estudiantes[0]).toMatchObject({ avatar: 'zorro', rangoEdad: 'R2', activo: true, bloqueado: false, familiaresVinculados: 1 });
    expect(r.estudiantes[0]!.matriculadoEn).toBe(e.reloj.ahora().toISOString());
  });

  it('omite matrículas cuyo perfil ya no existe en IAM', async () => {
    const e = crearEntornoEscuela();
    const aula = await aulaDe(e, 'doc');
    const borrado = await estudianteEn(e, aula, 'Ana');
    e.identidad.perfiles.delete(borrado);
    expect((await new DetalleAulaUseCase(e.aulas, e.matriculas, e.identidad).ejecutar({ docenteId: 'doc', aulaId: aula.id })).estudiantes).toEqual([]);
  });

  it('el aula de otra docente no existe para ella', async () => {
    const e = crearEntornoEscuela();
    const aula = await aulaDe(e, 'doc');
    await expect(new DetalleAulaUseCase(e.aulas, e.matriculas, e.identidad).ejecutar({ docenteId: 'otra', aulaId: aula.id })).rejects.toBeInstanceOf(NoEncontradoError);
  });
});
