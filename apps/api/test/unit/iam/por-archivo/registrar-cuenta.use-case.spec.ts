import { describe, expect, it } from 'vitest';

import { RegistrarCuentaUseCase } from '../../../../src/modules/iam/application/use-cases/registrar-cuenta.use-case';
import { ContrasenaInvalidaError } from '../../../../src/modules/iam/domain/errors/contrasena-invalida-error';
import { EmailInvalidoError } from '../../../../src/modules/iam/domain/errors/email-invalido-error';
import { ContrasenaFiltradaError, EmailYaRegistradoError } from '../../../../src/modules/iam/domain/errors/errores-iam';
import { EVENTOS_IAM } from '../../../../src/modules/iam/domain/events/eventos-iam';
import { crearEntorno } from '../dobles';

/**
 * Nivel 1 — registrar-cuenta.use-case.ts (RF-001): crea la cuenta pendiente con la contraseña cifrada y envía el enlace.
 * Clases inválidas: correo mal escrito · contraseña corta · correo repetido · contraseña filtrada.
 */
function preparar() {
  const e = crearEntorno();
  const caso = new RegistrarCuentaUseCase(e.cuentas, e.verificaciones, e.hash, e.filtradas, e.tokens, e.correo, e.bus, 'https://lecto.test', e.generarId, e.reloj.ahora);
  return { e, caso };
}
const datos = { nombre: 'Rosa Quispe', email: 'Rosa@LectoAventura.test', contrasena: 'Lectura-Segura-2026', rol: 'FAMILIAR' as const };

describe('[IAM][Core][Fast] RegistrarCuenta (RF-001)', () => {
  it('crea la cuenta pendiente, con el correo normalizado y la contraseña cifrada', async () => {
    const { e, caso } = preparar();
    const r = await caso.ejecutar(datos);
    expect(r.estado).toBe('PENDIENTE_VERIFICACION');
    const cuenta = await e.cuentas.buscarPorId(r.cuentaId);
    expect(cuenta!.email.value).toBe('rosa@lectoaventura.test');
    expect(cuenta!.hashContrasena).toBe('hash:Lectura-Segura-2026');
    expect(e.correo.enviados[0]!.para).toBe('rosa@lectoaventura.test');
    expect(e.bus.publicados[0]).toMatchObject({ nombreEvento: EVENTOS_IAM.CUENTA_CREADA });
  });

  it('no deja registrar dos veces el mismo correo (aunque cambien mayúsculas)', async () => {
    const { caso } = preparar();
    await caso.ejecutar(datos);
    await expect(caso.ejecutar({ ...datos, email: 'ROSA@lectoaventura.TEST' })).rejects.toBeInstanceOf(EmailYaRegistradoError);
  });

  it('rechaza una contraseña filtrada o muy común', async () => {
    const { e, caso } = preparar();
    await expect(caso.ejecutar({ ...datos, contrasena: 'contrasena-filtrada' })).rejects.toBeInstanceOf(ContrasenaFiltradaError);
    expect(e.cuentas.filas.size).toBe(0);
  });

  it('valida el correo y la longitud de la contraseña antes de guardar nada', async () => {
    const { e, caso } = preparar();
    await expect(caso.ejecutar({ ...datos, email: 'rosa@' })).rejects.toBeInstanceOf(EmailInvalidoError);
    await expect(caso.ejecutar({ ...datos, contrasena: 'corta' })).rejects.toBeInstanceOf(ContrasenaInvalidaError);
    expect(e.cuentas.filas.size).toBe(0);
    expect(e.correo.enviados).toHaveLength(0);
  });
});
