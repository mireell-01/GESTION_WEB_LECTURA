import { describe, expect, it, vi } from 'vitest';

import { IdentidadLectoresIam } from '../../../../src/modules/contenido/infrastructure/identidad/identidad-lectores-iam';
import { IamFacade } from '../../../../src/modules/iam/public-api';

/**
 * Nivel 1 — identidad-lectores-iam.ts: el adaptador anticorrupción hacia IAM. Lo único que la biblioteca necesita es el
 * rango de edad, y solo de un perfil activo (un perfil desactivado no explora la biblioteca). Doble: fachada espía.
 */
function adaptador(estudiantes: { id: string; rangoEdad: string; activo: boolean }[]) {
  const iam = { resumenEstudiantes: vi.fn(async (ids: string[]) => estudiantes.filter((e) => ids.includes(e.id))) };
  return { iam, identidad: new IdentidadLectoresIam(iam as unknown as IamFacade) };
}

describe('[Contenido][Core][Fast] IdentidadLectoresIam', () => {
  it('pregunta a IAM solo por ese niño y devuelve su rango de edad', async () => {
    const { iam, identidad } = adaptador([{ id: 'ana', rangoEdad: 'R1', activo: true }]);
    expect(await identidad.rangoEdad('ana')).toBe('R1');
    expect(iam.resumenEstudiantes).toHaveBeenCalledWith(['ana']);
  });

  it('un perfil desactivado no tiene rango: no ve la biblioteca', async () => {
    const { identidad } = adaptador([{ id: 'ana', rangoEdad: 'R1', activo: false }]);
    expect(await identidad.rangoEdad('ana')).toBeNull();
  });

  it('un niño que IAM no conoce tampoco', async () => {
    expect(await adaptador([]).identidad.rangoEdad('nadie')).toBeNull();
  });
});
