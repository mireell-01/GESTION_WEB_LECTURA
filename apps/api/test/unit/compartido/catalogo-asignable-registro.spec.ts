import { describe, expect, it, vi } from 'vitest';

import { CATALOGO_ASIGNABLE, ContenidoAsignable, FuenteAsignable, TipoAsignable } from '../../../src/modules/shared-kernel/application/catalogo-asignable';
import { RegistroCatalogoAsignableMemoria } from '../../../src/modules/shared-kernel/infrastructure/catalogo-asignable-registro';

/**
 * Nivel 1 — catalogo-asignable.ts (el puerto) y catalogo-asignable-registro.ts (su registro en memoria): el docente
 * asigna lecturas o misiones (RF-018) sin que Escuela conozca Contenido ni Aventura. Sin fuente de un tipo, ese tipo
 * está vacío.
 */
const item = (tipo: TipoAsignable, id: string): ContenidoAsignable => ({ id, tipo, titulo: `${tipo} ${id}`, detalle: '' });

function fuente(tipo: TipoAsignable, ids: string[]): FuenteAsignable & { buscar: ReturnType<typeof vi.fn> } {
  return {
    tipo,
    listar: async () => ids.map((id) => item(tipo, id)),
    buscar: vi.fn(async (id: string) => (ids.includes(id) ? item(tipo, id) : null)),
  };
}

describe('[Compartido][Menor][Fast] Catálogo asignable (RF-018)', () => {
  it('se inyecta con su propio símbolo', () => {
    expect(CATALOGO_ASIGNABLE.description).toBe('CATALOGO_ASIGNABLE');
  });

  it('sin fuentes registradas, el catálogo está vacío', async () => {
    const registro = new RegistroCatalogoAsignableMemoria();
    expect(await registro.listar()).toEqual([]);
    expect(await registro.buscar('LECTURA', 'l-1')).toBeNull();
  });

  it('junta lo de todas las fuentes', async () => {
    const registro = new RegistroCatalogoAsignableMemoria();
    registro.registrar(fuente('LECTURA', ['l-1', 'l-2']));
    registro.registrar(fuente('MISION', ['m-1']));
    expect((await registro.listar()).map((c) => c.id).sort()).toEqual(['l-1', 'l-2', 'm-1']);
  });

  it('busca solo en la fuente del tipo pedido', async () => {
    const registro = new RegistroCatalogoAsignableMemoria();
    const lecturas = fuente('LECTURA', ['x']);
    const misiones = fuente('MISION', ['x']);
    registro.registrar(lecturas);
    registro.registrar(misiones);
    expect((await registro.buscar('MISION', 'x'))?.tipo).toBe('MISION');
    expect(lecturas.buscar).not.toHaveBeenCalled();
    expect(await registro.buscar('MISION', 'no-esta')).toBeNull();
  });

  it('registrar otra fuente del mismo tipo la reemplaza (no duplica)', async () => {
    const registro = new RegistroCatalogoAsignableMemoria();
    registro.registrar(fuente('LECTURA', ['vieja']));
    registro.registrar(fuente('LECTURA', ['nueva']));
    expect((await registro.listar()).map((c) => c.id)).toEqual(['nueva']);
  });
});
