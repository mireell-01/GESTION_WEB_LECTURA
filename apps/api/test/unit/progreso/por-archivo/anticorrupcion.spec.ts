import { describe, expect, it, vi } from 'vitest';

import type { EscuelaFacade } from '../../../../src/modules/escuela/public-api';
import type { IamFacade } from '../../../../src/modules/iam/public-api';
import { AsignacionesEscuela, IdentidadEstudiantesIam } from '../../../../src/modules/progreso/infrastructure/anticorrupcion';

/**
 * Nivel 1 — anticorrupcion.ts: Progreso traduce lo que le dan IAM y Escuela a su propio idioma. Un perfil inactivo o
 * que no existe no tiene rango (no se le recomienda nada) y las asignaciones van de la más próxima a vencer a la más
 * lejana, sin datos de más.
 */
const resumen = (activo: boolean) => ({
  id: 'nino-1', alias: 'Lucía', avatar: 'zorro', rangoEdad: 'R2' as const, activo, bloqueado: false, cuentaResponsableId: 'fam', familiaresVinculados: 0,
});
const iam = (resumenEstudiantes: () => Promise<unknown>) => new IdentidadEstudiantesIam({ resumenEstudiantes } as unknown as IamFacade);

describe('[Progreso][Core][Fast] Anticorrupción hacia IAM y Escuela', () => {
  it('el rango de edad es el del perfil activo', async () => {
    const pedir = vi.fn(async () => [resumen(true)]);
    expect(await iam(pedir).rangoDe('nino-1')).toBe('R2');
    expect(pedir).toHaveBeenCalledWith(['nino-1']);
  });

  it('inactivo, inexistente o si IAM falla: sin rango', async () => {
    expect(await iam(async () => [resumen(false)]).rangoDe('nino-1')).toBeNull();
    expect(await iam(async () => []).rangoDe('nino-1')).toBeNull();
    expect(await iam(async () => { throw new Error('caído'); }).rangoDe('nino-1')).toBeNull();
  });

  it('las asignaciones van de la más próxima a vencer a la más lejana, sin aula ni fecha', async () => {
    const misiones = [
      { id: 'a-2', tipo: 'MISION', contenidoId: 'm-1', titulo: 'El bosque', fechaLimite: '2026-11-20', aula: '3.° B' },
      { id: 'a-1', tipo: 'LECTURA', contenidoId: 'l-1', titulo: 'El zorro', fechaLimite: '2026-11-05', aula: '3.° B' },
    ];
    const escuela = { misionesDelDocente: vi.fn(async () => misiones) } as unknown as EscuelaFacade;
    expect(await new AsignacionesEscuela(escuela).vigentes('nino-1')).toEqual([
      { asignacionId: 'a-1', tipo: 'LECTURA', contenidoId: 'l-1', titulo: 'El zorro' },
      { asignacionId: 'a-2', tipo: 'MISION', contenidoId: 'm-1', titulo: 'El bosque' },
    ]);
    expect(misiones[0]?.id).toBe('a-2');
  });
});
