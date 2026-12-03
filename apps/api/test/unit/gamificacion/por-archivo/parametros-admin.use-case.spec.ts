import { describe, expect, it } from 'vitest';

import { ParametrosAdminUseCase } from '../../../../src/modules/gamificacion/application/use-cases/parametros-admin.use-case';
import { EVENTOS_GAMIFICACION } from '../../../../src/modules/gamificacion/domain/events/eventos-gamificacion';
import { PARAMETROS_POR_DEFECTO } from '../../../../src/modules/gamificacion/domain/services/parametros';
import { LIMITES, ParametrosInvalidosError } from '../../../../src/modules/gamificacion/domain/services/parametros-editables';
import { BusEspia, Reloj } from '../../iam/dobles';
import { GamificacionEnMemoria, VersionesParametrosEnMemoria } from '../dobles';

/**
 * Nivel 1 — parametros-admin.use-case.ts (RF-078): la vista de la versión vigente (con los umbrales de las insignias que
 * se ganan contando), el historial y la publicación de una versión nueva, anunciada para la auditoría.
 */
const ADMIN = 'admin-1';

function preparar() {
  const repo = new GamificacionEnMemoria();
  const versiones = new VersionesParametrosEnMemoria();
  const bus = new BusEspia();
  const reloj = new Reloj(new Date('2026-12-02T15:00:00Z'));
  return { repo, versiones, bus, caso: new ParametrosAdminUseCase(versiones, repo, bus, reloj.ahora) };
}
const editable = () => {
  const { version: _v, ...p } = structuredClone(PARAMETROS_POR_DEFECTO);
  return p;
};

describe('[Gamificacion][Core][Fast] Parámetros de gamificación para la administración (RF-078)', () => {
  it('la versión vigente: sus valores, desde cuándo rige, quién la publicó y los límites admitidos', async () => {
    const { caso } = preparar();
    const vista = await caso.vigentes();
    expect(vista).toMatchObject({ version: 1, vigenteDesde: '2026-10-01T00:00:00.000Z', creadoPor: null, limites: LIMITES });
    expect(vista.parametros).toEqual(editable());
    expect(vista.parametros).not.toHaveProperty('version');
  });

  it('solo las insignias que se ganan contando tienen umbral; sin ajuste, el del catálogo', async () => {
    const { caso, repo } = preparar();
    repo.p = { ...PARAMETROS_POR_DEFECTO, insignias: { DETECTIVE_EVIDENCIAS: 3 } };
    expect((await caso.vigentes()).insignias).toEqual([
      { codigo: 'PRIMERA_LECTURA', nombre: 'Primera lectura', tipo: 'LECTURAS', umbralCatalogo: 1, umbral: 1 },
      { codigo: 'DETECTIVE_EVIDENCIAS', nombre: 'Detective de Evidencias', tipo: 'EVIDENCIAS', umbralCatalogo: 5, umbral: 3 },
      { codigo: 'LECTOR_PERSEVERANTE', nombre: 'Lector Perseverante', tipo: 'RACHA', umbralCatalogo: 7, umbral: 7 },
    ]);
  });

  it('si la versión vigente no está en el historial, no inventa fecha ni autora', async () => {
    const { caso, repo } = preparar();
    repo.p = { ...PARAMETROS_POR_DEFECTO, version: 9 };
    expect(await caso.vigentes()).toMatchObject({ version: 9, vigenteDesde: null, creadoPor: null });
  });

  it('publicar: guarda la versión siguiente con la autora, la anuncia (actor y rol para la auditoría) y devuelve la vigente', async () => {
    const { caso, versiones, bus } = preparar();
    await caso.publicar({ ...editable(), insignias: { PRIMERA_LECTURA: 2 } }, ADMIN);
    expect(versiones.filas.at(-1)).toMatchObject({ version: 2, creadoPor: ADMIN, vigenteDesde: new Date('2026-12-02T15:00:00Z') });
    expect((versiones.filas.at(-1)?.parametros as { nivelLector: unknown }).nivelLector).toEqual({ umbral: '100 * n * (n + 1) / 2' });
    expect(bus.publicados).toEqual([
      expect.objectContaining({ nombreEvento: EVENTOS_GAMIFICACION.PARAMETROS_PUBLICADOS, agregadoId: '2', datos: { actorId: ADMIN, rol: 'ADMIN_PLATAFORMA', version: 2 } }),
    ]);
    expect((await caso.historial()).map((v) => [v.version, v.creadoPor])).toEqual([[2, ADMIN], [1, null]]);
    expect((await caso.historial())[0]?.vigenteDesde).toBe('2026-12-02T15:00:00.000Z');
  });

  it('una versión inválida (o un umbral a una insignia que no cuenta) no se guarda ni se anuncia', async () => {
    const { caso, versiones, bus } = preparar();
    await expect(caso.publicar({ ...editable(), insignias: { MAESTRO_INFERENCIAS: 2 } }, ADMIN)).rejects.toBeInstanceOf(ParametrosInvalidosError);
    await expect(caso.publicar({}, ADMIN)).rejects.toBeInstanceOf(ParametrosInvalidosError);
    expect(versiones.filas).toHaveLength(1);
    expect(bus.publicados).toEqual([]);
  });
});
