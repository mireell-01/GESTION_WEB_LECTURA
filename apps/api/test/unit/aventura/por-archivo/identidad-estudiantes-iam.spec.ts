import { describe, expect, expectTypeOf, it, vi } from 'vitest';

import type { IdentidadEstudiantes } from '../../../../src/modules/aventura/application/ports/identidad-estudiantes';
import { IdentidadEstudiantesIam } from '../../../../src/modules/aventura/infrastructure/identidad/identidad-estudiantes-iam';
import type { IamFacade, ResumenEstudiante } from '../../../../src/modules/iam/public-api';
import type { RangoEdad } from '../../../../src/modules/shared-kernel/public-api';

/**
 * Nivel 1 — ports/identidad-estudiantes.ts e identidad/identidad-estudiantes-iam.ts: de IAM, Aventura solo pide la edad
 * del niño. Un perfil desactivado o que no existe no tiene mapa.
 */
const resumen = (activo: boolean, rangoEdad: RangoEdad = 'R2') => ({ id: 'nino-1', alias: 'Puma', avatar: 'a', rangoEdad, activo, bloqueado: false }) as ResumenEstudiante;
const conIam = (filas: ResumenEstudiante[]) => {
  const resumenEstudiantes = vi.fn(async () => filas);
  return { identidad: new IdentidadEstudiantesIam({ resumenEstudiantes } as unknown as IamFacade), resumenEstudiantes };
};

describe('[Aventura][Core][Fast] La edad del niño, desde IAM', () => {
  it('el puerto solo expone la edad (o null)', () => {
    expectTypeOf<IdentidadEstudiantes['rangoEdad']>().returns.resolves.toEqualTypeOf<RangoEdad | null>();
  });

  it('pregunta por ese niño y devuelve su edad si el perfil está activo', async () => {
    const { identidad, resumenEstudiantes } = conIam([resumen(true, 'R3')]);
    expect(await identidad.rangoEdad('nino-1')).toBe('R3');
    expect(resumenEstudiantes).toHaveBeenCalledWith(['nino-1']);
  });

  it('desactivado o inexistente: null', async () => {
    expect(await conIam([resumen(false)]).identidad.rangoEdad('nino-1')).toBeNull();
    expect(await conIam([]).identidad.rangoEdad('nadie')).toBeNull();
  });
});
