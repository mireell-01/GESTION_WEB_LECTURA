import { describe, expect, expectTypeOf, it } from 'vitest';

import { vistaItem } from '../../../../src/modules/diagnostico/application/dto/diagnostico.dto';
import { Diagnostico } from '../../../../src/modules/diagnostico/domain/entities/diagnostico';
import type { ItemDiagnostico } from '../../../../src/modules/diagnostico/domain/entities/item-diagnostico';
import { generarBanco } from '../dobles';

/**
 * Nivel 1 — entities/item-diagnostico.ts (RF-034): una pregunta del banco sobre una lectura breve. La habilidad y la
 * respuesta correcta se quedan en el servidor: la vista del niño no las lleva.
 */
describe('[Diagnostico][Menor][Fast] Ítem del banco del diagnóstico', () => {
  it('sus campos', () => {
    expectTypeOf<keyof ItemDiagnostico>().toEqualTypeOf<
      'id' | 'rangoEdad' | 'forma' | 'orden' | 'habilidad' | 'nivelDificultad' | 'enunciado' | 'lectura' | 'opciones' | 'indiceCorrecto'
    >();
    expectTypeOf<ItemDiagnostico['lectura']>().toEqualTypeOf<{ clave: string; titulo: string; texto: string }>();
  });

  it('lo que sale hacia el niño no lleva la respuesta, la habilidad ni la dificultad', () => {
    const [item] = generarBanco('R2', 'A') as [ItemDiagnostico];
    const vista = vistaItem(item, Diagnostico.crearInicial({ id: 'd-1', estudianteId: 'nino-1', rangoEdad: 'R2' }));
    expect(Object.keys(vista).sort()).toEqual(['enunciado', 'itemId', 'lectura', 'leerEnVozAlta', 'numero', 'opciones', 'total']);
    expect(vista.lectura).toEqual({ titulo: item.lectura.titulo, texto: item.lectura.texto });
  });
});
