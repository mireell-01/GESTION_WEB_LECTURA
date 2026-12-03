import { afterEach, describe, expect, it, vi } from 'vitest';

import { CASOS_USO_IAM } from '../../../../src/modules/iam/application/casos-uso-iam';
import { crearCasosUsoIam } from '../../../../src/modules/iam/infrastructure/iam.providers';
import { BusEventos, PrismaService, RecolectorDatosEstudiante, ResolutorContextoAula } from '../../../../src/modules/shared-kernel/public-api';

/**
 * Nivel 1 — casos-uso-iam.ts: el catálogo de casos de uso que reciben los controladores de IAM. Si alguien agrega o
 * quita uno, esta prueba lo hace visible. La bandeja de correos y el Google de prueba solo existen en desarrollo.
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

describe('[IAM][Menor][Fast] Catálogo de casos de uso de IAM', () => {
  it('se inyecta con un símbolo propio (no choca con otros módulos)', () => {
    expect(typeof CASOS_USO_IAM).toBe('symbol');
    expect(CASOS_USO_IAM.description).toBe('CASOS_USO_IAM');
  });

  it('el ensamblado entrega exactamente los casos de uso del catálogo', () => {
    entorno();
    expect(Object.keys(crear()).sort()).toEqual([
      'actualizarPerfil', 'autenticarAdulto', 'autenticarEstudiante', 'bandejaDesarrollo', 'cerrarSesion', 'configurarMfa', 'consentimientos',
      'contextoIngreso', 'crearPerfil', 'descargarExportacion', 'facade', 'googleSimulado', 'ingresoGoogle', 'iniciarMfa', 'listarPerfiles',
      'obtenerUsuarioActual', 'recuperarContrasena', 'reenviarVerificacion', 'registrarConsentimiento', 'registrarCuenta', 'renovarSesion',
      'restablecerContrasena', 'restablecerPin', 'solicitarEliminacion', 'solicitarExportacion', 'validarAcceso', 'verificarCorreo',
      'vincularDispositivo', 'vincularFamiliar',
    ]);
  });

  it('en desarrollo la bandeja de correos empieza vacía y el Google de prueba arma la vuelta a la web local', () => {
    entorno();
    const casos = crear();
    expect(casos.bandejaDesarrollo?.correos()).toEqual([]);
    expect(() => casos.googleSimulado?.autorizar({})).toThrow(/desconocidos/);
  });
});
