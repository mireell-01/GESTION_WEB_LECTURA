import { describe, expect, it } from 'vitest';

import { EscuelaFacade } from '../../../../src/modules/escuela/application/escuela.facade';
import { MisionesDelDocenteUseCase } from '../../../../src/modules/escuela/application/use-cases/consultar-asignaciones.use-case';
import { InstitucionesUseCase } from '../../../../src/modules/escuela/application/use-cases/instituciones.use-case';
import { aulaDe, crearEntornoEscuela, estudianteEn, InstitucionesEnMemoria } from '../dobles';

/**
 * Nivel 1 — escuela.facade.ts: lo que Escuela ofrece a los demás módulos (aulas, estudiantes, acceso de la docente
 * a un niño — RN-17 — e instituciones). Sin la configuración opcional, avisa en vez de fallar en silencio.
 */
async function preparar(conInstituciones = true) {
  const e = crearEntornoEscuela();
  const misiones = new MisionesDelDocenteUseCase(e.aulas, e.matriculas, e.asignaciones, e.reloj.ahora);
  const instituciones = conInstituciones
    ? new InstitucionesUseCase(new InstitucionesEnMemoria(e.aulas, e.matriculas), e.bus, e.generarId, e.reloj.ahora)
    : null;
  const resumen = { porDocentes: async (ids: string[]) => new Map(ids.map((id) => [id, { aulas: 1, estudiantes: 2 }])) };
  const fachada = new EscuelaFacade(e.aulas, e.matriculas, misiones, instituciones, conInstituciones ? resumen : null);
  return { e, fachada };
}

describe('[Escuela][Core][Fast] EscuelaFacade (RN-17)', () => {
  it('da el resumen de las aulas de una docente y de una sola aula', async () => {
    const { e, fachada } = await preparar();
    const aula = await aulaDe(e, 'doc', { nombre: 'magicos' });
    expect(await fachada.aulasDeDocente('doc')).toEqual([
      { id: aula.id, nombre: 'magicos', grado: '3', anioLectivo: 2026, codigo: aula.codigo.value, docenteId: 'doc', estado: 'ACTIVA' },
    ]);
    expect((await fachada.aula(aula.id))?.nombre).toBe('magicos');
    expect(await fachada.aula('no-existe')).toBeNull();
  });

  it('estudiantes activos de un aula y aulas activas de un estudiante', async () => {
    const { e, fachada } = await preparar();
    const aula = await aulaDe(e, 'doc');
    const ana = await estudianteEn(e, aula, 'Ana');
    const beto = await estudianteEn(e, aula, 'Beto', 'zorro');
    (await e.matriculas.buscar(aula.id, beto))!.retirar(e.reloj.ahora());
    expect(await fachada.estudiantesDeAula(aula.id)).toEqual([ana]);
    expect((await fachada.aulasDeEstudiante(ana)).map((a) => a.id)).toEqual([aula.id]);
    expect(await fachada.aulasDeEstudiante(beto)).toEqual([]);
  });

  it('una docente accede a un niño solo si estuvo en una de sus aulas (RN-17)', async () => {
    const { e, fachada } = await preparar();
    const aula = await aulaDe(e, 'doc');
    const ana = await estudianteEn(e, aula, 'Ana');
    expect(await fachada.docenteAccedeAEstudiante('doc', ana)).toBe(true);
    expect(await fachada.docenteAccedeAEstudiante('otra', ana)).toBe(false);
    expect(await fachada.misionesDelDocente(ana)).toEqual([]);
  });

  it('instituciones y resumen de aulas para la administración', async () => {
    const { fachada } = await preparar();
    const i = await fachada.crearInstitucion({ nombre: 'IE 38001 Huamanga', adminId: 'admin' });
    expect((await fachada.listarInstituciones()).map((x) => x.nombre)).toEqual(['IE 38001 Huamanga']);
    expect((await fachada.cambiarEstadoInstitucion(i.id, 'SUSPENDIDA', 'admin')).estado).toBe('SUSPENDIDA');
    expect((await fachada.aulasDeDocentes(['doc'])).get('doc')).toEqual({ aulas: 1, estudiantes: 2 });
  });

  it('sin instituciones ni resumen configurados, lo dice claramente', async () => {
    const { fachada } = await preparar(false);
    expect(() => fachada.listarInstituciones()).toThrow('no está configurada');
    await expect(fachada.aulasDeDocentes([])).rejects.toThrow('no está configurado');
  });
});
