import { describe, expect, it } from 'vitest';

import {
  SolicitarExportacionUseCase,
  textoFirmado,
} from '../../../../src/modules/iam/application/use-cases/solicitar-exportacion.use-case';
import { EVENTOS_IAM } from '../../../../src/modules/iam/domain/events/eventos-iam';
import { NoEncontradoError } from '../../../../src/modules/shared-kernel/public-api';
import { consentimientoParental, crearEntorno, cuentaActiva, perfilEstudiante } from '../dobles';

/**
 * Nivel 1 — solicitar-exportacion.use-case.ts (RF-012, derecho de acceso de la Ley 29733): arma los datos del niño en
 * JSON y PDF y entrega enlaces firmados que vencen en 72 horas. Dobles: almacén, PDF, recolector y firmador.
 */
async function preparar() {
  const e = crearEntorno();
  const cuenta = await cuentaActiva(e);
  const consentimiento = await consentimientoParental(e, cuenta.id);
  const perfil = await perfilEstudiante(e, cuenta.id, { consentimientoId: consentimiento.id });
  const caso = new SolicitarExportacionUseCase(e.perfiles, e.consentimientos, e.recolector, e.exportaciones, e.pdf, e.firmador, e.bus, e.generarId, e.reloj.ahora);
  return { e, cuenta, perfil, caso };
}

describe('[IAM][Core][Fast] SolicitarExportacion (RF-012)', () => {
  it('textoFirmado une id, formato y vencimiento', () => {
    expect(textoFirmado('x1', 'pdf', 123)).toBe('x1.pdf.123');
  });

  it('guarda JSON y PDF con perfil, consentimiento y progreso, sin el estado de bloqueo', async () => {
    const { e, cuenta, perfil, caso } = await preparar();
    const r = await caso.ejecutar({ cuentaId: cuenta.id, perfilId: perfil.id });

    const json = JSON.parse((await e.exportaciones.archivo(r.id, 'json'))!.toString('utf8'));
    expect(json.aviso).toMatch(/Ley N\.º 29733/);
    expect(json.perfil.alias).toBe('Lucía');
    expect(json.perfil).not.toHaveProperty('bloqueadoHasta');
    expect(json.consentimiento).toMatchObject({ tipo: 'PARENTAL', otorgante: 'Ana Ríos', versionPolitica: '2026-09' });
    expect(json.progreso).toEqual({ lecturas: 3 });
    expect((await e.exportaciones.archivo(r.id, 'pdf'))!.toString()).toBe('%PDF-falso');
    expect(e.bus.publicados[0]).toMatchObject({ nombreEvento: EVENTOS_IAM.DATOS_EXPORTADOS });
  });

  it('los enlaces vencen a las 72 horas y llevan una firma válida', async () => {
    const { e, cuenta, perfil, caso } = await preparar();
    const r = await caso.ejecutar({ cuentaId: cuenta.id, perfilId: perfil.id });
    const expira = e.reloj.ahora().getTime() + 72 * 3_600_000;
    expect(r.expiraEn).toBe(new Date(expira).toISOString());
    for (const formato of ['json', 'pdf'] as const) {
      const url = new URL(r.enlaces[formato], 'https://lecto.test');
      expect(url.pathname).toBe(`/api/v1/exportaciones/${r.id}/${formato}`);
      expect(url.searchParams.get('expira')).toBe(String(expira));
      expect(e.firmador.verificar(textoFirmado(r.id, formato, expira), url.searchParams.get('firma') as string)).toBe(true);
    }
  });

  it('sin consentimiento registrado exporta igual, con consentimiento nulo', async () => {
    const e = crearEntorno();
    const cuenta = await cuentaActiva(e);
    const perfil = await perfilEstudiante(e, cuenta.id, { consentimientoId: 'no-existe' });
    const caso = new SolicitarExportacionUseCase(e.perfiles, e.consentimientos, e.recolector, e.exportaciones, e.pdf, e.firmador, e.bus, e.generarId, e.reloj.ahora);
    const r = await caso.ejecutar({ cuentaId: cuenta.id, perfilId: perfil.id });
    expect(JSON.parse((await e.exportaciones.archivo(r.id, 'json'))!.toString()).consentimiento).toBeNull();
  });

  it('otra familia no puede exportar los datos del niño', async () => {
    const { e, perfil, caso } = await preparar();
    const otra = await cuentaActiva(e);
    await expect(caso.ejecutar({ cuentaId: otra.id, perfilId: perfil.id })).rejects.toBeInstanceOf(NoEncontradoError);
  });
});
