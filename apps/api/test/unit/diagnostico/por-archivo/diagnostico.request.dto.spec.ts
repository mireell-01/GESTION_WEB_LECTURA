import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { describe, expect, it } from 'vitest';

import { AsignarReevaluacionRequestDto, ResponderRequestDto } from '../../../../src/modules/diagnostico/interface/dto/diagnostico.request.dto';

/** Nivel 1 — diagnostico.request.dto.ts: la respuesta del niño y a quiénes reevaluar (hasta un aula de 45). */
const uuid = (n: number) => `0192f000-0000-7000-8000-${String(n).padStart(12, '0')}`;
const errores = async <T extends object>(clase: new () => T, datos: object) =>
  (await validate(plainToInstance(clase, datos))).map((e) => e.property).sort();

describe('[Diagnostico][Menor][Fast] Validación de las peticiones del Diagnóstico', () => {
  it('responder: un ítem UUID y una opción entera de 0 a 4', async () => {
    for (const indice of [0, 4]) expect(await errores(ResponderRequestDto, { itemId: uuid(1), indice })).toEqual([]);
    for (const indice of [-1, 5, 1.5, '1']) expect(await errores(ResponderRequestDto, { itemId: uuid(1), indice })).toEqual(['indice']);
    expect(await errores(ResponderRequestDto, { itemId: 'pregunta-1', indice: 0 })).toEqual(['itemId']);
  });

  it('reevaluar: sin lista es toda el aula; con lista, de 1 a 45 UUID', async () => {
    expect(await errores(AsignarReevaluacionRequestDto, {})).toEqual([]);
    expect(await errores(AsignarReevaluacionRequestDto, { estudianteIds: Array.from({ length: 45 }, (_, i) => uuid(i)) })).toEqual([]);
    for (const malo of [[], Array.from({ length: 46 }, (_, i) => uuid(i)), ['nino-1'], uuid(1)]) {
      expect(await errores(AsignarReevaluacionRequestDto, { estudianteIds: malo })).toEqual(['estudianteIds']);
    }
  });
});
