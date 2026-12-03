import { describe, expect, it, vi } from 'vitest';

import { IamFacade } from '../../../../src/modules/iam/application/iam.facade';
import { PerfilEstudiante } from '../../../../src/modules/iam/domain/entities/perfil-estudiante';
import { NoEncontradoError } from '../../../../src/modules/shared-kernel/public-api';
import { crearEntorno, cuentaActiva, perfilEstudiante } from '../dobles';

/**
 * Nivel 1 — iam.facade.ts: lo único que los demás módulos pueden usar de IAM. Traduce sus pedidos a los casos de uso
 * (quién es el responsable, de dónde viene el vínculo), resume estudiantes y cuentas sin datos de acceso, y avisa por
 * correo solo a cuentas activas sin entregar la dirección. Dobles: repositorios en memoria y casos de uso espía.
 */
function preparar(opciones: { correo?: boolean; docentes?: boolean } = {}) {
  const e = crearEntorno();
  const casos = {
    registrarConsentimiento: { ejecutar: vi.fn(async () => 'consentimiento') },
    crearPerfil: { ejecutar: vi.fn(async () => 'perfil') },
    restablecerPin: { ejecutar: vi.fn(async () => undefined) },
    vincularFamiliar: { ejecutar: vi.fn(async () => 'vista'), validar: vi.fn(async () => undefined) },
    docentes: {
      listar: vi.fn(async () => []), docente: vi.fn(async () => 'd'), darDeAlta: vi.fn(async () => 'd'), suspender: vi.fn(async () => 'd'), reactivar: vi.fn(async () => 'd'),
    },
  };
  const facade = new IamFacade(
    e.cuentas, e.perfiles, casos.registrarConsentimiento as never, casos.crearPerfil as never, casos.restablecerPin as never,
    casos.vincularFamiliar as never, e.vinculos, e.reloj.ahora, opciones.correo === false ? null : e.correo,
    opciones.docentes === false ? null : (casos.docentes as never),
  );
  return { e, facade, ...casos };
}

describe('[IAM][Core][Fast] IamFacade: lo que piden Escuela y los demás módulos', () => {
  it('el consentimiento institucional y el perfil del aula quedan a nombre del docente, con su aula', async () => {
    const { facade, registrarConsentimiento, crearPerfil } = preparar();
    await facade.registrarConsentimientoInstitucional({ docenteId: 'doc-1', aulaId: 'aula-1', otorganteNombre: 'Rosa Quispe', medio: 'FISICO' });
    expect(registrarConsentimiento.ejecutar).toHaveBeenCalledWith({
      cuentaResponsableId: 'doc-1', tipo: 'INSTITUCIONAL', aulaId: 'aula-1', otorganteNombre: 'Rosa Quispe', medio: 'FISICO',
    });
    await facade.crearPerfilEnAula({ docenteId: 'doc-1', aulaId: 'aula-1', alias: 'Lucía', anioNacimiento: 2018, mesNacimiento: 5, avatar: 'zorro', pin: '2580' });
    expect(crearPerfil.ejecutar).toHaveBeenCalledWith({
      cuentaResponsableId: 'doc-1', aulaId: 'aula-1', alias: 'Lucía', anioNacimiento: 2018, mesNacimiento: 5, avatar: 'zorro', pin: '2580',
    });
  });

  it('RN-03 y RF-019: restablecer el PIN y vincular familiares se piden en nombre de quien corresponde', async () => {
    const { facade, restablecerPin, vincularFamiliar } = preparar();
    await facade.restablecerPin({ responsableId: 'doc-1', perfilId: 'p-1', pinNuevo: '1357' });
    expect(restablecerPin.ejecutar).toHaveBeenCalledWith({ cuentaId: 'doc-1', perfilId: 'p-1', pinNuevo: '1357' });
    await facade.validarVinculoFamiliar({ perfilId: 'p-1', cuentaFamiliarId: 'fam-2' });
    expect(vincularFamiliar.validar).toHaveBeenCalledWith({ perfilId: 'p-1', cuentaId: 'fam-2' });
    await facade.vincularFamiliar({ perfilId: 'p-1', cuentaFamiliarId: 'fam-2' });
    expect(vincularFamiliar.ejecutar).toHaveBeenCalledWith({ perfilId: 'p-1', cuentaId: 'fam-2', origen: 'INVITACION_DOCENTE' });
  });
});

