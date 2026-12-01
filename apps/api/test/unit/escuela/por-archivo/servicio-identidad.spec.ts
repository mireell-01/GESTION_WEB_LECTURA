import { describe, expect, it } from 'vitest';

import { ErrorDeNegocio } from '../../../../src/modules/shared-kernel/public-api';
import { IdentidadFalsa } from '../dobles';

/**
 * Nivel 1 — ports/servicio-identidad.ts: contrato del puerto anticorrupción hacia IAM, verificado sobre el doble que
 * usan las pruebas de Escuela (el adaptador real se prueba en servicio-identidad-iam.spec.ts).
 */
describe('[Escuela][Menor][Fast] Contrato de ServicioIdentidad (doble de IAM)', () => {
  it('crea un perfil y luego lo devuelve en estudiantes(), ignorando ids desconocidos', async () => {
    const iam = new IdentidadFalsa();
    const p = await iam.crearPerfilEnAula({ alias: ' Ana ', avatar: 'zorro', pin: '2580', anioNacimiento: 2018 });
    expect(p).toMatchObject({ alias: 'Ana', avatar: 'zorro', activo: true });
    expect((await iam.estudiantes([p.id, 'no-existe'])).map((e) => e.id)).toEqual([p.id]);
  });

  it('validar un vínculo no guarda nada; vincular sí, y se refleja en familiaresVinculados', async () => {
    const iam = new IdentidadFalsa();
    const p = await iam.crearPerfilEnAula({ alias: 'Ana', avatar: 'zorro', pin: '2580', anioNacimiento: 2018 });
    await iam.validarVinculoFamiliar();
    expect((await iam.estudiantes([p.id]))[0]?.familiaresVinculados).toBe(0);
    await iam.vincularFamiliar({ perfilId: p.id, cuentaFamiliarId: 'f' });
    expect((await iam.estudiantes([p.id]))[0]?.familiaresVinculados).toBe(1);
  });

  it('si IAM rechaza el vínculo, validar y vincular lanzan el error de negocio', async () => {
    const iam = new IdentidadFalsa();
    iam.errorAlVincular = new ErrorDeNegocio('Familia completa', 'CONFLICTO');
    await expect(iam.validarVinculoFamiliar()).rejects.toThrow('Familia completa');
    await expect(iam.vincularFamiliar({ perfilId: 'p', cuentaFamiliarId: 'f' })).rejects.toThrow('Familia completa');
  });

  it('una cuenta suspendida no está activa; el PIN restablecido queda guardado; hay avatares', async () => {
    const iam = new IdentidadFalsa();
    iam.suspendidas.add('doc');
    expect(await iam.cuentaActiva('doc')).toBe(false);
    expect(await iam.cuentaActiva('otra')).toBe(true);
    const p = await iam.crearPerfilEnAula({ alias: 'Ana', avatar: 'zorro', pin: '2580', anioNacimiento: 2018 });
    await iam.restablecerPin({ perfilId: p.id, pinNuevo: '3691' });
    expect(iam.perfiles.get(p.id)?.pin).toBe('3691');
    expect(iam.avatares().length).toBeGreaterThan(0);
  });
});
