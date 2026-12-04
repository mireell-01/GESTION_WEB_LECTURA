import { describe, expect, it } from 'vitest';

import { AdministrarDocentesUseCase } from '../../../../src/modules/iam/application/use-cases/administrar-docentes.use-case';
import { EmailYaRegistradoError } from '../../../../src/modules/iam/domain/errors/errores-iam';
import { EVENTOS_IAM } from '../../../../src/modules/iam/domain/events/eventos-iam';
import { NoEncontradoError } from '../../../../src/modules/shared-kernel/public-api';
import { crearEntorno, cuentaActiva } from '../dobles';

/**
 * Nivel 1 — administrar-docentes.use-case.ts (RF-076): la administración da de alta, suspende y reactiva docentes.
 * Suspender corta el acceso al instante; repetir la acción no duplica la auditoría.
 */
function preparar() {
  const e = crearEntorno();
  const caso = new AdministrarDocentesUseCase(e.cuentas, e.verificaciones, e.hash, e.tokens, e.sesiones, e.correo, e.bus, 'https://lecto.test', e.generarId, e.reloj.ahora);
  return { e, caso };
}

describe('[IAM][Core][Fast] AdministrarDocentes (RF-076)', () => {
  it('dar de alta crea la cuenta pendiente con una clave que nadie conoce y envía el enlace de 72 h', async () => {
    const { e, caso } = preparar();
    const d = await caso.darDeAlta({ nombre: 'Rosa Quispe', email: 'Rosa@Colegio.pe', adminId: 'admin-1' });
    expect(d).toMatchObject({ nombre: 'Rosa Quispe', email: 'rosa@colegio.pe', estado: 'PENDIENTE_VERIFICACION' });
    const [correo] = e.correo.enviados;
    expect(correo!.enlace).toMatch(/^https:\/\/lecto\.test\/restablecer\?codigo=/);
    expect(correo!.texto).toMatch(/72 horas/);
    expect(e.bus.publicados[0]).toMatchObject({ nombreEvento: EVENTOS_IAM.DOCENTE_DADO_DE_ALTA, datos: { actorId: 'admin-1' } });
  });

  it('no da de alta un correo ya registrado', async () => {
    const { e, caso } = preparar();
    await cuentaActiva(e, { email: 'rosa@colegio.pe' });
    await expect(caso.darDeAlta({ nombre: 'Rosa', email: 'rosa@colegio.pe', adminId: 'a' })).rejects.toBeInstanceOf(EmailYaRegistradoError);
  });

  it('suspender cierra sus sesiones; suspender otra vez no repite el aviso', async () => {
    const { e, caso } = preparar();
    const docente = await cuentaActiva(e, { rol: 'DOCENTE' });
    await e.emisor.abrir({ sujetoId: docente.id, rol: 'DOCENTE', mfa: false });
    expect((await caso.suspender(docente.id, 'admin-1')).estado).toBe('SUSPENDIDA');
    expect([...e.sesiones.filas.values()].every((s) => s.revocadaEn)).toBe(true);
    await caso.suspender(docente.id, 'admin-1');
    expect(e.bus.nombres()).toEqual([EVENTOS_IAM.CUENTA_SUSPENDIDA]);
  });

  it('reactivar devuelve el acceso; reactivar una cuenta activa no hace nada', async () => {
    const { e, caso } = preparar();
    const docente = await cuentaActiva(e, { rol: 'DOCENTE' });
    await caso.reactivar(docente.id, 'admin-1');
    expect(e.bus.publicados).toHaveLength(0);
    await caso.suspender(docente.id, 'admin-1');
    expect((await caso.reactivar(docente.id, 'admin-1')).estado).toBe('ACTIVA');
    expect(e.bus.nombres()).toEqual([EVENTOS_IAM.CUENTA_SUSPENDIDA, EVENTOS_IAM.CUENTA_REACTIVADA]);
  });

  it('lista solo docentes, filtrando por estado', async () => {
    const { e, caso } = preparar();
    const activa = await cuentaActiva(e, { rol: 'DOCENTE' });
    const suspendida = await cuentaActiva(e, { rol: 'DOCENTE' });
    await cuentaActiva(e, { rol: 'FAMILIAR' });
    await caso.suspender(suspendida.id, 'admin');
    expect((await caso.listar()).map((d) => d.id).sort()).toEqual([activa.id, suspendida.id].sort());
    expect((await caso.listar({ estado: 'SUSPENDIDA' })).map((d) => d.id)).toEqual([suspendida.id]);
    expect((await caso.docente(activa.id)).estado).toBe('ACTIVA');
  });

  it('no administra cuentas que no son de docentes', async () => {
    const { e, caso } = preparar();
    const familia = await cuentaActiva(e, { rol: 'FAMILIAR' });
    await expect(caso.suspender(familia.id, 'admin')).rejects.toBeInstanceOf(NoEncontradoError);
    await expect(caso.docente('nadie')).rejects.toBeInstanceOf(NoEncontradoError);
  });
});
