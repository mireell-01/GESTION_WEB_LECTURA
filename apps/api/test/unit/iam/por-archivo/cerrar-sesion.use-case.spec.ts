import { describe, expect, it } from 'vitest';

import { CerrarSesionUseCase } from '../../../../src/modules/iam/application/use-cases/cerrar-sesion.use-case';
import { crearEntorno } from '../dobles';

/** Nivel 1 — cerrar-sesion.use-case.ts (RF-010): la sesión queda revocada; si no existe, igual responde bien. */
describe('[IAM][Core][Fast] CerrarSesion (RF-010)', () => {
  it('revoca la sesión abierta', async () => {
    const e = crearEntorno();
    await e.emisor.abrir({ sujetoId: 'c-1', rol: 'DOCENTE', mfa: false });
    const [sesion] = [...e.sesiones.filas.values()];
    const r = await new CerrarSesionUseCase(e.sesiones, e.reloj.ahora).ejecutar(sesion!.id);
    expect(r).toEqual({ ok: true });
    expect(sesion!.estaViva(e.reloj.ahora())).toBe(false);
  });

  it('con una sesión que no existe no falla (cerrar dos veces es seguro)', async () => {
    const e = crearEntorno();
    await expect(new CerrarSesionUseCase(e.sesiones, e.reloj.ahora).ejecutar('no-existe')).resolves.toEqual({ ok: true });
  });
});
