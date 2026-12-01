import { describe, expect, it } from 'vitest';

import {
  CanjearInvitacionFamiliarUseCase,
  GenerarInvitacionFamiliarUseCase,
  MAX_FAMILIARES_VINCULADOS,
} from '../../../../src/modules/escuela/application/use-cases/invitaciones-familiar.use-case';
import {
  AulaArchivadaError,
  AulaSoloLecturaError,
  DemasiadasInvitacionesError,
  FamiliaCompletaError,
  InvitacionInvalidaError,
} from '../../../../src/modules/escuela/domain/errors/errores-escuela';
import { EVENTOS_ESCUELA } from '../../../../src/modules/escuela/domain/events/eventos-escuela';
import { ErrorDeNegocio, NoEncontradoError } from '../../../../src/modules/shared-kernel/public-api';
import { aulaDe, crearEntornoEscuela, estudianteEn } from '../dobles';

/**
 * Nivel 1 — invitaciones-familiar.use-case.ts (RF-019, RN-17): la docente genera un código para que una familia
 * acompañe al niño; la familia lo canjea una vez. Solo se guarda la huella del código.
 */
async function preparar() {
  const e = crearEntornoEscuela();
  const aula = await aulaDe(e, 'doc', { nombre: 'magicos' });
  const mateo = await estudianteEn(e, aula, 'Mateo');
  const generar = new GenerarInvitacionFamiliarUseCase(e.aulas, e.matriculas, e.invitaciones, e.identidad, e.bus, e.huella, e.aleatorio, e.generarId, e.reloj.ahora);
  const canjear = new CanjearInvitacionFamiliarUseCase(e.aulas, e.matriculas, e.invitaciones, e.identidad, e.bus, e.huella, e.reloj.ahora);
  return { e, aula, mateo, generar, canjear };
}

describe('[Escuela][Core][Fast] GenerarInvitacionFamiliar (RN-17)', () => {
  it('entrega un código legible de 7 días y guarda solo su huella', async () => {
    const { e, mateo, generar } = await preparar();
    const r = await generar.ejecutar({ docenteId: 'doc', estudianteId: mateo, ip: '10.0.0.1' });
    expect(r.codigo).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    expect(r.aula.nombre).toBe('magicos');
    expect(r.expiraEn).toBe(new Date(e.reloj.ahora().getTime() + 7 * 86_400_000).toISOString());
    const [fila] = [...e.invitaciones.filas.values()];
    expect(fila!.hashCodigo).toBe(`huella(${r.codigo.replace('-', '')})`);
    expect(e.bus.publicados[0]).toMatchObject({ nombreEvento: EVENTOS_ESCUELA.INVITACION_FAMILIAR_GENERADA, datos: { ip: '10.0.0.1' } });
  });

  it('una docente no genera códigos para niños de otra aula (no revela que existen)', async () => {
    const { mateo, generar } = await preparar();
    await expect(generar.ejecutar({ docenteId: 'otra', estudianteId: mateo })).rejects.toBeInstanceOf(NoEncontradoError);
  });

  it('con 2 familiares ya vinculados o 3 códigos pendientes, no genera más', async () => {
    const { e, mateo, generar } = await preparar();
    expect(MAX_FAMILIARES_VINCULADOS).toBe(2);
    for (let i = 0; i < 3; i++) await generar.ejecutar({ docenteId: 'doc', estudianteId: mateo });
    await expect(generar.ejecutar({ docenteId: 'doc', estudianteId: mateo })).rejects.toBeInstanceOf(DemasiadasInvitacionesError);
    e.identidad.vinculos.push({ perfilId: mateo, cuentaFamiliarId: 'f1' }, { perfilId: mateo, cuentaFamiliarId: 'f2' });
    await expect(generar.ejecutar({ docenteId: 'doc', estudianteId: mateo })).rejects.toBeInstanceOf(FamiliaCompletaError);
  });

  it('si el aula está archivada, avisa que solo se puede consultar', async () => {
    const { e, aula, mateo, generar } = await preparar();
    aula.archivar(e.reloj.ahora());
    await expect(generar.ejecutar({ docenteId: 'doc', estudianteId: mateo })).rejects.toBeInstanceOf(AulaArchivadaError);
  });
});

