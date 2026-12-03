import { describe, expect, it } from 'vitest';

import { EVENTOS_AVENTURA } from '../../../../src/modules/aventura/domain/events/eventos-aventura';
import { DatoMisionInvalidoError } from '../../../../src/modules/aventura/domain/errors/errores-aventura';
import { NoEncontradoError } from '../../../../src/modules/shared-kernel/public-api';
import { crearEntornoAventura } from '../dobles';

/**
 * Nivel 1 — misiones-backoffice.use-case.ts (RF-032): el equipo de contenidos arma, corrige y ordena las misiones de
 * cada mundo y edad con lecturas publicadas de esa edad; cada cambio queda anunciado para la auditoría.
 */
const EDITOR = 'editor-1';

function preparar() {
  const e = crearEntornoAventura();
  const crear = (titulo: string, lecturaIds = [e.fichas.publicar(titulo)], rangoEdad: 'R1' | 'R2' = 'R2') =>
    e.misiones.crear({ editorId: EDITOR, mundoId: 'mundo-1', rangoEdad, titulo, descripcion: '', lecturaIds });
  return { e, crear };
}

describe('[Aventura][Core][Fast] Backoffice de misiones (RF-032)', () => {
  it('los mundos con cuántas misiones tiene cada edad', async () => {
    const { e, crear } = preparar();
    await crear('Uno');
    await crear('Dos');
    await crear('Tres', [e.fichas.publicar('R1', 'R1')], 'R1');
    expect((await e.misiones.mundos())[0]).toMatchObject({ numero: 1, misionesPorEdad: { R1: 1, R2: 2, R3: 0 } });
    expect((await e.misiones.mundos())[1]?.misionesPorEdad).toEqual({ R1: 0, R2: 0, R3: 0 });
  });

  it('una misión nueva va al final aunque haya huecos en el orden, y se anuncia con quién la hizo', async () => {
    const { e, crear } = preparar();
    const primera = await crear('Primera');
    const segunda = await crear('Segunda');
    const guardada = (await e.repo.mision(segunda.id))!;
    guardada.moverA(5);
    await e.repo.reordenar([guardada]);
    expect((await crear('Tercera')).orden).toBe(6);
    expect(e.bus.publicados[0]).toMatchObject({
      nombreEvento: EVENTOS_AVENTURA.MISION_CREADA,
      agregadoId: primera.id,
      datos: { actorId: EDITOR, mundoId: 'mundo-1', rangoEdad: 'R2', titulo: 'Primera', lecturas: 1 },
    });
  });

  it('un mundo o una misión que no existen dan 404', async () => {
    const { e } = preparar();
    await expect(e.misiones.misiones('mundo-9', 'R2')).rejects.toBeInstanceOf(NoEncontradoError);
    await expect(e.misiones.actualizar({ editorId: EDITOR, misionId: 'no', titulo: 'Algo', descripcion: '', lecturaIds: [] })).rejects.toBeInstanceOf(NoEncontradoError);
  });

  it('solo lecturas publicadas y de la misma edad; el aviso dice las edades', async () => {
    const { e, crear } = preparar();
    await expect(crear('Rara', ['0192f000-0000-7000-8000-000000000001'])).rejects.toThrow('no están publicadas');
    await expect(crear('Mayor', [e.fichas.publicar('Para grandes', 'R3')])).rejects.toThrow('"Para grandes" es para 10–12 años y la misión es para 8–9 años');
    expect(e.repo.misionesGuardadas.size).toBe(0);
  });

  it('corregir una misión la guarda y se anuncia; con datos inválidos no cambia nada', async () => {
    const { e, crear } = preparar();
    const m = await crear('Primera');
    const nueva = e.fichas.publicar('Otra lectura');
    const vista = await e.misiones.actualizar({ editorId: EDITOR, misionId: m.id, titulo: 'Corregida', descripcion: 'Con calma', lecturaIds: [nueva] });
    expect(vista).toMatchObject({ titulo: 'Corregida', descripcion: 'Con calma', lecturas: [{ id: nueva, titulo: 'Otra lectura', publicada: true }] });
    expect(e.bus.nombres().at(-1)).toBe(EVENTOS_AVENTURA.MISION_ACTUALIZADA);
    await expect(e.misiones.actualizar({ editorId: EDITOR, misionId: m.id, titulo: 'X', descripcion: '', lecturaIds: [nueva] })).rejects.toBeInstanceOf(DatoMisionInvalidoError);
    expect((await e.repo.mision(m.id))?.titulo).toBe('Corregida');
  });

  it('reordenar pide todas las misiones una vez; lo anuncia y devuelve el nuevo orden', async () => {
    const { e, crear } = preparar();
    const [a, b] = [await crear('Alfa'), await crear('Beta')];
    for (const ids of [[a.id], [a.id, a.id], [a.id, 'otra'], [a.id, b.id, 'extra']]) {
      await expect(e.misiones.reordenar({ editorId: EDITOR, mundoId: 'mundo-1', rangoEdad: 'R2', misionIds: ids })).rejects.toBeInstanceOf(DatoMisionInvalidoError);
    }
    const vista = await e.misiones.reordenar({ editorId: EDITOR, mundoId: 'mundo-1', rangoEdad: 'R2', misionIds: [b.id, a.id] });
    expect(vista.map((m) => [m.titulo, m.orden])).toEqual([['Beta', 1], ['Alfa', 2]]);
    expect(e.bus.publicados.at(-1)).toMatchObject({ nombreEvento: EVENTOS_AVENTURA.MISIONES_REORDENADAS, datos: { actorId: EDITOR, mundoId: 'mundo-1', rangoEdad: 'R2' } });
  });

  it('las lecturas disponibles son las publicadas de esa edad', async () => {
    const { e } = preparar();
    e.fichas.publicar('Para R1', 'R1');
    const id = e.fichas.publicar('Para R2', 'R2');
    expect((await e.misiones.lecturasDisponibles('R2')).map((f) => f.id)).toEqual([id]);
  });
});
