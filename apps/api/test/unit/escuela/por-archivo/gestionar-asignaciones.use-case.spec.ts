import { describe, expect, it } from 'vitest';

import {
  CerrarAsignacionUseCase,
  CrearAsignacionUseCase,
} from '../../../../src/modules/escuela/application/use-cases/gestionar-asignaciones.use-case';
import {
  AsignacionDuplicadaError,
  AulaArchivadaError,
  ContenidoNoDisponibleError,
  DatoAsignacionInvalidoError,
} from '../../../../src/modules/escuela/domain/errors/errores-escuela';
import { EVENTOS_ESCUELA } from '../../../../src/modules/escuela/domain/events/eventos-escuela';
import { NoEncontradoError } from '../../../../src/modules/shared-kernel/public-api';
import { aulaDe, crearEntornoEscuela, estudianteEn } from '../dobles';

/**
 * Nivel 1 — gestionar-asignaciones.use-case.ts (RF-017): la docente asigna una lectura o misión con fecha límite y
 * puede cerrarla. Hoy es 15/10/2026. Límites de fechas: inicio desde hoy; fin hasta 6 meses.
 */
async function preparar() {
  const e = crearEntornoEscuela();
  const aula = await aulaDe(e, 'doc');
  const ana = await estudianteEn(e, aula, 'Ana', 'zorro');
  const crear = new CrearAsignacionUseCase(e.aulas, e.matriculas, e.asignaciones, e.catalogo, e.identidad, e.bus, e.generarId, e.reloj.ahora);
  const cerrar = new CerrarAsignacionUseCase(e.aulas, e.asignaciones, e.bus, e.reloj.ahora);
  return { e, aula, ana, crear, cerrar };
}

describe('[Escuela][Core][Fast] CrearAsignacion (RF-017)', () => {
  it('asigna una lectura a toda el aula desde hoy hasta la fecha límite', async () => {
    const { e, aula, crear } = await preparar();
    const vista = await crear.ejecutar({ docenteId: 'doc', aulaId: aula.id, tipo: 'LECTURA', contenidoId: 'lectura-1', fechaLimite: '2026-10-22' });
    expect(vista).toMatchObject({ titulo: 'El zorro y la luna', paraTodaElAula: true, fechaInicio: '2026-10-15', fechaLimite: '2026-10-22', estado: 'ACTIVA', estudiantes: [] });
    expect(e.bus.publicados[0]).toMatchObject({ nombreEvento: EVENTOS_ESCUELA.ASIGNACION_CREADA, datos: { aulaId: aula.id, tipo: 'LECTURA' } });
  });

  it('a estudiantes elegidos (sin repetir) y con inicio futuro queda programada', async () => {
    const { aula, ana, crear } = await preparar();
    const vista = await crear.ejecutar({ docenteId: 'doc', aulaId: aula.id, tipo: 'MISION', contenidoId: 'mision-1', fechaInicio: '2026-10-20', fechaLimite: '2026-10-25', estudianteIds: [ana, ana] });
    expect(vista.estado).toBe('PROGRAMADA');
    expect(vista.estudiantes.map((x) => x.alias)).toEqual(['Ana']);
  });

  it('rechaza estudiantes de fuera del aula y contenido que no existe', async () => {
    const { aula, crear } = await preparar();
    await expect(crear.ejecutar({ docenteId: 'doc', aulaId: aula.id, tipo: 'LECTURA', contenidoId: 'lectura-1', fechaLimite: '2026-10-22', estudianteIds: ['intruso'] })).rejects.toBeInstanceOf(DatoAsignacionInvalidoError);
    await expect(crear.ejecutar({ docenteId: 'doc', aulaId: aula.id, tipo: 'MISION', contenidoId: 'lectura-1', fechaLimite: '2026-10-22' })).rejects.toBeInstanceOf(ContenidoNoDisponibleError);
  });

  it.each([
    ['inicio ayer', '2026-10-14', '2026-10-22', /anterior a hoy/],
    ['fin antes del inicio', '2026-10-20', '2026-10-19', /igual o posterior/],
    ['fin a más de 6 meses', '2026-10-15', '2027-06-01', /6 meses/],
  ])('fechas inválidas: %s', async (_caso, fechaInicio, fechaLimite, mensaje) => {
    const { aula, crear } = await preparar();
    await expect(crear.ejecutar({ docenteId: 'doc', aulaId: aula.id, tipo: 'LECTURA', contenidoId: 'lectura-1', fechaInicio, fechaLimite })).rejects.toThrow(mensaje);
  });

  it('no repite un contenido que ya está asignado y abierto; cerrado, sí se puede volver a asignar', async () => {
    const { aula, crear, cerrar } = await preparar();
    const primera = await crear.ejecutar({ docenteId: 'doc', aulaId: aula.id, tipo: 'LECTURA', contenidoId: 'lectura-1', fechaLimite: '2026-10-22' });
    await expect(crear.ejecutar({ docenteId: 'doc', aulaId: aula.id, tipo: 'LECTURA', contenidoId: 'lectura-1', fechaLimite: '2026-10-29' })).rejects.toBeInstanceOf(AsignacionDuplicadaError);
    await cerrar.ejecutar({ docenteId: 'doc', aulaId: aula.id, asignacionId: primera.id });
    await expect(crear.ejecutar({ docenteId: 'doc', aulaId: aula.id, tipo: 'LECTURA', contenidoId: 'lectura-1', fechaLimite: '2026-10-29' })).resolves.toBeTruthy();
  });

  it('en un aula archivada no se asigna nada', async () => {
    const { e, aula, crear } = await preparar();
    aula.archivar(e.reloj.ahora());
    await expect(crear.ejecutar({ docenteId: 'doc', aulaId: aula.id, tipo: 'LECTURA', contenidoId: 'lectura-1', fechaLimite: '2026-10-22' })).rejects.toBeInstanceOf(AulaArchivadaError);
  });
});

describe('[Escuela][Menor][Fast] CerrarAsignacion', () => {
  it('la cierra una sola vez (cerrar otra vez no repite el aviso)', async () => {
    const { e, aula, crear, cerrar } = await preparar();
    const a = await crear.ejecutar({ docenteId: 'doc', aulaId: aula.id, tipo: 'LECTURA', contenidoId: 'lectura-1', fechaLimite: '2026-10-22' });
    await cerrar.ejecutar({ docenteId: 'doc', aulaId: aula.id, asignacionId: a.id });
    await cerrar.ejecutar({ docenteId: 'doc', aulaId: aula.id, asignacionId: a.id });
    expect(e.bus.nombres().filter((n) => n === EVENTOS_ESCUELA.ASIGNACION_CERRADA)).toHaveLength(1);
  });

  it('no cierra una asignación de otra aula', async () => {
    const { e, aula, crear, cerrar } = await preparar();
    const otra = await aulaDe(e, 'doc', { nombre: 'Otra' });
    const a = await crear.ejecutar({ docenteId: 'doc', aulaId: aula.id, tipo: 'LECTURA', contenidoId: 'lectura-1', fechaLimite: '2026-10-22' });
    await expect(cerrar.ejecutar({ docenteId: 'doc', aulaId: otra.id, asignacionId: a.id })).rejects.toBeInstanceOf(NoEncontradoError);
    await expect(cerrar.ejecutar({ docenteId: 'doc', aulaId: aula.id, asignacionId: 'no-existe' })).rejects.toBeInstanceOf(NoEncontradoError);
  });
});
