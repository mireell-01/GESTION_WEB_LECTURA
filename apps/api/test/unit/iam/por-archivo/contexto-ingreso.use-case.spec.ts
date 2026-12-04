import { describe, expect, it } from 'vitest';

import { ContextoIngresoUseCase } from '../../../../src/modules/iam/application/use-cases/contexto-ingreso.use-case';
import { VincularDispositivoUseCase } from '../../../../src/modules/iam/application/use-cases/vincular-dispositivo.use-case';
import { ProhibidoError } from '../../../../src/modules/shared-kernel/public-api';
import { crearEntorno, cuentaActiva, perfilEstudiante } from '../dobles';

/**
 * Nivel 1 — contexto-ingreso.use-case.ts (RF-007, RN-04, CR-01): qué avatares muestra la tablet.
 * Partición: sin activar · vencida · familia (propios + vinculados) · aula activa · aula archivada.
 */
function preparar() {
  const e = crearEntorno();
  const activar = new VincularDispositivoUseCase(e.cuentas, e.dispositivos, e.contextoAula, e.tokens, e.bus, e.generarId, e.reloj.ahora);
  const caso = new ContextoIngresoUseCase(e.perfiles, e.vinculos, e.dispositivos, e.contextoAula, e.tokens, e.reloj.ahora);
  return { e, activar, caso };
}

describe('[IAM][Core][Fast] ContextoIngreso: avatares de la tablet (RN-04)', () => {
  it('la tablet de una familia muestra sus hijos activos y los que acompaña, en orden alfabético', async () => {
    const { e, activar, caso } = preparar();
    const familia = await cuentaActiva(e, { rol: 'FAMILIAR' });
    const otra = await cuentaActiva(e, { rol: 'FAMILIAR' });
    await perfilEstudiante(e, familia.id, { alias: 'Diego', avatar: 'leon' });
    const dormido = await perfilEstudiante(e, familia.id, { alias: 'Beto' });
    dormido.desactivar();
    const sobrina = await perfilEstudiante(e, otra.id, { alias: 'Ana', avatar: 'koala' });
    await e.vinculos.agregar({ id: 'v', perfilId: sobrina.id, cuentaId: familia.id, origen: 'INVITACION_DOCENTE', vinculadoEn: e.reloj.ahora() });

    const { tokenDispositivo } = await activar.ejecutar({ cuentaId: familia.id, nombre: '' });
    const r = await caso.deDispositivo(tokenDispositivo);
    expect(r.contexto).toEqual({ tipo: 'FAMILIA', nombre: 'Tu familia' });
    expect(r.estudiantes.map((x) => x.alias)).toEqual(['Ana', 'Diego']);
    expect(r.estudiantes[0]).toEqual({ id: sobrina.id, alias: 'Ana', avatar: 'koala' });
  });

  it('la tablet de un aula muestra solo a sus estudiantes matriculados', async () => {
    const { e, activar, caso } = preparar();
    const docente = await cuentaActiva(e, { rol: 'DOCENTE' });
    const familia = await cuentaActiva(e, { rol: 'FAMILIAR' });
    const mateo = await perfilEstudiante(e, familia.id, { alias: 'Mateo' });
    await perfilEstudiante(e, familia.id, { alias: 'Fuera del aula' });
    e.contextoAula.agregarAula('a-1', { docenteId: docente.id, nombre: 'magicos', estudiantes: [mateo.id] });

    const { tokenDispositivo } = await activar.ejecutar({ cuentaId: docente.id, nombre: '', aulaId: 'a-1' });
    const r = await caso.deDispositivo(tokenDispositivo);
    expect(r.contexto).toEqual({ tipo: 'AULA', nombre: 'magicos' });
    expect(r.estudiantes.map((x) => x.alias)).toEqual(['Mateo']);
  });

  it('si el aula se archivó, la tablet deja de mostrar avatares', async () => {
    const { e, activar, caso } = preparar();
    const docente = await cuentaActiva(e, { rol: 'DOCENTE' });
    e.contextoAula.agregarAula('a-1', { docenteId: docente.id });
    const { tokenDispositivo } = await activar.ejecutar({ cuentaId: docente.id, nombre: '', aulaId: 'a-1' });
    e.contextoAula.archivar('a-1');
    await expect(caso.deDispositivo(tokenDispositivo)).rejects.toThrow('no está activada');
  });

  it('sin token, con uno desconocido o vencido (30 días) pide activar la tablet', async () => {
    const { e, activar, caso } = preparar();
    const familia = await cuentaActiva(e, { rol: 'FAMILIAR' });
    const { tokenDispositivo } = await activar.ejecutar({ cuentaId: familia.id, nombre: '' });
    await expect(caso.deDispositivo(undefined)).rejects.toBeInstanceOf(ProhibidoError);
    await expect(caso.deDispositivo('desconocido')).rejects.toBeInstanceOf(ProhibidoError);
    e.reloj.avanzarMin(30 * 24 * 60);
    await expect(caso.deDispositivo(tokenDispositivo)).rejects.toThrow('Pide a tu profe o a tu familia que la active');
  });
});
