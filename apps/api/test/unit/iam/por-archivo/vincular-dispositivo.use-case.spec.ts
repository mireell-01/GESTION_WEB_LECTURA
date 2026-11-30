import { describe, expect, it } from 'vitest';

import { VincularDispositivoUseCase } from '../../../../src/modules/iam/application/use-cases/vincular-dispositivo.use-case';
import { EVENTOS_IAM } from '../../../../src/modules/iam/domain/events/eventos-iam';
import { ErrorDeNegocio, ProhibidoError } from '../../../../src/modules/shared-kernel/public-api';
import { crearEntorno, cuentaActiva } from '../dobles';

/**
 * Nivel 1 — vincular-dispositivo.use-case.ts (RF-007, RN-04): la familia activa su tablet; la docente, la de un aula
 * suya y activa. Clases: familia · docente con su aula · docente sin aula · aula ajena · aula archivada · cuenta inactiva.
 */
function preparar() {
  const e = crearEntorno();
  const caso = new VincularDispositivoUseCase(e.cuentas, e.dispositivos, e.contextoAula, e.tokens, e.bus, e.generarId, e.reloj.ahora);
  return { e, caso };
}

describe('[IAM][Core][Fast] VincularDispositivo (RN-04)', () => {
  it('una familia activa su tablet por 30 días; solo se guarda la huella del token', async () => {
    const { e, caso } = preparar();
    const familia = await cuentaActiva(e, { rol: 'FAMILIAR' });
    const r = await caso.ejecutar({ cuentaId: familia.id, nombre: 'Tablet de casa' });
    expect(r.contexto).toEqual({ tipo: 'FAMILIA', nombre: 'Tu familia' });
    expect(r.expiraEn).toBe(new Date(e.reloj.ahora().getTime() + 30 * 86_400_000).toISOString());
    const [d] = [...e.dispositivos.filas.values()];
    expect(d!.propsSnapshot.hashToken).toBe(`huella(${r.tokenDispositivo})`);
    expect(e.bus.publicados[0]).toMatchObject({ nombreEvento: EVENTOS_IAM.DISPOSITIVO_VINCULADO, datos: { tipo: 'FAMILIA' } });
  });

  it('una docente activa la tablet de su aula', async () => {
    const { e, caso } = preparar();
    const docente = await cuentaActiva(e, { rol: 'DOCENTE' });
    e.contextoAula.agregarAula('a-1', { docenteId: docente.id, nombre: 'magicos' });
    const r = await caso.ejecutar({ cuentaId: docente.id, nombre: '', aulaId: 'a-1' });
    expect(r.contexto).toEqual({ tipo: 'AULA', nombre: 'magicos' });
    expect(e.bus.publicados[0]).toMatchObject({ datos: { tipo: 'AULA', aulaId: 'a-1' } });
  });

  it('una docente sin elegir aula recibe un aviso para elegirla', async () => {
    const { e, caso } = preparar();
    const docente = await cuentaActiva(e, { rol: 'DOCENTE' });
    await expect(caso.ejecutar({ cuentaId: docente.id, nombre: '' })).rejects.toThrow('Elige el aula');
  });

  it('no deja activar un aula ajena, archivada o inexistente (y no revela cuál es el caso)', async () => {
    const { e, caso } = preparar();
    const docente = await cuentaActiva(e, { rol: 'DOCENTE' });
    e.contextoAula.agregarAula('ajena', { docenteId: 'otra-docente' });
    e.contextoAula.agregarAula('archivada', { docenteId: docente.id, activa: false });
    for (const aulaId of ['ajena', 'archivada', 'no-existe']) {
      const error = await caso.ejecutar({ cuentaId: docente.id, nombre: '', aulaId }).catch((err: ErrorDeNegocio) => err);
      expect(error).toMatchObject({ tipo: 'NO_ENCONTRADO', message: 'No encontramos esa aula entre tus aulas activas' });
    }
  });

  it('un familiar no puede activar la tablet de un aula', async () => {
    const { e, caso } = preparar();
    const familia = await cuentaActiva(e, { rol: 'FAMILIAR' });
    e.contextoAula.agregarAula('a-1', { docenteId: familia.id });
    await expect(caso.ejecutar({ cuentaId: familia.id, nombre: '', aulaId: 'a-1' })).rejects.toMatchObject({ tipo: 'NO_ENCONTRADO' });
  });

  it('una cuenta sin verificar o inexistente no puede activar nada', async () => {
    const { e, caso } = preparar();
    const pendiente = await cuentaActiva(e, { rol: 'FAMILIAR', verificada: false });
    for (const id of [pendiente.id, 'nadie']) {
      await expect(caso.ejecutar({ cuentaId: id, nombre: '' })).rejects.toBeInstanceOf(ProhibidoError);
    }
  });
});
