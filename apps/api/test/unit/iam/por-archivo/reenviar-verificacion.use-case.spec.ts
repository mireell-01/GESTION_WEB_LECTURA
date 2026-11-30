import { describe, expect, it } from 'vitest';

import { ReenviarVerificacionUseCase } from '../../../../src/modules/iam/application/use-cases/reenviar-verificacion.use-case';
import { EVENTOS_IAM } from '../../../../src/modules/iam/domain/events/eventos-iam';
import { crearEntorno, cuentaActiva } from '../dobles';

/**
 * Nivel 1 — reenviar-verificacion.use-case.ts (RF-002): reenvía el enlace con freno anti-abuso
 * (60 s entre envíos y máximo 5 por hora). Caja blanca: sin cuenta · suspendida · ya activa · freno · envío.
 */
function preparar() {
  const e = crearEntorno();
  const caso = new ReenviarVerificacionUseCase(e.cuentas, e.verificaciones, e.tokens, e.correo, e.bus, 'https://lecto.test', e.generarId, e.reloj.ahora);
  return { e, caso };
}
const EMAIL = 'pendiente@lectoaventura.test';

describe('[IAM][Core][Fast] ReenviarVerificacion (RF-002)', () => {
  it('a una cuenta pendiente le envía un enlace nuevo y anula los anteriores', async () => {
    const { e, caso } = preparar();
    await cuentaActiva(e, { email: EMAIL, verificada: false });
    expect(await caso.ejecutar(EMAIL)).toEqual({ ok: true, reintentarEnSeg: 60 });
    e.reloj.avanzarMin(2);
    await caso.ejecutar(EMAIL);

    const enlaces = [...e.verificaciones.filas.values()];
    expect(enlaces).toHaveLength(2);
    expect(enlaces[0]!.reemplazadoEn).toEqual(e.reloj.ahora());
    expect(enlaces[1]!.reemplazadoEn).toBeNull();
    expect(e.bus.nombres()).toEqual([EVENTOS_IAM.VERIFICACION_REENVIADA, EVENTOS_IAM.VERIFICACION_REENVIADA]);
  });

  it('antes de 60 segundos no reenvía (valor límite: 59 s no, 60 s sí)', async () => {
    const { e, caso } = preparar();
    await cuentaActiva(e, { email: EMAIL, verificada: false });
    await caso.ejecutar(EMAIL);
    e.reloj.actual = new Date(e.reloj.actual.getTime() + 59_000);
    await caso.ejecutar(EMAIL);
    expect(e.correo.enviados).toHaveLength(1);
    e.reloj.actual = new Date(e.reloj.actual.getTime() + 1_000);
    await caso.ejecutar(EMAIL);
    expect(e.correo.enviados).toHaveLength(2);
  });

  it('no envía más de 5 enlaces en una hora', async () => {
    const { e, caso } = preparar();
    await cuentaActiva(e, { email: EMAIL, verificada: false });
    for (let i = 0; i < 6; i++) {
      await caso.ejecutar(EMAIL);
      e.reloj.avanzarMin(2);
    }
    expect(e.correo.enviados).toHaveLength(5);
  });

  it('si la cuenta ya está activa, avisa que puede ingresar (sin enlace de verificación)', async () => {
    const { e, caso } = preparar();
    await cuentaActiva(e, { email: EMAIL });
    await caso.ejecutar(EMAIL);
    expect(e.correo.enviados[0]).toMatchObject({ asunto: 'Tu correo ya está verificado en LectoAventura', enlace: 'https://lecto.test/ingresar' });
    expect(e.verificaciones.filas.size).toBe(0);
  });

  it('a un correo desconocido o a una cuenta suspendida no le envía nada, pero responde igual', async () => {
    const { e, caso } = preparar();
    const suspendida = await cuentaActiva(e, { email: 'sus@lectoaventura.test', verificada: false });
    suspendida.suspender();
    expect(await caso.ejecutar('nadie@lectoaventura.test')).toEqual({ ok: true, reintentarEnSeg: 60 });
    expect(await caso.ejecutar('sus@lectoaventura.test')).toEqual({ ok: true, reintentarEnSeg: 60 });
    expect(e.correo.enviados).toHaveLength(0);
  });
});