describe('[Escuela][Core][Fast] CanjearInvitacionFamiliar (RF-019)', () => {
  it('la familia escribe el código (con o sin guion) y queda vinculada una sola vez', async () => {
    const { e, mateo, generar, canjear } = await preparar();
    const { codigo } = await generar.ejecutar({ docenteId: 'doc', estudianteId: mateo });
    const r = await canjear.ejecutar({ cuentaFamiliarId: 'abuela', codigo: codigo.toLowerCase().replace('-', ' ') });
    expect(r).toEqual({ estudiante: { id: mateo, alias: 'Mateo', avatar: 'leon' }, aula: 'magicos' });
    expect(e.identidad.vinculos).toEqual([{ perfilId: mateo, cuentaFamiliarId: 'abuela' }]);
    expect(e.bus.nombres()).toContain(EVENTOS_ESCUELA.FAMILIAR_VINCULADO);
    await expect(canjear.ejecutar({ cuentaFamiliarId: 'tia', codigo })).rejects.toBeInstanceOf(InvitacionInvalidaError);
  });

  it('un código inventado, mal escrito o vencido es inválido', async () => {
    const { e, mateo, generar, canjear } = await preparar();
    const { codigo } = await generar.ejecutar({ docenteId: 'doc', estudianteId: mateo });
    await expect(canjear.ejecutar({ cuentaFamiliarId: 'f', codigo: 'ZZZZ-ZZZZ' })).rejects.toBeInstanceOf(InvitacionInvalidaError);
    await expect(canjear.ejecutar({ cuentaFamiliarId: 'f', codigo: 'corto' })).rejects.toBeInstanceOf(InvitacionInvalidaError);
    e.reloj.avanzarMin(7 * 24 * 60);
    await expect(canjear.ejecutar({ cuentaFamiliarId: 'f', codigo })).rejects.toBeInstanceOf(InvitacionInvalidaError);
  });

  it('si el niño ya no está en el aula, el código deja de servir', async () => {
    const { e, aula, mateo, generar, canjear } = await preparar();
    const { codigo } = await generar.ejecutar({ docenteId: 'doc', estudianteId: mateo });
    (await e.matriculas.buscar(aula.id, mateo))!.retirar(e.reloj.ahora());
    await expect(canjear.ejecutar({ cuentaFamiliarId: 'f', codigo })).rejects.toBeInstanceOf(InvitacionInvalidaError);
  });

  it('si la docente fue suspendida, el aula queda en solo lectura', async () => {
    const { e, mateo, generar, canjear } = await preparar();
    const { codigo } = await generar.ejecutar({ docenteId: 'doc', estudianteId: mateo });
    e.identidad.suspendidas.add('doc');
    await expect(canjear.ejecutar({ cuentaFamiliarId: 'f', codigo })).rejects.toBeInstanceOf(AulaSoloLecturaError);
  });

  it('si IAM rechaza el vínculo, el código no se gasta', async () => {
    const { e, mateo, generar, canjear } = await preparar();
    const { codigo } = await generar.ejecutar({ docenteId: 'doc', estudianteId: mateo });
    e.identidad.errorAlVincular = new ErrorDeNegocio('Mateo ya tiene 2 familiares vinculados', 'CONFLICTO');
    await expect(canjear.ejecutar({ cuentaFamiliarId: 'f', codigo })).rejects.toThrow('2 familiares');
    e.identidad.errorAlVincular = null;
    await expect(canjear.ejecutar({ cuentaFamiliarId: 'f', codigo })).resolves.toBeTruthy();
  });
});
