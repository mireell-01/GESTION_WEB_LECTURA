import { describe, expect, it } from 'vitest';

import { RecuperarContrasenaUseCase } from '../../../../src/modules/iam/application/use-cases/recuperar-contrasena.use-case';
import { crearEntorno, cuentaActiva } from '../dobles';

/**
 * Nivel 1 — recuperar-contrasena.use-case.ts (RF-004): envía un enlace de 30 minutos.
 * Siempre responde lo mismo (exista o no la cuenta) para no revelar qué correos están registrados.
 */
function preparar() {
  const e = crearEntorno();
  const caso = new RecuperarContrasenaUseCase(e.cuentas, e.verificaciones, e.tokens, e.correo, 'https://lecto.test', e.generarId, e.reloj.ahora);
  return { e, caso };
}

describe('[IAM][Core][Fast] RecuperarContrasena (RF-004)', () => {
  it('con una cuenta existente envía el enlace de recuperación y guarda solo su huella', async () => {
    const { e, caso } = preparar();
    await cuentaActiva(e, { email: 'rosa@lectoaventura.test' });
    expect(await caso.ejecutar('  ROSA@lectoaventura.test ')).toEqual({ ok: true });

    const [correo] = e.correo.enviados;
    const codigo = new URL(correo!.enlace as string).searchParams.get('codigo');
    const [v] = [...e.verificaciones.filas.values()];
    expect(correo!.enlace).toMatch(/^https:\/\/lecto\.test\/restablecer\?codigo=/);
    expect(correo!.texto).toMatch(/30 minutos/);
    expect(v!.tipo).toBe('RECUPERACION_CONTRASENA');
    expect(v!.codigo.value).toBe(`huella(${codigo})`);
  });

  it('con un correo que no existe responde igual y no envía nada', async () => {
    const { e, caso } = preparar();
    expect(await caso.ejecutar('nadie@lectoaventura.test')).toEqual({ ok: true });
    expect(e.correo.enviados).toHaveLength(0);
  });

  it('a una cuenta suspendida no le envía enlace', async () => {
    const { e, caso } = preparar();
    const cuenta = await cuentaActiva(e, { email: 'sus@lectoaventura.test' });
    cuenta.suspender();
    expect(await caso.ejecutar('sus@lectoaventura.test')).toEqual({ ok: true });
    expect(e.correo.enviados).toHaveLength(0);
  });
});
