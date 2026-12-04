import { describe, expect, it } from 'vitest';

import { enviarEnlaceVerificacion } from '../../../../src/modules/iam/application/services/enlaces-verificacion';
import { VerificarCorreoUseCase } from '../../../../src/modules/iam/application/use-cases/verificar-correo.use-case';
import { EnlaceInvalidoError } from '../../../../src/modules/iam/domain/errors/enlace-invalido-error';
import { EVENTOS_IAM } from '../../../../src/modules/iam/domain/events/eventos-iam';
import { crearEntorno, cuentaActiva } from '../dobles';

/**
 * Nivel 1 — verificar-correo.use-case.ts (RF-002). Caja blanca por estado del enlace:
 * inexistente · reemplazado · vencido (24 h) · usado con cuenta activa (abrirlo dos veces) · vigente.
 */
async function preparar(verificada = false) {
  const e = crearEntorno();
  const cuenta = await cuentaActiva(e, { verificada });
  const deps = { verificaciones: e.verificaciones, tokens: e.tokens, correo: e.correo, urlWeb: 'https://lecto.test', generarId: e.generarId };
  const enviar = async () => {
    await enviarEnlaceVerificacion(deps, { id: cuenta.id, nombre: 'Ana', email: cuenta.email.value }, e.reloj.ahora());
    return new URL(e.correo.enviados.at(-1)!.enlace as string).searchParams.get('codigo') as string;
  };
  return { e, cuenta, enviar, caso: new VerificarCorreoUseCase(e.cuentas, e.verificaciones, e.tokens, e.bus, e.reloj.ahora) };
}

const motivo = (p: Promise<unknown>) => p.then(() => null, (err: EnlaceInvalidoError) => err.detalle?.['motivo']);

describe('[IAM][Core][Fast] VerificarCorreo (RF-002)', () => {
  it('con el enlace vigente activa la cuenta y avisa', async () => {
    const { e, cuenta, enviar, caso } = await preparar();
    expect(await caso.ejecutar(await enviar())).toEqual({ ok: true, estado: 'VERIFICADA' });
    expect(cuenta.estaActiva()).toBe(true);
    expect(e.bus.nombres()).toEqual([EVENTOS_IAM.CUENTA_VERIFICADA]);
  });

  it('abrir el mismo enlace dos veces dice "ya verificada", sin error', async () => {
    const { enviar, caso } = await preparar();
    const codigo = await enviar();
    await caso.ejecutar(codigo);
    expect(await caso.ejecutar(codigo)).toEqual({ ok: true, estado: 'YA_VERIFICADA' });
  });

  it('un enlace vigente de una cuenta que ya estaba activa responde "ya verificada"', async () => {
    const { enviar, caso } = await preparar(true);
    expect(await caso.ejecutar(await enviar())).toEqual({ ok: true, estado: 'YA_VERIFICADA' });
  });

  it('el enlace vence a las 24 horas', async () => {
    const { e, enviar, caso } = await preparar();
    const codigo = await enviar();
    e.reloj.avanzarMin(24 * 60 + 1);
    expect(await motivo(caso.ejecutar(codigo))).toBe('VENCIDO');
  });

  it('un enlace anterior reemplazado por uno nuevo ya no sirve', async () => {
    const { e, cuenta, enviar, caso } = await preparar();
    const viejo = await enviar();
    e.reloj.avanzarMin(2);
    await e.verificaciones.reemplazarVigentes(cuenta.id, 'CORREO', e.reloj.ahora());
    await enviar();
    expect(await motivo(caso.ejecutar(viejo))).toBe('REEMPLAZADO');
  });

  it('un código inventado es inválido', async () => {
    const { caso } = await preparar();
    expect(await motivo(caso.ejecutar('inventado'))).toBe('INVALIDO');
  });

  it('si la cuenta del enlace ya no existe, es inválido', async () => {
    const { e, cuenta, enviar, caso } = await preparar();
    const codigo = await enviar();
    e.cuentas.filas.delete(cuenta.id);
    expect(await motivo(caso.ejecutar(codigo))).toBe('INVALIDO');
  });
});
