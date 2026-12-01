import { ExecutionContext } from '@nestjs/common';
import { ROUTE_ARGS_METADATA } from '@nestjs/common/constants';
import { describe, expect, it } from 'vitest';

import {
  ES_PUBLICO,
  PERMITE_SIN_MFA,
  PermiteSinMfa,
  Publico,
  Roles,
  ROLES_BACKOFFICE,
  ROLES_PERMITIDOS,
  UsuarioActual,
  UsuarioAutenticado,
} from '../../../src/modules/shared-kernel/interface/autorizacion';

/**
 * Nivel 1 — autorizacion.ts: los decoradores con que cada ruta declara quién puede usarla (RF-009) y si admite una
 * sesión de backoffice sin MFA (RF-011). La verificación la hace el guard global de IAM; aquí se comprueba la marca.
 */
class Rutas {
  @Publico()
  abierta() {}

  @Roles('DOCENTE', 'FAMILIAR')
  deAdultos() {}

  @PermiteSinMfa()
  configurarMfa() {}

  sinMarcas() {}

  conUsuario(@UsuarioActual() _u: UsuarioAutenticado) {}
}
const marca = (clave: string, metodo: keyof Rutas) => Reflect.getMetadata(clave, Rutas.prototype[metodo]);

describe('[Compartido][Core][Fast] Decoradores de autorización (RF-009, RF-011)', () => {
  it('cada decorador deja su marca, y una ruta sin marcas no tiene ninguna', () => {
    expect(marca(ES_PUBLICO, 'abierta')).toBe(true);
    expect(marca(ROLES_PERMITIDOS, 'deAdultos')).toEqual(['DOCENTE', 'FAMILIAR']);
    expect(marca(PERMITE_SIN_MFA, 'configurarMfa')).toBe(true);
    for (const clave of [ES_PUBLICO, ROLES_PERMITIDOS, PERMITE_SIN_MFA]) expect(marca(clave, 'sinMarcas')).toBeUndefined();
  });

  it('el backoffice es de editores, revisores y la administración', () => {
    expect(ROLES_BACKOFFICE).toEqual(['EDITOR', 'REVISOR', 'ADMIN_PLATAFORMA']);
  });

  it('@UsuarioActual entrega el usuario que dejó el guard en la petición', () => {
    const argumentos = Reflect.getMetadata(ROUTE_ARGS_METADATA, Rutas, 'conUsuario') as Record<string, { factory: (d: unknown, c: ExecutionContext) => unknown }>;
    const { factory } = Object.values(argumentos)[0]!;
    const usuario: UsuarioAutenticado = { sub: 'd-1', rol: 'DOCENTE', mfa: false, sid: 's-1' };
    const contexto = { switchToHttp: () => ({ getRequest: () => ({ user: usuario }) }) } as unknown as ExecutionContext;
    expect(factory(undefined, contexto)).toBe(usuario);
  });
});
