import { afterEach, describe, expect, it, vi } from 'vitest';

import { CASOS_USO_IAM, CasosUsoIam } from '../../../../src/modules/iam/application/casos-uso-iam';
import { IamFacade } from '../../../../src/modules/iam/application/iam.facade';
import { BrevoApiCorreoService, ConsolaCorreoService, SmtpCorreoService } from '../../../../src/modules/iam/infrastructure/correo/correo.services';
import { crearCasosUsoIam, iamProviders } from '../../../../src/modules/iam/infrastructure/iam.providers';
import {
  BUS_EVENTOS,
  BusEventos,
  CONTEXTO_AULA,
  PrismaService,
  RECOLECTOR_DATOS,
  RecolectorDatosEstudiante,
  ResolutorContextoAula,
} from '../../../../src/modules/shared-kernel/public-api';

/**
 * Nivel 1 — iam.providers.ts: el ensamblado de IAM (composition root). Sin un secreto largo no arranca; el correo sale
 * por la API de Brevo si hay clave, si no por SMTP, y solo sin ninguno queda la bandeja de desarrollo; el Google de
 * prueba nunca existe en producción ni con una web pública.
 */
const SECRETO = 'secreto-de-pruebas-con-mas-de-32-caracteres!!';
/** Entorno limpio: sin correo real ni Google, con una web local. */
function entorno(cambios: Record<string, string> = {}) {
  const base = { JWT_SECRET: SECRETO, WEB_ORIGIN: 'http://localhost:3002', NODE_ENV: 'test', BREVO_API_KEY: '', SMTP_HOST: '', GOOGLE_CLIENT_ID: '', GOOGLE_CLIENT_SECRET: '' };
  for (const [k, v] of Object.entries({ ...base, ...cambios })) vi.stubEnv(k, v);
}
const crear = () => crearCasosUsoIam({} as PrismaService, {} as BusEventos, {} as RecolectorDatosEstudiante, {} as ResolutorContextoAula);

afterEach(() => {
  vi.unstubAllEnvs();
});
const correoDe = (casos: CasosUsoIam) => (casos.recuperarContrasena as unknown as { correo: unknown }).correo;
const googleDe = (casos: CasosUsoIam) => (casos.ingresoGoogle as unknown as { proveedor: { modo: string } | null }).proveedor;

describe('[IAM][Core][Fast] Ensamblado del módulo IAM', () => {
  it('sin JWT_SECRET, o con uno de menos de 32 caracteres, no arranca', () => {
    entorno({ JWT_SECRET: '' });
    expect(crear).toThrow(/32 caracteres/);
    entorno({ JWT_SECRET: 'a'.repeat(31) });
    expect(crear).toThrow(/32 caracteres/);
    entorno({ JWT_SECRET: 'a'.repeat(32) });
    expect(crear).not.toThrow();
  });

  it('sin correo configurado: la bandeja de desarrollo, que es la misma que envía', () => {
    entorno();
    const casos = crear();
    expect(correoDe(casos)).toBeInstanceOf(ConsolaCorreoService);
    expect(casos.bandejaDesarrollo).toBe(correoDe(casos));
  });

  it('con SMTP: el correo real y sin bandeja', () => {
    entorno({ SMTP_HOST: 'smtp.ejemplo.test', SMTP_PORT: '2525' });
    const casos = crear();
    expect(correoDe(casos)).toBeInstanceOf(SmtpCorreoService);
    expect(casos.bandejaDesarrollo).toBeNull();
  });

  it('con clave de Brevo: su API, aunque también haya SMTP (en Railway el SMTP está bloqueado)', () => {
    entorno({ BREVO_API_KEY: '  clave-de-prueba  ', SMTP_HOST: 'smtp.ejemplo.test' });
    const casos = crear();
    expect(correoDe(casos)).toBeInstanceOf(BrevoApiCorreoService);
    expect(casos.bandejaDesarrollo).toBeNull();
  });

  it('una clave de Brevo en blanco cuenta como que no hay', () => {
    entorno({ BREVO_API_KEY: '   ' });
    expect(correoDe(crear())).toBeInstanceOf(ConsolaCorreoService);
  });

  it('Google de prueba solo con la web en esta computadora y fuera de producción', () => {
    entorno();
    const local = crear();
    expect(googleDe(local)?.modo).toBe('SIMULADO');
    expect(local.googleSimulado).not.toBeNull();

    entorno({ WEB_ORIGIN: 'https://lectoaventura-production.up.railway.app' });
    const publica = crear();
    expect(googleDe(publica)).toBeNull();
    expect(publica.googleSimulado).toBeNull();

    entorno({ NODE_ENV: 'production' });
    expect(crear().googleSimulado).toBeNull();
  });

  it('con credenciales de Google, el Google de verdad y nunca el de prueba', () => {
    entorno({ GOOGLE_CLIENT_ID: 'cliente.apps.googleusercontent.com', GOOGLE_CLIENT_SECRET: 'secreto' });
    const casos = crear();
    expect(googleDe(casos)?.modo).toBe('GOOGLE');
    expect(casos.googleSimulado).toBeNull();
  });

  it('registra los casos de uso y la fachada en NestJS, y la fachada es la del ensamblado', () => {
    const [casos, fachada] = iamProviders as { provide: unknown; inject: unknown[]; useFactory: (...a: unknown[]) => unknown }[];
    expect(casos?.provide).toBe(CASOS_USO_IAM);
    expect(casos?.useFactory).toBe(crearCasosUsoIam);
    expect(casos?.inject).toEqual([PrismaService, BUS_EVENTOS, RECOLECTOR_DATOS, CONTEXTO_AULA]);
    expect(fachada?.provide).toBe(IamFacade);
    expect(fachada?.inject).toEqual([CASOS_USO_IAM]);
    const facade = {} as IamFacade;
    expect(fachada?.useFactory({ facade })).toBe(facade);
  });
});
