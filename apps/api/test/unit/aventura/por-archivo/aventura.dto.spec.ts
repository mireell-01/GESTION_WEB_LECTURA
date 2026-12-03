import { describe, expect, expectTypeOf, it } from 'vitest';

import type { MapaVista, MisionBackofficeVista, MisionEstudianteVista, MundoMapaVista } from '../../../../src/modules/aventura/application/dto/aventura.dto';
import { Mision } from '../../../../src/modules/aventura/domain/entities/mision';
import { crearEntornoAventura } from '../dobles';

/**
 * Nivel 1 — dto/aventura.dto.ts: lo que ve el niño en su mapa y lo que ve el equipo de contenidos. El niño nunca recibe
 * su id ni su edad; el backoffice sí sabe si una lectura se retiró.
 */
describe('[Aventura][Menor][Fast] Vistas de Aventura', () => {
  it('la forma del mapa y de cada mundo', () => {
    expectTypeOf<keyof MapaVista>().toEqualTypeOf<'diagnosticoPendiente' | 'mundoActual' | 'mundos'>();
    expectTypeOf<keyof MundoMapaVista>().toEqualTypeOf<'id' | 'numero' | 'nombre' | 'descripcion' | 'estado' | 'habilidadesFoco' | 'misiones' | 'celebrar'>();
    expectTypeOf<MisionEstudianteVista['lecturas'][number]['avance']>().toEqualTypeOf<'EN_CURSO' | 'FINALIZADA' | 'PENDIENTE'>();
    expectTypeOf<MisionBackofficeVista['lecturas'][number]>().toEqualTypeOf<{ id: string; titulo: string; nivelDificultad: number | null; publicada: boolean }>();
  });

  it('el mapa que llega al niño no lleva su id ni su edad', async () => {
    const e = crearEntornoAventura();
    e.identidad.rangos.set('nino-secreto', 'R2');
    await e.repo.guardarMision(Mision.crear({ id: 'm-1', mundoId: 'mundo-1', rangoEdad: 'R2', orden: 1, datos: { titulo: 'Primera', descripcion: '', lecturaIds: [e.fichas.publicar('A')] } }));
    const texto = JSON.stringify([await e.mapa.mapa('nino-secreto'), await e.mapa.misiones('nino-secreto', 'mundo-1')]);
    expect(texto).not.toContain('nino-secreto');
    expect(texto).not.toContain('R2');
  });
});
