import { describe, expect, it } from 'vitest';

import { RecuperarContrasenaUseCase } from '../../../../src/modules/iam/application/use-cases/recuperar-contrasena.use-case';
import { RestablecerContrasenaUseCase } from '../../../../src/modules/iam/application/use-cases/restablecer-contrasena.use-case';
import { EnlaceInvalidoError } from '../../../../src/modules/iam/domain/errors/enlace-invalido-error';
import { ContrasenaFiltradaError } from '../../../../src/modules/iam/domain/errors/errores-iam';
import { ContrasenaInvalidaError } from '../../../../src/modules/iam/domain/errors/contrasena-invalida-error';
import { EVENTOS_IAM } from '../../../../src/modules/iam/domain/events/eventos-iam';
import { crearEntorno, cuentaActiva } from '../dobles';

/**
 * Nivel 1 — restablecer-contrasena.use-case.ts (RF-004): con el enlace vigente cambia la contraseña, activa la cuenta y
 * cierra todas sus sesiones. Valores límite del enlace: minuto 30 sí, minuto 31 no.
 */
async function preparar(verificada = true) {
  const e = crearEntorno();
  const cuenta = await cuentaActiva(e, { email: 'rosa@lectoaventura.test', verificada });
  await new RecuperarContrasenaUseCase(e.cuentas, e.verificaciones, e.tokens, e.correo, 'https://lecto.test', e.generarId, e.reloj.ahora).ejecutar('rosa@lectoaventura.test');
  const codigo = new URL(e.correo.enviados[0]!.enlace as string).searchParams.get('codigo') as string;
  const caso = new RestablecerContrasenaUseCase(e.cuentas, e.verificaciones, e.hash, e.filtradas, e.tokens, e.sesiones, e.bus, e.reloj.ahora);
  return { e, cuenta, codigo, caso };
}

describe('[IAM][Core][Fast] RestablecerContrasena (RF-004)', () => {
  it('cambia la contraseña, cierra las sesiones abiertas y avisa a la auditoría', async () => {
    const { e, cuenta, codigo, caso } = await preparar();
    await e.emisor.abrir({ sujetoId: cuenta.id, rol: 'FAMILIAR', mfa: false });
    await caso.ejecutar({ codigo, contrasenaNueva: 'Otra-Clave-Segura-2026' });
    expect(cuenta.hashContrasena).toBe('hash:Otra-Clave-Segura-2026');
    expect([...e.sesiones.filas.values()].every((s) => s.revocadaEn)).toBe(true);
    expect(e.bus.nombres()).toContain(EVENTOS_IAM.CONTRASENA_RESTABLECIDA);
  });

  it('el enlace sirve una sola vez', async () => {
    const { codigo, caso } = await preparar();
    await caso.ejecutar({ codigo, contrasenaNueva: 'Otra-Clave-Segura-2026' });
    await expect(caso.ejecutar({ codigo, contrasenaNueva: 'Tercera-Clave-2026' })).rejects.toBeInstanceOf(EnlaceInvalidoError);
  });

  it('vale 30 minutos: en el minuto 30 funciona; en el 31, no', async () => {
    const a = await preparar();
    a.e.reloj.avanzarMin(30);
    await expect(a.caso.ejecutar({ codigo: a.codigo, contrasenaNueva: 'Otra-Clave-Segura-2026' })).resolves.toEqual({ ok: true });
    const b = await preparar();
    b.e.reloj.avanzarMin(31);
    await expect(b.caso.ejecutar({ codigo: b.codigo, contrasenaNueva: 'Otra-Clave-Segura-2026' })).rejects.toBeInstanceOf(EnlaceInvalidoError);
  });

  it('quien abre el enlace demuestra que controla el correo: una cuenta pendiente queda activa', async () => {
    const { cuenta, codigo, caso } = await preparar(false);
    await caso.ejecutar({ codigo, contrasenaNueva: 'Otra-Clave-Segura-2026' });
    expect(cuenta.estaActiva()).toBe(true);
  });

  it('rechaza un código inventado, una contraseña corta o una filtrada, sin gastar el enlace', async () => {
    const { codigo, caso } = await preparar();
    await expect(caso.ejecutar({ codigo: 'inventado', contrasenaNueva: 'Otra-Clave-Segura-2026' })).rejects.toBeInstanceOf(EnlaceInvalidoError);
    await expect(caso.ejecutar({ codigo, contrasenaNueva: 'corta' })).rejects.toBeInstanceOf(ContrasenaInvalidaError);
    await expect(caso.ejecutar({ codigo, contrasenaNueva: 'contrasena-filtrada' })).rejects.toBeInstanceOf(ContrasenaFiltradaError);
    await expect(caso.ejecutar({ codigo, contrasenaNueva: 'Otra-Clave-Segura-2026' })).resolves.toEqual({ ok: true });
  });
});
