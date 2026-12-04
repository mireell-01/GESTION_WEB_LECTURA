import { describe, expect, it } from 'vitest';

import { InstitucionesUseCase } from '../../../../src/modules/escuela/application/use-cases/instituciones.use-case';
import { InstitucionRepetidaError, InstitucionSuspendidaError } from '../../../../src/modules/escuela/domain/errors/errores-escuela';
import { EVENTOS_ESCUELA } from '../../../../src/modules/escuela/domain/events/eventos-escuela';
import { aulaDe, crearEntornoEscuela, estudianteEn, InstitucionesEnMemoria } from '../dobles';

/**
 * Nivel 1 — instituciones.use-case.ts (RF-076): la administración registra colegios, los suspende o reactiva, y las
 * aulas que ya escribían ese nombre quedan vinculadas solas. Doble: InstitucionesEnMemoria.
 */
function preparar() {
  const e = crearEntornoEscuela();
  const repo = new InstitucionesEnMemoria(e.aulas, e.matriculas);
  const caso = new InstitucionesUseCase(repo, e.bus, e.generarId, e.reloj.ahora);
  return { e, repo, caso };
}

describe('[Escuela][Core][Fast] Instituciones (RF-076)', () => {
  it('registrar vincula las aulas que ya usaban ese nombre (sin importar tildes ni mayúsculas) y cuenta aulas y estudiantes', async () => {
    const { e, caso } = preparar();
    const aula = await aulaDe(e, 'doc');
    await estudianteEn(e, aula, 'Ana');
    // aulaDe usa la institución «IE 1234 Santa Rosa».
    const vista = await caso.crear({ nombre: 'ie 1234 SANTA ROSA', codigoModular: '0123456', region: 'Ayacucho', adminId: 'admin' });
    expect(vista).toMatchObject({ estado: 'ACTIVA', aulas: 1, docentes: 1, estudiantes: 1, region: 'Ayacucho' });
    expect(e.bus.publicados[0]).toMatchObject({ nombreEvento: EVENTOS_ESCUELA.INSTITUCION_CREADA, datos: { aulasVinculadas: 1 } });
  });

  it('no repite nombre (normalizado) ni código modular', async () => {
    const { caso } = preparar();
    await caso.crear({ nombre: 'IE 38001 Huamanga', codigoModular: '0999999', adminId: 'admin' });
    await expect(caso.crear({ nombre: 'ie 38001 HUAMANGA', adminId: 'admin' })).rejects.toThrow(InstitucionRepetidaError);
    await expect(caso.crear({ nombre: 'Otra escuela', codigoModular: '0999999', adminId: 'admin' })).rejects.toThrow('código modular');
  });

  it('suspender y reactivar avisan una sola vez por cambio', async () => {
    const { e, caso } = preparar();
    const { id } = await caso.crear({ nombre: 'IE 38001 Huamanga', adminId: 'admin' });
    expect((await caso.cambiarEstado(id, 'SUSPENDIDA', 'admin')).estado).toBe('SUSPENDIDA');
    await caso.cambiarEstado(id, 'SUSPENDIDA', 'admin');
    await caso.cambiarEstado(id, 'ACTIVA', 'admin');
    expect(e.bus.nombres().slice(1)).toEqual([EVENTOS_ESCUELA.INSTITUCION_SUSPENDIDA, EVENTOS_ESCUELA.INSTITUCION_REACTIVADA]);
    await expect(caso.cambiarEstado('no-existe', 'ACTIVA', 'admin')).rejects.toThrow('Institución no encontrada');
  });

  it('una aula nueva no se puede crear en una institución suspendida; en una activa, se vincula', async () => {
    const { caso } = preparar();
    const { id } = await caso.crear({ nombre: 'IE 38001 Huamanga', adminId: 'admin' });
    expect((await caso.paraAulaNueva('ie 38001 huamanga'))?.id).toBe(id);
    expect(await caso.paraAulaNueva('Colegio no registrado')).toBeNull();
    await caso.cambiarEstado(id, 'SUSPENDIDA', 'admin');
    await expect(caso.paraAulaNueva('IE 38001 Huamanga')).rejects.toBeInstanceOf(InstitucionSuspendidaError);
  });

  it('para elegir al crear un aula, lista solo las activas en orden alfabético', async () => {
    const { caso } = preparar();
    const b = await caso.crear({ nombre: 'Colegio B', adminId: 'admin' });
    await caso.crear({ nombre: 'Colegio A', adminId: 'admin' });
    await caso.cambiarEstado(b.id, 'SUSPENDIDA', 'admin');
    expect((await caso.activas()).map((i) => i.nombre)).toEqual(['Colegio A']);
    expect((await caso.listar()).map((i) => i.nombre)).toEqual(['Colegio A', 'Colegio B']);
  });
});
