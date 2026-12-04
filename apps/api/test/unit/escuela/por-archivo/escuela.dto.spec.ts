import { describe, expect, it } from 'vitest';

import { vistaAsignacion, vistaAula } from '../../../../src/modules/escuela/application/dto/escuela.dto';
import { Asignacion } from '../../../../src/modules/escuela/domain/entities/asignacion';
import { Aula } from '../../../../src/modules/escuela/domain/entities/aula';
import { CodigoAula } from '../../../../src/modules/escuela/domain/value-objects/codigo-aula';
import { FechaLima } from '../../../../src/modules/escuela/domain/value-objects/fecha-lima';

/** Nivel 1 — escuela.dto.ts: cómo se muestran un aula y una asignación (fechas en hora de Lima). */
const AHORA = new Date('2026-10-15T15:00:00Z');

describe('[Escuela][Menor][Fast] Vistas de aula y asignación', () => {
  it('vistaAula muestra sus datos, su código y cuántos estudiantes tiene', () => {
    const aula = Aula.crear({ id: 'a-1', docenteId: 'doc', nombre: 'magicos', grado: '3', anioLectivo: 2026, institucion: 'IE 38001', codigo: CodigoAula.desdePersistencia('K7M3PQ'), ahora: AHORA });
    expect(vistaAula(aula, 5)).toEqual({
      id: 'a-1', nombre: 'magicos', grado: '3', anioLectivo: 2026, institucion: 'IE 38001', codigo: 'K7M3PQ',
      estado: 'ACTIVA', totalEstudiantes: 5, creadaEn: '2026-10-15T15:00:00.000Z',
    });
  });

  it('vistaAsignacion muestra las fechas como días de Lima y el estado en ese momento', () => {
    const a = Asignacion.crear({
      id: 'as-1', aulaId: 'a-1', docenteId: 'doc', tipo: 'MISION', contenidoId: 'm-1', titulo: 'El mapa perdido',
      estudianteIds: [], desde: FechaLima.de('2026-10-15'), hasta: FechaLima.de('2026-10-22'), ahora: AHORA,
    });
    const vista = vistaAsignacion(a, AHORA, []);
    expect(vista).toMatchObject({ fechaInicio: '2026-10-15', fechaLimite: '2026-10-22', estado: 'ACTIVA', paraTodaElAula: true, titulo: 'El mapa perdido' });
    expect(vistaAsignacion(a, new Date('2026-10-23T05:00:00Z'), []).estado).toBe('VENCIDA');
  });
});
