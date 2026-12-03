import { Provider } from '@nestjs/common';

import {
  BUS_EVENTOS,
  BusEventos,
  CONTEXTO_AULA,
  PrismaService,
  RECOLECTOR_DATOS,
  RecolectorDatosEstudiante,
  ResolutorContextoAula,
  uuidV7,
} from '../../shared-kernel/public-api';
import { CASOS_USO_IAM, CasosUsoIam } from '../application/casos-uso-iam';
import { IamFacade } from '../application/iam.facade';
import { EmisorSesiones } from '../application/services/emisor-sesiones';
import { ActualizarPerfilUseCase } from '../application/use-cases/actualizar-perfil.use-case';
import { AdministrarDocentesUseCase } from '../application/use-cases/administrar-docentes.use-case';
import { AutenticarAdultoUseCase } from '../application/use-cases/autenticar-adulto.use-case';
import { AutenticarEstudianteUseCase } from '../application/use-cases/autenticar-estudiante.use-case';
import { CerrarSesionUseCase } from '../application/use-cases/cerrar-sesion.use-case';
import { ConfigurarMfaUseCase } from '../application/use-cases/configurar-mfa.use-case';
import { CrearPerfilEstudianteUseCase } from '../application/use-cases/crear-perfil-estudiante.use-case';
import { ContextoIngresoUseCase } from '../application/use-cases/contexto-ingreso.use-case';
import { DescargarExportacionUseCase } from '../application/use-cases/descargar-exportacion.use-case';
import { SolicitarExportacionUseCase } from '../application/use-cases/solicitar-exportacion.use-case';
import { IngresoGoogleUseCase } from '../application/use-cases/ingreso-google.use-case';
import { IniciarMfaUseCase } from '../application/use-cases/iniciar-mfa.use-case';
import { ListarPerfilesUseCase } from '../application/use-cases/listar-perfiles.use-case';
import { ObtenerUsuarioActualUseCase } from '../application/use-cases/obtener-usuario-actual.use-case';
import { RecuperarContrasenaUseCase } from '../application/use-cases/recuperar-contrasena.use-case';
import { ReenviarVerificacionUseCase } from '../application/use-cases/reenviar-verificacion.use-case';
import { RegistrarConsentimientoUseCase } from '../application/use-cases/registrar-consentimiento.use-case';
import { RegistrarCuentaUseCase } from '../application/use-cases/registrar-cuenta.use-case';
import { RenovarSesionUseCase } from '../application/use-cases/renovar-sesion.use-case';
import { RestablecerContrasenaUseCase } from '../application/use-cases/restablecer-contrasena.use-case';
import { RestablecerPinUseCase } from '../application/use-cases/restablecer-pin.use-case';
import { SolicitarEliminacionUseCase } from '../application/use-cases/solicitar-eliminacion.use-case';
import { ValidarAccesoUseCase } from '../application/use-cases/validar-acceso.use-case';
import { VerificarCorreoUseCase } from '../application/use-cases/verificar-correo.use-case';
import { VincularDispositivoUseCase } from '../application/use-cases/vincular-dispositivo.use-case';
import { VincularFamiliarUseCase } from '../application/use-cases/vincular-familiar.use-case';
import { BrevoApiCorreoService, ConsolaCorreoService, SmtpCorreoService } from './correo/correo.services';
import { Argon2HashService } from './crypto/argon2-hash.service';
import { HmacFirmador } from './crypto/hmac-firmador';
import { JwtTokenService } from './crypto/jwt-token.service';
import { OtplibTotpService } from './crypto/otplib-totp.service';
import { EMISOR_SIMULADO, GoogleSimulado } from './google/google-simulado';
import { EXTREMOS_GOOGLE, OidcGoogle } from './google/oidc-google';
import { PdfLibGenerador } from './export/pdf-lib-generador';
import { ListaContrasenasFiltradas } from './passwords/lista-contrasenas-filtradas';
import { PrismaAlmacenExportaciones } from './persistence/prisma-almacen-exportaciones';
import { PrismaConsentimientoRepository } from './persistence/prisma-consentimiento-repository';
import { PrismaCuentaRepository } from './persistence/prisma-cuenta-repository';
import { PrismaDispositivoRepository } from './persistence/prisma-dispositivo-repository';
import { PrismaPerfilEstudianteRepository } from './persistence/prisma-perfil-estudiante-repository';
import { PrismaSesionRepository } from './persistence/prisma-sesion-repository';
import { PrismaVerificacionRepository } from './persistence/prisma-verificacion-repository';
import { PrismaVinculoRepository } from './persistence/prisma-vinculo-repository';

