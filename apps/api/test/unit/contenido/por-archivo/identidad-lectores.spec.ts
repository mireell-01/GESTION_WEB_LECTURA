import { describe, expect, it } from 'vitest';

import type { IdentidadLectores } from '../../../../src/modules/contenido/application/ports/identidad-lectores';
import { IdentidadLectoresIam } from '../../../../src/modules/contenido/infrastructure/identidad/identidad-lectores-iam';
import { IamFacade } from '../../../../src/modules/iam/public-api';
import { LectoresFalsos } from '../dobles';

/**
 * Nivel 1 — ports/identidad-lectores.ts: prueba de contrato del puerto. El doble de las pruebas de casos de uso y el
 * adaptador real hacia IAM responden igual: el rango de edad de un niño conocido, o null.
 */
const implementaciones: [string, () => IdentidadLectores][] = [
  [
    'doble en memoria',
    () => {
      const falsos = new LectoresFalsos();
      falsos.rangos.set('nino', 'R2');
      return falsos;
    },
  ],
  [
    'adaptador de IAM',
    () => {
      const iam = { resumenEstudiantes: async (ids: string[]) => ids.filter((x) => x === 'nino').map((id) => ({ id, rangoEdad: 'R2', activo: true })) };
      return new IdentidadLectoresIam(iam as unknown as IamFacade);
    },
  ],
];

describe('[Contenido][Menor][Fast] Contrato de IdentidadLectores', () => {
  it.each(implementaciones)('%s: da el rango de edad de un niño conocido', async (_nombre, crear) => {
    expect(await crear().rangoEdad('nino')).toBe('R2');
  });

  it.each(implementaciones)('%s: un niño desconocido no tiene rango (null)', async (_nombre, crear) => {
    expect(await crear().rangoEdad('desconocido')).toBeNull();
  });
});
