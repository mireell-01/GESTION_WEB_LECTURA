import { describe, expect, it } from 'vitest';

import { CrearAulaUseCase } from '../../../../src/modules/escuela/application/use-cases/crear-aula.use-case';
import { EVENTOS_ESCUELA } from '../../../../src/modules/escuela/domain/events/eventos-escuela';
import { crearEntornoEscuela } from '../dobles';

/**
 * Nivel 1 — crear-aula.use-case.ts (RF-014, RN-01): crea el aula con un código único y registra el consentimiento
 * institucional firmado por la autoridad del colegio.
 */
const datos = { docenteId: 'doc', nombre: 'magicos', grado: '3', anioLectivo: 2026, institucion: 'IE 38001', autoridadConsentimiento: 'Dir. Ruiz' };

describe('[Escuela][Core][Fast] CrearAula (RF-014, RN-01)', () => {
  it('crea el aula activa, registra el consentimiento institucional y avisa con su código', async () => {
    const e = crearEntornoEscuela();
    const caso = new CrearAulaUseCase(e.aulas, e.identidad, e.bus, e.aleatorio, e.generarId, e.reloj.ahora);
    const vista = await caso.ejecutar(datos);
    expect(vista).toMatchObject({ nombre: 'magicos', estado: 'ACTIVA', totalEstudiantes: 0 });
    expect(vista.codigo).toMatch(/^[A-Z2-9]{6}$/);
    expect(e.identidad.consentimientos).toEqual([{ docenteId: 'doc', aulaId: vista.id, otorganteNombre: 'Dir. Ruiz' }]);
    expect(e.bus.publicados[0]).toMatchObject({ nombreEvento: EVENTOS_ESCUELA.AULA_CREADA, datos: { codigo: vista.codigo } });
  });

  it('si el código sale repetido, genera otro hasta que sea único', async () => {
    const e = crearEntornoEscuela();
    const caso = new CrearAulaUseCase(e.aulas, e.identidad, e.bus, e.aleatorio, e.generarId, e.reloj.ahora);
    e.encolarAleatorios([0, 0, 0, 0, 0, 0]);
    const primera = await caso.ejecutar(datos);
    e.encolarAleatorios([0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1]);
    const segunda = await caso.ejecutar(datos);
    expect(primera.codigo).toBe('AAAAAA');
    expect(segunda.codigo).toBe('BBBBBB');
  });
});
