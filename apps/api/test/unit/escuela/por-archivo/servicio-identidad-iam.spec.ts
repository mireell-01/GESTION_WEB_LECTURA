import { describe, expect, it, vi } from 'vitest';

import { ServicioIdentidadIam } from '../../../../src/modules/escuela/infrastructure/identidad/servicio-identidad-iam';
import { AVATARES, IamFacade } from '../../../../src/modules/iam/public-api';

/**
 * Nivel 1 — servicio-identidad-iam.ts: el adaptador anticorrupción que traduce lo que Escuela pide a la fachada de IAM.
 * Doble: una fachada de IAM espía (vi.fn) para ver qué recibe y qué devuelve.
 */
function iamEspia() {
  return {
    registrarConsentimientoInstitucional: vi.fn(async () => undefined),
    crearPerfilEnAula: vi.fn(async () => ({ id: 'p-1', alias: 'Ana', avatar: 'zorro', rangoEdad: 'R2', activo: true, extra: 'no-se-pasa' })),
    resumenEstudiantes: vi.fn(async () => [{ id: 'p-1', alias: 'Ana', avatar: 'zorro', rangoEdad: 'R2', activo: true, bloqueado: true, familiaresVinculados: 1, extra: 'x' }]),
    restablecerPin: vi.fn(async () => undefined),
    validarVinculoFamiliar: vi.fn(async () => undefined),
    vincularFamiliar: vi.fn(async () => undefined),
    cuentaActiva: vi.fn(async () => false),
  };
}

describe('[Escuela][Core][Fast] ServicioIdentidadIam: traducción Escuela ↔ IAM', () => {
  it('el consentimiento institucional se registra como firmado en papel (FISICO)', async () => {
    const iam = iamEspia();
    await new ServicioIdentidadIam(iam as unknown as IamFacade).registrarConsentimientoInstitucional({ docenteId: 'd', aulaId: 'a', otorganteNombre: 'Dir. Ruiz' });
    expect(iam.registrarConsentimientoInstitucional).toHaveBeenCalledWith({ docenteId: 'd', aulaId: 'a', otorganteNombre: 'Dir. Ruiz', medio: 'FISICO' });
  });

  it('un perfil recién creado nunca está bloqueado y solo pasa los datos que Escuela conoce', async () => {
    const servicio = new ServicioIdentidadIam(iamEspia() as unknown as IamFacade);
    const p = await servicio.crearPerfilEnAula({ docenteId: 'd', aulaId: 'a', alias: 'Ana', anioNacimiento: 2018, mesNacimiento: 5, avatar: 'zorro', pin: '2580' });
    expect(p).toEqual({ id: 'p-1', alias: 'Ana', avatar: 'zorro', rangoEdad: 'R2', activo: true, bloqueado: false });
  });

  it('el resumen de estudiantes conserva bloqueo y familiares vinculados', async () => {
    const [e] = await new ServicioIdentidadIam(iamEspia() as unknown as IamFacade).estudiantes(['p-1']);
    expect(e).toEqual({ id: 'p-1', alias: 'Ana', avatar: 'zorro', rangoEdad: 'R2', activo: true, bloqueado: true, familiaresVinculados: 1 });
  });

  it('PIN, vínculos y estado de cuenta se delegan tal cual; los avatares son los de IAM', async () => {
    const iam = iamEspia();
    const servicio = new ServicioIdentidadIam(iam as unknown as IamFacade);
    await servicio.restablecerPin({ responsableId: 'd', perfilId: 'p-1', pinNuevo: '3691' });
    await servicio.validarVinculoFamiliar({ perfilId: 'p-1', cuentaFamiliarId: 'f' });
    await servicio.vincularFamiliar({ perfilId: 'p-1', cuentaFamiliarId: 'f' });
    expect(iam.restablecerPin).toHaveBeenCalledWith({ responsableId: 'd', perfilId: 'p-1', pinNuevo: '3691' });
    expect(iam.validarVinculoFamiliar).toHaveBeenCalledWith({ perfilId: 'p-1', cuentaFamiliarId: 'f' });
    expect(iam.vincularFamiliar).toHaveBeenCalledOnce();
    expect(await servicio.cuentaActiva('d')).toBe(false);
    expect(servicio.avatares()).toBe(AVATARES);
  });
});