/** Lee la configuración de IAM del entorno (apps/api/.env). */
function configuracion() {
  const jwtSecret = process.env['JWT_SECRET'] ?? '';
  return {
    jwtSecret,
    urlWeb: process.env['WEB_ORIGIN'] ?? 'http://localhost:3002',
    smtpHost: process.env['SMTP_HOST'],
    smtpPuerto: Number(process.env['SMTP_PORT'] ?? 587),
    smtpUsuario: process.env['SMTP_USER'],
    smtpContrasena: process.env['SMTP_PASS'],
    // Correo por la API HTTPS de Brevo, donde el SMTP está bloqueado (Railway gratuito y de prueba).
    brevoApiKey: process.env['BREVO_API_KEY']?.trim() || undefined,
    remitente: process.env['CORREO_REMITENTE'] ?? 'LectoAventura <no-responder@lectoaventura.pe>',
    // Ingreso con Google: las credenciales OAuth del proyecto de Google Cloud (nunca en el repositorio).
    googleClientId: process.env['GOOGLE_CLIENT_ID']?.trim() || undefined,
    googleClientSecret: process.env['GOOGLE_CLIENT_SECRET']?.trim() || undefined,
  };
}

/**
 * ¿La web corre en esta computadora? El "Google de prueba" deja entrar con cualquier correo, así que solo existe
 * con una web local (localhost, 127.0.0.1, ::1, *.localhost o *.test): en un dominio real nunca se activa, aunque
 * falte NODE_ENV=production.
 */
export function esOrigenLocal(urlWeb: string): boolean {
  try {
    const host = new URL(urlWeb).hostname;
    return ['localhost', '127.0.0.1', '[::1]'].includes(host) || host.endsWith('.localhost') || host.endsWith('.test');
  } catch {
    return false;
  }
}

/**
 * El proveedor del ingreso con Google: Google de verdad si hay credenciales; sin ellas, con una web local y fuera de
 * producción, el "Google de prueba"; si no, ninguno (la web no muestra el botón). La vuelta es por la web (que
 * reenvía /api a la API), así la cookie de sesión queda en el mismo origen.
 */
export function proveedorGoogle(
  config: { urlWeb: string; googleClientId?: string; googleClientSecret?: string },
  entorno: string | undefined = process.env['NODE_ENV'],
): { proveedor: OidcGoogle | null; simulado: GoogleSimulado | null } {
  const redirectUri = `${config.urlWeb}/api/v1/auth/google/callback`;
  if (config.googleClientId && config.googleClientSecret) {
    return { proveedor: new OidcGoogle({ modo: 'GOOGLE', clientId: config.googleClientId, clientSecret: config.googleClientSecret, redirectUri, ...EXTREMOS_GOOGLE }), simulado: null };
  }
  if (config.googleClientId || entorno === 'production' || !esOrigenLocal(config.urlWeb)) return { proveedor: null, simulado: null };
  const simulado = new GoogleSimulado(redirectUri);
  const proveedor = new OidcGoogle(
    {
      modo: 'SIMULADO',
      clientId: simulado.clientId,
      clientSecret: simulado.clientSecret,
      redirectUri,
      urlAutorizacion: `${config.urlWeb}/api/v1/dev/google/autorizar`,
      urlToken: `${EMISOR_SIMULADO}/token`,
      urlJwks: `${EMISOR_SIMULADO}/jwks`,
      emisores: [EMISOR_SIMULADO],
    },
    simulado.pedir,
  );
  return { proveedor, simulado };
}

/**
 * Composition root de IAM: vincula cada puerto con su adaptador y ensambla los casos de uso.
 */
