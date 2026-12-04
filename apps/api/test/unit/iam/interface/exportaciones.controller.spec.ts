import { NotFoundException, RequestMethod, StreamableFile } from '@nestjs/common';
import { HTTP_CODE_METADATA, METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import type { Response } from 'express';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { CasosUsoIam } from '../../../../src/modules/iam/application/casos-uso-iam';
import { DesarrolloController, ExportacionesController } from '../../../../src/modules/iam/interface/http/exportaciones.controller';
import { ES_PUBLICO, LIMITE_TASA, PERMITE_SIN_MFA, ReglaLimiteTasa, ROLES_PERMITIDOS } from '../../../../src/modules/shared-kernel/public-api';

/**
 * Nivel 1 — exportaciones.controller.ts: la descarga de la exportación de datos (RF-012). El enlace firmado es la
 * credencial (por eso es pública); el archivo se descarga como adjunto y nunca queda en cachés. La bandeja de correos
 * de desarrollo no existe en producción ni con correo real configurado.
 */
const ruta = (clase: object, metodo: string) => {
  const fn = (clase as { prototype: Record<string, unknown> }).prototype[metodo] as object;
  return {
    verbo: RequestMethod[Reflect.getMetadata(METHOD_METADATA, fn) as number],
    path: Reflect.getMetadata(PATH_METADATA, fn) as string,
    codigo: Reflect.getMetadata(HTTP_CODE_METADATA, fn) as number | undefined,
    publico: Reflect.getMetadata(ES_PUBLICO, fn) === true,
    sinMfa: Reflect.getMetadata(PERMITE_SIN_MFA, fn) === true,
    roles: Reflect.getMetadata(ROLES_PERMITIDOS, fn) as string[] | undefined,
    limites: Reflect.getMetadata(LIMITE_TASA, fn) as ReglaLimiteTasa[] | undefined,
  };
};
const res = () => ({ cookie: vi.fn(), clearCookie: vi.fn(), setHeader: vi.fn() });

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('[IAM][Core][Fast] ExportacionesController (RF-012)', () => {
  it('GET :id/:formato es pública: la firma del enlace es la credencial', () => {
    expect(ruta(ExportacionesController, 'descargar')).toMatchObject({ verbo: 'GET', path: ':id/:formato', publico: true });
  });

  it('pasa id, formato, vencimiento y firma; responde como adjunto, con su tipo y sin caché', async () => {
    const descargar = vi.fn(async () => ({ contenido: Buffer.from('%PDF-1'), tipoMime: 'application/pdf', nombreArchivo: 'datos-lucia.pdf' }));
    const ctrl = new ExportacionesController({ descargarExportacion: { ejecutar: descargar } } as unknown as CasosUsoIam);
    const r = res();
    const archivo = await ctrl.descargar('exp-1', 'pdf', '1760000000000', 'firma-1', r as unknown as Response);
    expect(descargar).toHaveBeenCalledWith({ id: 'exp-1', formato: 'pdf', expira: '1760000000000', firma: 'firma-1' });
    expect(r.setHeader.mock.calls).toEqual([
      ['Content-Type', 'application/pdf'],
      ['Content-Disposition', 'attachment; filename="datos-lucia.pdf"'],
      ['Cache-Control', 'no-store'],
    ]);
    expect(archivo).toBeInstanceOf(StreamableFile);
  });

  it('si el enlace no vale, no pone cabeceras: deja pasar el error del caso de uso', async () => {
    const ctrl = new ExportacionesController({ descargarExportacion: { ejecutar: vi.fn(async () => { throw new Error('Enlace vencido'); }) } } as unknown as CasosUsoIam);
    const r = res();
    await expect(ctrl.descargar('exp-1', 'pdf', '1', 'mala', r as unknown as Response)).rejects.toThrow('Enlace vencido');
    expect(r.setHeader).not.toHaveBeenCalled();
  });
});

describe('[IAM][Core][Fast] DesarrolloController: bandeja de correos solo en desarrollo', () => {
  const correos = [{ para: 'ana@x.pe', asunto: 'Verifica tu correo', texto: 'Hola', enviadoEn: '2026-10-15T15:00:00Z' }];

  it('GET dev/correos es pública', () => {
    expect(ruta(DesarrolloController, 'correos')).toMatchObject({ verbo: 'GET', path: 'correos', publico: true });
  });

  it('en desarrollo y sin correo real, muestra los correos retenidos', () => {
    vi.stubEnv('NODE_ENV', 'development');
    const ctrl = new DesarrolloController({ bandejaDesarrollo: { correos: () => correos } } as unknown as CasosUsoIam);
    expect(ctrl.correos()).toEqual(correos);
  });

  it('con correo real (sin bandeja) o en producción, la ruta no existe (404)', () => {
    vi.stubEnv('NODE_ENV', 'development');
    expect(() => new DesarrolloController({ bandejaDesarrollo: null } as unknown as CasosUsoIam).correos()).toThrow(NotFoundException);
    vi.stubEnv('NODE_ENV', 'production');
    expect(() => new DesarrolloController({ bandejaDesarrollo: { correos: () => correos } } as unknown as CasosUsoIam).correos()).toThrow(NotFoundException);
  });
});
