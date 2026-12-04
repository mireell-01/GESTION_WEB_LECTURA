import { describe, expect, it } from 'vitest';

import type { ContrasenasFiltradasRepository } from '../../../../src/modules/iam/application/ports/contrasenas-filtradas.repository';
import { ListaContrasenasFiltradas } from '../../../../src/modules/iam/infrastructure/passwords/lista-contrasenas-filtradas';
import { FiltradasFalsas } from '../dobles';

/**
 * Nivel 1 — ports/contrasenas-filtradas.repository.ts: contrato del puerto (RF-001). La lista real y el doble de las
 * pruebas aceptan la contraseña robusta que usan las pruebas de casos de uso y rechazan su ejemplo de filtrada.
 */
const ROBUSTA = 'Lectura-Segura-2026';

function contratoFiltradas(nombre: string, crear: () => ContrasenasFiltradasRepository, filtrada: string) {
  describe(`${nombre}`, () => {
    const filtradas = crear();

    it('acepta una contraseña robusta, con o sin datos de la persona', async () => {
      expect(await filtradas.estaFiltrada(ROBUSTA)).toBe(false);
      expect(await filtradas.estaFiltrada(ROBUSTA, { email: 'ana@colegio.pe', nombre: 'Ana Ríos' })).toBe(false);
    });

    it(`rechaza su ejemplo de contraseña filtrada («${filtrada}»)`, async () => {
      expect(await filtradas.estaFiltrada(filtrada)).toBe(true);
    });
  });
}

describe('[IAM][Core][Fast] Contrato de ContrasenasFiltradasRepository', () => {
  contratoFiltradas('ListaContrasenasFiltradas (real)', () => new ListaContrasenasFiltradas(), 'contrasena123');
  contratoFiltradas('FiltradasFalsas (doble)', () => new FiltradasFalsas(), 'contrasena-filtrada');
});