describe('[IAM][Core][Fast] IamFacade: resúmenes de estudiantes (RN-17)', () => {
  it('sin ids responde vacío sin consultar', async () => {
    const { e, facade } = preparar();
    const buscar = vi.spyOn(e.perfiles, 'buscarPorIds');
    expect(await facade.resumenEstudiantes([])).toEqual([]);
    expect(buscar).not.toHaveBeenCalled();
  });

  it('resume cada estudiante con su rango de edad, si está bloqueado y cuántos familiares lo acompañan', async () => {
    const { e, facade } = preparar();
    const familia = await cuentaActiva(e);
    const lucia = await perfilEstudiante(e, familia.id, { alias: 'Lucía' });
    const mateo = await perfilEstudiante(e, familia.id, { alias: 'Mateo', avatar: 'panda' });
    const bloqueado = PerfilEstudiante.desdePersistencia({ ...mateo.propsSnapshot, intentosFallidos: 5, bloqueadoHasta: new Date(e.reloj.actual.getTime() + 60_000) });
    await e.perfiles.guardar(bloqueado);
    await e.vinculos.agregar({ id: 'v-1', perfilId: lucia.id, cuentaId: 'tia', origen: 'INVITACION_DOCENTE', vinculadoEn: e.reloj.ahora() });

    const resumen = await facade.resumenEstudiantes([lucia.id, mateo.id, 'no-existe']);
    expect(resumen).toEqual([
      { id: lucia.id, alias: 'Lucía', avatar: 'zorro', rangoEdad: lucia.rangoEdad(e.reloj.ahora()), activo: true, bloqueado: false, cuentaResponsableId: familia.id, familiaresVinculados: 1 },
      { id: mateo.id, alias: 'Mateo', avatar: 'panda', rangoEdad: mateo.rangoEdad(e.reloj.ahora()), activo: true, bloqueado: true, cuentaResponsableId: familia.id, familiaresVinculados: 0 },
    ]);
    expect(JSON.stringify(resumen)).not.toContain('hash');
  });

  it('un estudiante que no existe es 404', async () => {
    const { e, facade } = preparar();
    await expect(facade.estudiante('no-existe')).rejects.toThrow(NoEncontradoError);
    const lucia = await perfilEstudiante(e, (await cuentaActiva(e)).id);
    expect((await facade.estudiante(lucia.id)).id).toBe(lucia.id);
  });

  it('los hijos de la familia: los propios y los que acompaña por invitación; sin los eliminados', async () => {
    const { e, facade } = preparar();
    const familia = await cuentaActiva(e);
    const otra = await cuentaActiva(e);
    const propio = await perfilEstudiante(e, familia.id, { alias: 'Lucía' });
    const ajeno = await perfilEstudiante(e, otra.id, { alias: 'Mateo' });
    const eliminado = await perfilEstudiante(e, familia.id, { alias: 'Ciro' });
    eliminado.anonimizar(e.reloj.ahora());
    await e.perfiles.guardar(eliminado);
    await e.vinculos.agregar({ id: 'v-1', perfilId: ajeno.id, cuentaId: familia.id, origen: 'INVITACION_DOCENTE', vinculadoEn: e.reloj.ahora() });

    const hijos = await facade.hijosDeFamilia(familia.id);
    expect(hijos.map((h) => [h.alias, h.relacion])).toEqual([['Lucía', 'RESPONSABLE'], ['Mateo', 'VINCULADO']]);
    expect((await facade.estudiantesDeResponsable(familia.id)).map((p) => p.id)).toEqual([propio.id]);
    expect(JSON.stringify(await facade.estudiantesDeResponsable(familia.id))).not.toContain('hashPin');
  });
});

describe('[IAM][Core][Fast] IamFacade: cuentas y avisos por correo', () => {
  it('RF-065: avisa solo a una cuenta activa; la dirección no sale de IAM', async () => {
    const { e, facade } = preparar();
    const activa = await cuentaActiva(e, { email: 'rosa@ie70001.test', rol: 'DOCENTE' });
    const pendiente = await cuentaActiva(e, { verificada: false });
    const mensaje = { asunto: 'Resumen semanal', texto: 'Hola', enlace: 'https://x.test/aula', bajaUrl: 'https://x.test/baja' };
    expect(await facade.notificarCuenta(activa.id, mensaje)).toBe(true);
    expect(e.correo.enviados).toEqual([{ para: 'rosa@ie70001.test', ...mensaje }]);
    expect(await facade.notificarCuenta(pendiente.id, mensaje)).toBe(false);
    expect(await facade.notificarCuenta('no-existe', mensaje)).toBe(false);
    expect(e.correo.enviados).toHaveLength(1);
  });

  it('sin servicio de correo no avisa', async () => {
    const { e, facade } = preparar({ correo: false });
    expect(await facade.notificarCuenta((await cuentaActiva(e)).id, { asunto: 'a', texto: 'b' })).toBe(false);
  });

  it('RF-077: resume cuentas sin repetir y sin datos de acceso; las que no existen no aparecen', async () => {
    const { e, facade } = preparar();
    const rosa = await cuentaActiva(e, { email: 'rosa@ie70001.test', rol: 'DOCENTE' });
    const resumen = await facade.resumenCuentas([rosa.id, 'no-existe', rosa.id]);
    expect(resumen).toEqual([{ id: rosa.id, nombre: 'Ana Ríos', email: 'rosa@ie70001.test', rol: 'DOCENTE', estado: 'ACTIVA' }]);
  });

  it('RF-076: cuentaActiva distingue activa, suspendida e inexistente', async () => {
    const { e, facade } = preparar();
    const activa = await cuentaActiva(e, { rol: 'DOCENTE' });
    const suspendida = await cuentaActiva(e, { rol: 'DOCENTE' });
    suspendida.suspender();
    expect(await facade.cuentaActiva(activa.id)).toBe(true);
    expect(await facade.cuentaActiva(suspendida.id)).toBe(false);
    expect(await facade.cuentaActiva('no-existe')).toBe(false);
  });

  it('RF-076: la gestión de docentes se delega; si no está configurada, lo dice', async () => {
    const { facade, docentes } = preparar();
    await facade.listarDocentes({ texto: 'rosa' });
    await facade.docenteAdministrado('d-1');
    await facade.darDeAltaDocente({ nombre: 'Rosa', email: 'rosa@x.pe', adminId: 'admin' });
    await facade.suspenderDocente('d-1', 'admin');
    await facade.reactivarDocente('d-1', 'admin');
    expect(docentes.listar).toHaveBeenCalledWith({ texto: 'rosa' });
    expect(docentes.docente).toHaveBeenCalledWith('d-1');
    expect(docentes.darDeAlta).toHaveBeenCalledWith({ nombre: 'Rosa', email: 'rosa@x.pe', adminId: 'admin' });
    expect(docentes.suspender).toHaveBeenCalledWith('d-1', 'admin');
    expect(docentes.reactivar).toHaveBeenCalledWith('d-1', 'admin');

    const sin = preparar({ docentes: false }).facade;
    expect(() => sin.listarDocentes()).toThrow('La gestión de docentes no está configurada');
  });
});
