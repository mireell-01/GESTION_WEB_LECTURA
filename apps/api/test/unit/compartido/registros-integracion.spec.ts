import { INJECTABLE_WATERMARK } from '@nestjs/common/constants';
import { describe, expect, it } from 'vitest';

import * as registros from '../../../src/modules/shared-kernel/infrastructure/registros-integracion';

/**
 * Nivel 1 — registros-integracion.ts, como conjunto: los 10 delegados con que un módulo responde a otro sin depender de
 * él. Reglas comunes: NestJS los puede inyectar, cada instancia es independiente y el último registro gana.
 */
type Delegado = { registrar(r: unknown): void };
const CLASES = Object.entries(registros) as [string, new () => Delegado][];

describe('[Compartido][Menor][Fast] Delegados de integración entre módulos', () => {
  it('son 10 y NestJS puede inyectarlos', () => {
    expect(CLASES).toHaveLength(10);
    for (const [nombre, Clase] of CLASES) {
      expect(nombre).toMatch(/^Registro\w+Delegado$/);
      expect(Reflect.getMetadata(INJECTABLE_WATERMARK, Clase), nombre).toBe(true);
    }
  });

  it('registrar en uno no afecta a otro de la misma clase', async () => {
    const a = new registros.RegistroMaestriaDelegado();
    const b = new registros.RegistroMaestriaDelegado();
    a.registrar({ maestriasDe: async () => ({ LIT: 90 }) });
    expect([await a.maestriasDe('e-1'), await b.maestriasDe('e-1')]).toEqual([{ LIT: 90 }, null]);
  });

  it('si un módulo se registra dos veces, responde el último', async () => {
    const delegado = new registros.RegistroHistorialLecturaDelegado();
    delegado.registrar({ historialDe: async () => [] });
    delegado.registrar({ historialDe: async () => [{ sesionId: 'nueva' }] as never });
    expect(await delegado.historialDe('e-1', 1)).toEqual([{ sesionId: 'nueva' }]);
  });
});
