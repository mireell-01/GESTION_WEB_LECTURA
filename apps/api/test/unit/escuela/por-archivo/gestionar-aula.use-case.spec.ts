import { describe, expect, it } from 'vitest';

import { ArchivarAulaUseCase, RetirarEstudianteUseCase } from '../../../../src/modules/escuela/application/use-cases/gestionar-aula.use-case';
import { Asignacion } from '../../../../src/modules/escuela/domain/entities/asignacion';
import { AulaArchivadaError } from '../../../../src/modules/escuela/domain/errors/errores-escuela';
import { EVENTOS_ESCUELA } from '../../../../src/modules/escuela/domain/events/eventos-escuela';
import { FechaLima } from '../../../../src/modules/escuela/domain/value-objects/fecha-lima';
import { NoEncontradoError } from '../../../../src/modules/shared-kernel/public-api';
import { aulaDe, crearEntornoEscuela, estudianteEn } from '../dobles';

/** Nivel 1 — gestionar-aula.use-case.ts (RF-020, RF-016): archivar el aula al cerrar el año y retirar a un estudiante. */
describe('[Escuela][Core][Fast] ArchivarAula (RF-020)', () => {
  it('archiva el aula, cierra lo asignado que seguía pendiente y conserva a los estudiantes', async () => {
    const e = crearEntornoEscuela();
    const aula = await aulaDe(e, 'doc');
    await estudianteEn(e, aula, 'Ana');
    const pendiente = Asignacion.crear({
      id: 'as-1', aulaId: aula.id, docenteId: 'doc', tipo: 'LECTURA', contenidoId: 'l-1', titulo: 'Rimas',
      estudianteIds: [], desde: FechaLima.de('2026-10-15'), hasta: FechaLima.de('2026-10-30'), ahora: e.reloj.ahora(),
    });
    await e.asignaciones.guardar(pendiente);

    const vista = await new ArchivarAulaUseCase(e.aulas, e.matriculas, e.asignaciones, e.bus, e.reloj.ahora).ejecutar({ docenteId: 'doc', aulaId: aula.id });
    expect(vista).toMatchObject({ estado: 'ARCHIVADA', totalEstudiantes: 1 });
    expect(pendiente.estado).toBe('CERRADA');
    expect(e.bus.nombres()).toEqual([EVENTOS_ESCUELA.AULA_ARCHIVADA]);
  });

  it('no se archiva dos veces ni el aula de otra docente', async () => {
    const e = crearEntornoEscuela();
    const aula = await aulaDe(e, 'doc');
    const caso = new ArchivarAulaUseCase(e.aulas, e.matriculas, e.asignaciones, e.bus, e.reloj.ahora);
    await expect(caso.ejecutar({ docenteId: 'otra', aulaId: aula.id })).rejects.toBeInstanceOf(NoEncontradoError);
    await caso.ejecutar({ docenteId: 'doc', aulaId: aula.id });
    await expect(caso.ejecutar({ docenteId: 'doc', aulaId: aula.id })).rejects.toBeInstanceOf(AulaArchivadaError);
  });
});

describe('[Escuela][Core][Fast] RetirarEstudiante', () => {
  it('retira la matrícula activa y avisa', async () => {
    const e = crearEntornoEscuela();
    const aula = await aulaDe(e, 'doc');
    const ana = await estudianteEn(e, aula, 'Ana');
    const caso = new RetirarEstudianteUseCase(e.aulas, e.matriculas, e.bus, e.reloj.ahora);
    expect(await caso.ejecutar({ docenteId: 'doc', aulaId: aula.id, estudianteId: ana })).toEqual({ ok: true });
    expect((await e.matriculas.buscar(aula.id, ana))!.activa).toBe(false);
    expect(e.bus.publicados[0]).toMatchObject({ nombreEvento: EVENTOS_ESCUELA.ESTUDIANTE_RETIRADO, datos: { estudianteId: ana } });
    await expect(caso.ejecutar({ docenteId: 'doc', aulaId: aula.id, estudianteId: ana })).rejects.toBeInstanceOf(NoEncontradoError);
  });

  it('no retira a quien no está en el aula ni en un aula archivada', async () => {
    const e = crearEntornoEscuela();
    const aula = await aulaDe(e, 'doc');
    const ana = await estudianteEn(e, aula, 'Ana');
    const caso = new RetirarEstudianteUseCase(e.aulas, e.matriculas, e.bus, e.reloj.ahora);
    await expect(caso.ejecutar({ docenteId: 'doc', aulaId: aula.id, estudianteId: 'nadie' })).rejects.toBeInstanceOf(NoEncontradoError);
    aula.archivar(e.reloj.ahora());
    await expect(caso.ejecutar({ docenteId: 'doc', aulaId: aula.id, estudianteId: ana })).rejects.toBeInstanceOf(AulaArchivadaError);
  });
});
