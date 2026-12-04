import { describe, expect, it } from 'vitest';

import { RegistrarConsentimientoUseCase } from '../../../../src/modules/iam/application/use-cases/registrar-consentimiento.use-case';
import { Consentimiento } from '../../../../src/modules/iam/domain/entities/consentimiento';
import { EVENTOS_IAM } from '../../../../src/modules/iam/domain/events/eventos-iam';
import { ProhibidoError } from '../../../../src/modules/shared-kernel/public-api';
import { crearEntorno, cuentaActiva } from '../dobles';

/**
 * Nivel 1 — registrar-consentimiento.use-case.ts (RN-01, RF-005): solo un familiar da el parental y solo una docente el
 * institucional de su aula; si ya hay uno vigente con la política actual, no se duplica; si era de otra versión, se
 * reemplaza.
 */
function preparar() {
  const e = crearEntorno();
  const caso = new RegistrarConsentimientoUseCase(e.cuentas, e.consentimientos, e.bus, e.generarId, e.reloj.ahora);
  return { e, caso };
}

describe('[IAM][Core][Fast] RegistrarConsentimiento (RN-01)', () => {
  it('un familiar activo registra el parental con la versión vigente de la política', async () => {
    const { e, caso } = preparar();
    const familia = await cuentaActiva(e, { rol: 'FAMILIAR' });
    const r = await caso.ejecutar({ cuentaResponsableId: familia.id, tipo: 'PARENTAL', otorganteNombre: 'Rosa Quispe', medio: 'DIGITAL' });
    expect(r.versionPolitica).toBe('2026-09');
    expect(r.otorgadoEn).toBe(e.reloj.ahora().toISOString());
    expect(e.bus.nombres()).toEqual([EVENTOS_IAM.CONSENTIMIENTO_OTORGADO]);
  });

  it('una docente registra el institucional de su aula', async () => {
    const { e, caso } = preparar();
    const docente = await cuentaActiva(e, { rol: 'DOCENTE' });
    await caso.ejecutar({ cuentaResponsableId: docente.id, tipo: 'INSTITUCIONAL', aulaId: 'a-1', otorganteNombre: 'Dir. Ruiz', medio: 'FISICO' });
    expect((await e.consentimientos.buscarInstitucionalVigente(docente.id, 'a-1'))?.medio).toBe('FISICO');
  });

  it.each([
    ['una docente pide el parental', 'DOCENTE', 'PARENTAL'],
    ['un familiar pide el institucional', 'FAMILIAR', 'INSTITUCIONAL'],
  ] as const)('rechaza cuando %s', async (_caso, rol, tipo) => {
    const { e, caso } = preparar();
    const cuenta = await cuentaActiva(e, { rol });
    await expect(caso.ejecutar({ cuentaResponsableId: cuenta.id, tipo, aulaId: 'a-1', otorganteNombre: 'Rosa Quispe', medio: 'DIGITAL' })).rejects.toBeInstanceOf(ProhibidoError);
  });

  it('rechaza una cuenta sin verificar o inexistente', async () => {
    const { e, caso } = preparar();
    const pendiente = await cuentaActiva(e, { rol: 'FAMILIAR', verificada: false });
    for (const id of [pendiente.id, 'nadie']) {
      await expect(caso.ejecutar({ cuentaResponsableId: id, tipo: 'PARENTAL', otorganteNombre: 'Rosa Quispe', medio: 'DIGITAL' })).rejects.toBeInstanceOf(ProhibidoError);
    }
  });

  it('si ya existe uno vigente con la política actual, devuelve ese y no crea otro', async () => {
    const { e, caso } = preparar();
    const familia = await cuentaActiva(e, { rol: 'FAMILIAR' });
    const primero = await caso.ejecutar({ cuentaResponsableId: familia.id, tipo: 'PARENTAL', otorganteNombre: 'Rosa Quispe', medio: 'DIGITAL' });
    const segundo = await caso.ejecutar({ cuentaResponsableId: familia.id, tipo: 'PARENTAL', otorganteNombre: 'Rosa Quispe', medio: 'DIGITAL' });
    expect(segundo.id).toBe(primero.id);
    expect(e.consentimientos.filas.size).toBe(1);
    expect(e.bus.publicados).toHaveLength(1);
  });

  it('si el vigente era de una política anterior, lo revoca y registra uno nuevo', async () => {
    const { e, caso } = preparar();
    const familia = await cuentaActiva(e, { rol: 'FAMILIAR' });
    const viejo = Consentimiento.otorgar({
      id: 'viejo', cuentaResponsableId: familia.id, tipo: 'PARENTAL', versionPolitica: '2025-01',
      otorganteNombre: 'Rosa Quispe', medio: 'DIGITAL', ahora: e.reloj.ahora(),
    });
    await e.consentimientos.guardar(viejo);
    const nuevo = await caso.ejecutar({ cuentaResponsableId: familia.id, tipo: 'PARENTAL', otorganteNombre: 'Rosa Quispe', medio: 'DIGITAL' });
    expect(nuevo.id).not.toBe('viejo');
    expect(viejo.vigente).toBe(false);
  });
});
