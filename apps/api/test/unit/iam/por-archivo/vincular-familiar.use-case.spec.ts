import { describe, expect, it } from 'vitest';

import {
  MAX_FAMILIARES_VINCULADOS,
  VincularFamiliarUseCase,
} from '../../../../src/modules/iam/application/use-cases/vincular-familiar.use-case';
import { LimiteFamiliaresError, LimitePerfilesError, YaVinculadoError } from '../../../../src/modules/iam/domain/errors/errores-iam';
import { NoEncontradoError, ProhibidoError } from '../../../../src/modules/shared-kernel/public-api';
import { crearEntorno, cuentaActiva, perfilEstudiante } from '../dobles';

/**
 * Nivel 1 — vincular-familiar.use-case.ts (RF-019): un familiar más acompaña a un niño.
 * Límites: 2 familiares vinculados por niño y 6 niños por cuenta (propios + vinculados).
 */
async function preparar() {
  const e = crearEntorno();
  const responsable = await cuentaActiva(e, { rol: 'FAMILIAR' });
  const nino = await perfilEstudiante(e, responsable.id, { alias: 'Mateo' });
  const caso = new VincularFamiliarUseCase(e.cuentas, e.perfiles, e.vinculos, e.generarId, e.reloj.ahora);
  const vincular = (cuentaId: string, perfilId = nino.id) => caso.ejecutar({ perfilId, cuentaId, origen: 'INVITACION_DOCENTE' });
  return { e, responsable, nino, caso, vincular };
}

describe('[IAM][Core][Fast] VincularFamiliar (RF-019)', () => {
  it('vincula a un familiar activo y guarda cómo llegó', async () => {
    const { e, nino, vincular } = await preparar();
    const abuela = await cuentaActiva(e, { rol: 'FAMILIAR' });
    expect((await vincular(abuela.id)).alias).toBe('Mateo');
    expect(e.vinculos.filas).toEqual([{ perfilId: nino.id, cuentaId: abuela.id, origen: 'INVITACION_DOCENTE', vinculadoEn: e.reloj.ahora() }]);
  });

  it('máximo 2 familiares vinculados: el tercero se rechaza', async () => {
    const { e, vincular } = await preparar();
    expect(MAX_FAMILIARES_VINCULADOS).toBe(2);
    await vincular((await cuentaActiva(e, { rol: 'FAMILIAR' })).id);
    await vincular((await cuentaActiva(e, { rol: 'FAMILIAR' })).id);
    await expect(vincular((await cuentaActiva(e, { rol: 'FAMILIAR' })).id)).rejects.toBeInstanceOf(LimiteFamiliaresError);
  });

  it('no vincula dos veces al mismo familiar ni al propio responsable', async () => {
    const { e, responsable, vincular } = await preparar();
    const tia = await cuentaActiva(e, { rol: 'FAMILIAR' });
    await vincular(tia.id);
    await expect(vincular(tia.id)).rejects.toBeInstanceOf(YaVinculadoError);
    await expect(vincular(responsable.id)).rejects.toBeInstanceOf(YaVinculadoError);
  });

  it('una cuenta con 6 niños ya no puede acompañar a otro', async () => {
    const { e, vincular } = await preparar();
    const llena = await cuentaActiva(e, { rol: 'FAMILIAR' });
    for (let i = 0; i < 6; i++) await perfilEstudiante(e, llena.id, { alias: `Niño ${'abcdef'[i]}` });
    await expect(vincular(llena.id)).rejects.toBeInstanceOf(LimitePerfilesError);
  });

  it('solo una cuenta familiar activa; el niño debe existir y no estar eliminado', async () => {
    const { e, nino, vincular } = await preparar();
    const docente = await cuentaActiva(e, { rol: 'DOCENTE' });
    const pendiente = await cuentaActiva(e, { rol: 'FAMILIAR', verificada: false });
    await expect(vincular(docente.id)).rejects.toBeInstanceOf(ProhibidoError);
    await expect(vincular(pendiente.id)).rejects.toBeInstanceOf(ProhibidoError);

    const otro = await cuentaActiva(e, { rol: 'FAMILIAR' });
    await expect(vincular(otro.id, 'no-existe')).rejects.toBeInstanceOf(NoEncontradoError);
    nino.anonimizar(e.reloj.ahora());
    await expect(vincular(otro.id)).rejects.toBeInstanceOf(NoEncontradoError);
  });
});
