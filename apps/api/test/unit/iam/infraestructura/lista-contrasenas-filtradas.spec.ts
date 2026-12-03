import { describe, expect, it } from 'vitest';

import { ListaContrasenasFiltradas } from '../../../../src/modules/iam/infrastructure/passwords/lista-contrasenas-filtradas';

/** Nivel 1 — lista-contrasenas-filtradas.ts: contraseñas filtradas, triviales o basadas en el correo o el nombre (RF-001). */
describe('[IAM][Core][Fast] ListaContrasenasFiltradas (RF-001)', () => {
  const lista = new ListaContrasenasFiltradas();

  it.each(['1234567890', 'Contrasena123', 'aaaaaaaaaa', '0123456789012', 'LectoAventura123'])('rechaza "%s"', async (c) => {
    expect(await lista.estaFiltrada(c)).toBe(true);
  });

  it('rechaza contraseñas basadas en el correo o el nombre de la persona', async () => {
    expect(await lista.estaFiltrada('rosamaria2026', { email: 'rosamaria@colegio.pe' })).toBe(true);
    expect(await lista.estaFiltrada('Rosa123456', { nombre: 'Rosa Demo' })).toBe(true);
  });

  it('acepta una contraseña robusta', async () => {
    expect(await lista.estaFiltrada('Lectura-Segura-2026', { email: 'ana@colegio.pe', nombre: 'Ana Ríos' })).toBe(false);
  });
});
