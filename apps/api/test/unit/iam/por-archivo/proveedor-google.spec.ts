import { describe, expect, it } from 'vitest';

import type { ProveedorGoogle } from '../../../../src/modules/iam/application/ports/proveedor-google';
import type { GoogleSimulado } from '../../../../src/modules/iam/infrastructure/google/google-simulado';
import { retoPkce } from '../../../../src/modules/iam/infrastructure/google/oidc-google';
import { proveedorGoogle } from '../../../../src/modules/iam/infrastructure/iam.providers';

/**
 * Nivel 1 — ports/proveedor-google.ts: lo que el caso de uso del ingreso con Google espera de cualquier proveedor
 * (RF-003, CR-02). Se comprueba con el adaptador OpenID Connect apuntando al "Google de prueba": la autorización
 * lleva state, nonce y el reto PKCE (nunca el verificador) y el canje devuelve solo la identidad ya validada.
 */
const VERIFICADOR = 'verificador-pkce-de-43-caracteres-o-mas-aaaaaa';

function preparar(): { proveedor: ProveedorGoogle; simulado: GoogleSimulado } {
  const { proveedor, simulado } = proveedorGoogle({ urlWeb: 'http://localhost:3002' }, 'development');
  if (!proveedor || !simulado) throw new Error('Se esperaba el Google de prueba');
  return { proveedor, simulado };
}

function elegirCuenta(simulado: GoogleSimulado, url: string, email: string): string {
  const q = new URL(url).searchParams;
  const vuelta = simulado.autorizar({
    clientId: q.get('client_id') ?? undefined, redirectUri: q.get('redirect_uri') ?? undefined, state: q.get('state') ?? undefined,
    nonce: q.get('nonce') ?? undefined, codeChallenge: q.get('code_challenge') ?? undefined, email,
  });
  return new URL(vuelta).searchParams.get('code') as string;
}

describe('[IAM][Core][Fast] Contrato de ProveedorGoogle', () => {
  it('dice en qué modo está, para que la web avise cuando es el de prueba', () => {
    expect(preparar().proveedor.modo).toBe('SIMULADO');
  });

  it('la URL de autorización lleva state, nonce y el reto S256, nunca el verificador', () => {
    const url = preparar().proveedor.urlAutorizacion({ state: 'st', nonce: 'no', codeVerifier: VERIFICADOR });
    const q = new URL(url).searchParams;
    expect(q.get('state')).toBe('st');
    expect(q.get('nonce')).toBe('no');
    expect(q.get('code_challenge')).toBe(retoPkce(VERIFICADOR));
    expect(url).not.toContain(VERIFICADOR);
  });

  it('el canje devuelve solo sub, correo, si está verificado y el nombre', async () => {
    const { proveedor, simulado } = preparar();
    const codigo = elegirCuenta(simulado, proveedor.urlAutorizacion({ state: 's', nonce: 'n', codeVerifier: VERIFICADOR }), 'rosa@gmail.com');
    const identidad = await proveedor.canjearCodigo({ codigo, codeVerifier: VERIFICADOR, nonce: 'n' });
    expect(Object.keys(identidad).sort()).toEqual(['email', 'emailVerificado', 'nombre', 'sub']);
    expect(identidad).toMatchObject({ email: 'rosa@gmail.com', emailVerificado: true, nombre: 'rosa' });
  });

  it('si algo no cuadra (otro nonce), lanza un error en vez de devolver una identidad', async () => {
    const { proveedor, simulado } = preparar();
    const codigo = elegirCuenta(simulado, proveedor.urlAutorizacion({ state: 's', nonce: 'n', codeVerifier: VERIFICADOR }), 'rosa@gmail.com');
    await expect(proveedor.canjearCodigo({ codigo, codeVerifier: VERIFICADOR, nonce: 'otro' })).rejects.toThrow();
  });
});
