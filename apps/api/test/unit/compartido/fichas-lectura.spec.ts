import { describe, expect, it, vi } from 'vitest';

import { FICHAS_LECTURA, FichaLecturaPublicada } from '../../../src/modules/shared-kernel/application/fichas-lectura';
import { RegistroFichasLecturaDelegado } from '../../../src/modules/shared-kernel/infrastructure/registros-integracion';

/**
 * Nivel 1 — fichas-lectura.ts: el puerto con que Aventura arma misiones (RF-032) sin conocer Contenido. Sin Contenido
 * registrado no hay lecturas publicadas; pedir cero fichas no consulta nada.
 */
const ficha: FichaLecturaPublicada = { id: 'l-1', titulo: 'El zorro', rangoEdad: 'R2', nivelDificultad: 2, tematica: 'Animales' };

describe('[Compartido][Menor][Fast] Fichas de lecturas publicadas (RF-032)', () => {
  it('se inyecta con su propio símbolo', () => {
    expect(FICHAS_LECTURA.description).toBe('FICHAS_LECTURA');
  });

  it('sin Contenido registrado, no hay lecturas publicadas', async () => {
    const delegado = new RegistroFichasLecturaDelegado();
    expect(await delegado.fichas(['l-1'])).toEqual([]);
    expect(await delegado.publicadas('R2')).toEqual([]);
  });

  it('con Contenido registrado le pide las fichas y las publicadas de una edad', async () => {
    const delegado = new RegistroFichasLecturaDelegado();
    const contenido = { fichas: vi.fn(async () => [ficha]), publicadas: vi.fn(async () => [ficha]) };
    delegado.registrar(contenido);
    expect(await delegado.fichas(['l-1'])).toEqual([ficha]);
    expect(await delegado.publicadas('R3')).toEqual([ficha]);
    expect(contenido.fichas).toHaveBeenCalledWith(['l-1']);
    expect(contenido.publicadas).toHaveBeenCalledWith('R3');
  });

  it('pedir cero fichas no consulta a Contenido', async () => {
    const delegado = new RegistroFichasLecturaDelegado();
    const contenido = { fichas: vi.fn(async () => [ficha]), publicadas: vi.fn(async () => []) };
    delegado.registrar(contenido);
    expect(await delegado.fichas([])).toEqual([]);
    expect(contenido.fichas).not.toHaveBeenCalled();
  });
});
