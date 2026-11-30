import { describe, expect, it } from 'vitest';

import { DescargarExportacionUseCase } from '../../../../src/modules/iam/application/use-cases/descargar-exportacion.use-case';
import { SolicitarExportacionUseCase } from '../../../../src/modules/iam/application/use-cases/solicitar-exportacion.use-case';
import { EnlaceDescargaInvalidoError } from '../../../../src/modules/iam/domain/errors/errores-iam';
import { crearEntorno, cuentaActiva, perfilEstudiante } from '../dobles';

/**
 * Nivel 1 — descargar-exportacion.use-case.ts (RF-012): solo con el enlace firmado y antes de 72 horas.
 * Partición: formato desconocido · vencimiento manipulado · firma de otro archivo · vencido · válido.
 */
async function preparar() {
  const e = crearEntorno();
  const cuenta = await cuentaActiva(e);
  const perfil = await perfilEstudiante(e, cuenta.id);
  const solicitud = await new SolicitarExportacionUseCase(e.perfiles, e.consentimientos, e.recolector, e.exportaciones, e.pdf, e.firmador, e.bus, e.generarId, e.reloj.ahora)
    .ejecutar({ cuentaId: cuenta.id, perfilId: perfil.id });
  const parametros = (formato: 'json' | 'pdf') => {
    const url = new URL(solicitud.enlaces[formato], 'https://lecto.test');
    return { id: solicitud.id, formato, expira: url.searchParams.get('expira') as string, firma: url.searchParams.get('firma') as string };
  };
  const caso = new DescargarExportacionUseCase(e.exportaciones, e.firmador, e.reloj.ahora);
  return { e, caso, parametros };
}

describe('[IAM][Core][Fast] DescargarExportacion (RF-012)', () => {
  it('con el enlace correcto entrega el archivo con su tipo y nombre', async () => {
    const { caso, parametros } = await preparar();
    const pdf = await caso.ejecutar(parametros('pdf'));
    expect(pdf.tipoMime).toBe('application/pdf');
    expect(pdf.nombreArchivo).toBe('lectoaventura-datos-2026-10-15.pdf');
    const json = await caso.ejecutar(parametros('json'));
    expect(json.tipoMime).toBe('application/json; charset=utf-8');
  });

  it('un enlace alterado es inválido (403)', async () => {
    const { caso, parametros } = await preparar();
    const p = parametros('pdf');
    for (const alterado of [
      { ...p, formato: 'exe' },
      { ...p, expira: String(Number(p.expira) + 1) },
      { ...p, expira: 'mañana' },
      { ...p, firma: parametros('json').firma },
      { ...p, firma: '' },
    ]) {
      const error = await caso.ejecutar(alterado).catch((err: unknown) => err);
      expect(error).toBeInstanceOf(EnlaceDescargaInvalidoError);
      expect((error as EnlaceDescargaInvalidoError).tipo).toBe('PROHIBIDO');
    }
  });

  it('vale hasta las 72 horas exactas; un instante después, vencido (404)', async () => {
    const { e, caso, parametros } = await preparar();
    e.reloj.avanzarMin(72 * 60);
    await expect(caso.ejecutar(parametros('pdf'))).resolves.toBeTruthy();
    e.reloj.actual = new Date(e.reloj.actual.getTime() + 1);
    const error = await caso.ejecutar(parametros('pdf')).catch((err: unknown) => err);
    expect((error as EnlaceDescargaInvalidoError).tipo).toBe('NO_ENCONTRADO');
  });

  it('si el archivo ya no está guardado, responde vencido', async () => {
    const { e, caso, parametros } = await preparar();
    e.exportaciones.filas.clear();
    await expect(caso.ejecutar(parametros('json'))).rejects.toBeInstanceOf(EnlaceDescargaInvalidoError);
  });
});
