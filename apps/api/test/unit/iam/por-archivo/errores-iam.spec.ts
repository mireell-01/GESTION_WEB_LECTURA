import { describe, expect, it } from 'vitest';

import {
  AliasRepetidoError,
  CodigoMfaInvalidoError,
  CodigoMfaRequeridoError,
  ContrasenaFiltradaError,
  CuentaNoVerificadaError,
  CuentaSuspendidaError,
  DatoInvalidoError,
  EmailYaRegistradoError,
  EnlaceDescargaInvalidoError,
  LimiteFamiliaresError,
  LimitePerfilesError,
  SesionInvalidaError,
  YaVinculadoError,
} from '../../../../src/modules/iam/domain/errors/errores-iam';
import { ErrorDeNegocio, TipoErrorNegocio } from '../../../../src/modules/shared-kernel/public-api';

/** Nivel 1 — errores-iam.ts: cada error con su tipo (y por tanto su código HTTP) y el dato que necesita la pantalla. */
describe('[IAM][Menor][Fast] Errores de IAM: tipo, mensaje y detalle', () => {
  it.each<[string, ErrorDeNegocio, TipoErrorNegocio, RegExp]>([
    ['cuenta no verificada', new CuentaNoVerificadaError(), 'PROHIBIDO', /aún no está verificada/],
    ['cuenta suspendida', new CuentaSuspendidaError(), 'PROHIBIDO', /suspendida/],
    ['falta código MFA', new CodigoMfaRequeridoError(), 'NO_AUTENTICADO', /código de 6 dígitos/],
    ['código MFA incorrecto', new CodigoMfaInvalidoError(), 'NO_AUTENTICADO', /no es correcto/],
    ['sesión inválida', new SesionInvalidaError(), 'NO_AUTENTICADO', /Vuelve a ingresar/],
    ['correo repetido', new EmailYaRegistradoError(), 'CONFLICTO', /Ya existe una cuenta/],
    ['contraseña filtrada', new ContrasenaFiltradaError(), 'VALIDACION', /filtraciones conocidas/],
    ['límite de perfiles', new LimitePerfilesError(6), 'CONFLICTO', /hasta 6 perfiles/],
    ['alias repetido', new AliasRepetidoError(), 'CONFLICTO', /alias y avatar/],
    ['dato inválido', new DatoInvalidoError('Mes inválido'), 'VALIDACION', /^Mes inválido$/],
    ['ya vinculado', new YaVinculadoError('Lucía'), 'CONFLICTO', /Ya acompañas a Lucía/],
    ['límite de familiares', new LimiteFamiliaresError('Lucía', 2), 'CONFLICTO', /Lucía ya tiene 2 familiares/],
  ])('%s', (_caso, error, tipo, mensaje) => {
    expect(error).toBeInstanceOf(ErrorDeNegocio);
    expect(error.tipo).toBe(tipo);
    expect(error.message).toMatch(mensaje);
  });

  it('los errores de cuenta llevan el motivo para que la web muestre la ayuda correcta', () => {
    expect(new CuentaNoVerificadaError().detalle).toEqual({ motivo: 'CUENTA_NO_VERIFICADA' });
    expect(new CuentaSuspendidaError().detalle).toEqual({ motivo: 'CUENTA_SUSPENDIDA' });
    expect(new CodigoMfaRequeridoError().detalle).toEqual({ requiereCodigoMfa: true });
  });

  it('la sesión inválida admite un mensaje propio', () => {
    expect(new SesionInvalidaError('Cerraste sesión en otro equipo').message).toBe('Cerraste sesión en otro equipo');
  });

  it('enlace de descarga: vencido es 404 y alterado es 403', () => {
    const vencido = new EnlaceDescargaInvalidoError(true);
    const alterado = new EnlaceDescargaInvalidoError(false);
    expect([vencido.tipo, alterado.tipo]).toEqual(['NO_ENCONTRADO', 'PROHIBIDO']);
    expect(vencido.message).toMatch(/72 horas/);
    expect(alterado.message).toBe('El enlace de descarga no es válido');
  });
});