export function crearCasosUsoIam(
  prisma: PrismaService,
  bus: BusEventos,
  recolector: RecolectorDatosEstudiante,
  contextoAula: ResolutorContextoAula,
): CasosUsoIam {
  const config = configuracion();
  const ahora = () => new Date();
  const generarId = () => uuidV7();

  const cuentas = new PrismaCuentaRepository(prisma);
  const perfiles = new PrismaPerfilEstudianteRepository(prisma);
  const consentimientos = new PrismaConsentimientoRepository(prisma);
  const verificaciones = new PrismaVerificacionRepository(prisma);
  const sesiones = new PrismaSesionRepository(prisma);
  const dispositivos = new PrismaDispositivoRepository(prisma);
  const vinculos = new PrismaVinculoRepository(prisma);

  const hash = new Argon2HashService();
  const tokens = new JwtTokenService(config.jwtSecret);
  const totp = new OtplibTotpService();
  const filtradas = new ListaContrasenasFiltradas();
  const exportaciones = new PrismaAlmacenExportaciones(prisma);
  const firmador = new HmacFirmador(config.jwtSecret, 'exportaciones');

  // Correo real: la API de Brevo si hay clave; si no, SMTP. Sin ninguno (desarrollo), la bandeja en memoria.
  const correoReal = config.brevoApiKey
    ? new BrevoApiCorreoService(config.brevoApiKey, config.remitente)
    : config.smtpHost
      ? new SmtpCorreoService(
          { host: config.smtpHost, puerto: config.smtpPuerto, usuario: config.smtpUsuario, contrasena: config.smtpContrasena },
          config.remitente,
        )
      : null;
  const bandejaDesarrollo = correoReal ? null : new ConsolaCorreoService();
  const correo = correoReal ?? (bandejaDesarrollo as ConsolaCorreoService);

  const emisor = new EmisorSesiones(sesiones, tokens, generarId, ahora);
  const google = proveedorGoogle(config);

  const registrarConsentimiento = new RegistrarConsentimientoUseCase(cuentas, consentimientos, bus, generarId, ahora);
  const crearPerfil = new CrearPerfilEstudianteUseCase(cuentas, perfiles, consentimientos, hash, bus, generarId, ahora);
  const autenticarEstudiante = new AutenticarEstudianteUseCase(perfiles, vinculos, dispositivos, contextoAula, hash, tokens, emisor, bus, ahora);
  const restablecerPin = new RestablecerPinUseCase(perfiles, sesiones, hash, bus, ahora);
  const vincularFamiliar = new VincularFamiliarUseCase(cuentas, perfiles, vinculos, generarId, ahora);

  return {
    registrarCuenta: new RegistrarCuentaUseCase(
      cuentas, verificaciones, hash, filtradas, tokens, correo, bus, config.urlWeb, generarId, ahora,
    ),
    verificarCorreo: new VerificarCorreoUseCase(cuentas, verificaciones, tokens, bus, ahora),
    reenviarVerificacion: new ReenviarVerificacionUseCase(cuentas, verificaciones, tokens, correo, bus, config.urlWeb, generarId, ahora),
    autenticarAdulto: new AutenticarAdultoUseCase(cuentas, hash, totp, emisor),
    recuperarContrasena: new RecuperarContrasenaUseCase(cuentas, verificaciones, tokens, correo, config.urlWeb, generarId, ahora),
    restablecerContrasena: new RestablecerContrasenaUseCase(
      cuentas, verificaciones, hash, filtradas, tokens, sesiones, bus, ahora,
    ),
    renovarSesion: new RenovarSesionUseCase(sesiones, tokens, emisor, bus, ahora),
    cerrarSesion: new CerrarSesionUseCase(sesiones, ahora),
    validarAcceso: new ValidarAccesoUseCase(sesiones, tokens, ahora),
    iniciarMfa: new IniciarMfaUseCase(cuentas, totp),
    configurarMfa: new ConfigurarMfaUseCase(cuentas, sesiones, totp, tokens, emisor, bus, ahora),
    obtenerUsuarioActual: new ObtenerUsuarioActualUseCase(cuentas, perfiles, ahora),
    registrarConsentimiento,
    consentimientos,
    crearPerfil,
    listarPerfiles: new ListarPerfilesUseCase(perfiles, vinculos, ahora),
    actualizarPerfil: new ActualizarPerfilUseCase(perfiles, sesiones, bus, ahora),
    restablecerPin,
    solicitarExportacion: new SolicitarExportacionUseCase(
      perfiles, consentimientos, recolector, exportaciones, new PdfLibGenerador(), firmador, bus, generarId, ahora,
    ),
    descargarExportacion: new DescargarExportacionUseCase(exportaciones, firmador, ahora),
    solicitarEliminacion: new SolicitarEliminacionUseCase(perfiles, sesiones, bus, ahora),
    vincularDispositivo: new VincularDispositivoUseCase(cuentas, dispositivos, contextoAula, tokens, bus, generarId, ahora),
    vincularFamiliar,
    contextoIngreso: new ContextoIngresoUseCase(perfiles, vinculos, dispositivos, contextoAula, tokens, ahora),
    autenticarEstudiante,
    facade: new IamFacade(
      cuentas, perfiles, registrarConsentimiento, crearPerfil, restablecerPin, vincularFamiliar, vinculos, ahora, correo,
      new AdministrarDocentesUseCase(cuentas, verificaciones, hash, tokens, sesiones, correo, bus, config.urlWeb, generarId, ahora),
    ),
    bandejaDesarrollo,
    ingresoGoogle: new IngresoGoogleUseCase(
      cuentas, hash, tokens, new HmacFirmador(config.jwtSecret, 'ingreso-google'), emisor, bus, google.proveedor, config.urlWeb, generarId, ahora,
    ),
    googleSimulado: google.simulado,
  };
}

export const iamProviders: Provider[] = [
  {
    provide: CASOS_USO_IAM,
    useFactory: crearCasosUsoIam,
    inject: [PrismaService, BUS_EVENTOS, RECOLECTOR_DATOS, CONTEXTO_AULA],
  },
  {
    provide: IamFacade,
    useFactory: (casos: CasosUsoIam) => casos.facade,
    inject: [CASOS_USO_IAM],
  },
];
