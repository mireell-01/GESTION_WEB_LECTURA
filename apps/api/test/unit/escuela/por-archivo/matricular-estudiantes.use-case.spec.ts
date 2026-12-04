import { describe, expect, it } from 'vitest';

import {
  MatricularEstudiantesUseCase,
  MAX_FILAS_CSV,
} from '../../../../src/modules/escuela/application/use-cases/matricular-estudiantes.use-case';
import { AulaLlenaError } from '../../../../src/modules/escuela/domain/errors/errores-escuela';
import { EVENTOS_ESCUELA } from '../../../../src/modules/escuela/domain/events/eventos-escuela';
import { ErrorDeNegocio } from '../../../../src/modules/shared-kernel/public-api';
import { aulaDe, crearEntornoEscuela, estudianteEn } from '../dobles';

/**
 * Nivel 1 — matricular-estudiantes.use-case.ts (RF-015): de uno en uno o desde un CSV (máximo 60 filas).
 * Partición del CSV: encabezado · filas vacías · formato inválido · avatar desconocido · repetido · válido.
 */
async function preparar() {
  const e = crearEntornoEscuela();
  const aula = await aulaDe(e, 'doc');
  const caso = new MatricularEstudiantesUseCase(e.aulas, e.matriculas, e.identidad, e.bus, e.aleatorio, e.generarId, e.reloj.ahora);
  return { e, aula, caso };
}

describe('[Escuela][Core][Fast] Matricular estudiantes (RF-015)', () => {
  it('uno: crea el perfil en IAM con un PIN seguro, lo matricula y avisa', async () => {
    const { e, aula, caso } = await preparar();
    const r = await caso.uno({ docenteId: 'doc', aulaId: aula.id, alias: 'Ana', anioNacimiento: 2017, mesNacimiento: 4, avatar: 'zorro' });
    expect(r).toMatchObject({ alias: 'Ana', avatar: 'zorro' });
    expect(e.identidad.perfiles.get(r.estudianteId)!.pin).toMatch(/^\d{4}$/);
    expect((await e.matriculas.buscar(aula.id, r.estudianteId))!.activa).toBe(true);
    expect(e.bus.publicados[0]).toMatchObject({ nombreEvento: EVENTOS_ESCUELA.ESTUDIANTE_MATRICULADO });
  });

  it('uno: si IAM lo rechaza (p. ej. edad), devuelve ese motivo', async () => {
    const { e, aula, caso } = await preparar();
    e.identidad.rechazar.set('Bebé', new ErrorDeNegocio('La plataforma es para niñas y niños de 5 a 13 años'));
    await expect(caso.uno({ docenteId: 'doc', aulaId: aula.id, alias: 'Bebé', anioNacimiento: 2025, mesNacimiento: 1, avatar: 'zorro' })).rejects.toThrow('de 5 a 13 años');
  });

  it('CSV: salta el encabezado y las filas vacías; reparte avatares si no vienen; rechaza filas malas con su número', async () => {
    const { aula, caso } = await preparar();
    const csv = '﻿alias,año,mes,avatar\nAna,2017,4,zorro\n\nBeto;2018;5\nmal formato\nCarla,2017,x,panda\nDiego,2017,3,dragon\nAna,2018,1,zorro\n';
    const r = await caso.desdeCsv({ docenteId: 'doc', aulaId: aula.id, csv });
    expect(r.matriculados.map((m) => [m.alias, m.avatar])).toEqual([['Ana', 'zorro'], ['Beto', 'panda']]);
    expect(r.rechazadas.map((x) => [x.fila, x.motivo])).toEqual([
      [5, 'Formato esperado: alias, año, mes, avatar (opcional)'],
      [6, 'Formato esperado: alias, año, mes, avatar (opcional)'],
      [7, 'Avatar desconocido: dragon'],
      [8, 'Ya hay un estudiante con ese alias y avatar en el aula; cambia uno de los dos'],
    ]);
  });

  it('CSV: vacío o con más de 60 filas se rechaza entero', async () => {
    const { aula, caso } = await preparar();
    expect(MAX_FILAS_CSV).toBe(60);
    await expect(caso.desdeCsv({ docenteId: 'doc', aulaId: aula.id, csv: 'alias,año,mes\n\n' })).rejects.toThrow('no tiene filas');
    const filas = Array.from({ length: 61 }, (_, i) => `Niño${i},2017,4`).join('\n');
    await expect(caso.desdeCsv({ docenteId: 'doc', aulaId: aula.id, csv: filas })).rejects.toThrow('hasta 60 estudiantes');
  });

  it('no supera la capacidad del aula (45)', async () => {
    const { e, aula, caso } = await preparar();
    for (let i = 0; i < 45; i++) await estudianteEn(e, aula, `N${i}`, 'zorro');
    await expect(caso.uno({ docenteId: 'doc', aulaId: aula.id, alias: 'Uno más', anioNacimiento: 2017, mesNacimiento: 4, avatar: 'panda' })).rejects.toBeInstanceOf(AulaLlenaError);
  });
});
