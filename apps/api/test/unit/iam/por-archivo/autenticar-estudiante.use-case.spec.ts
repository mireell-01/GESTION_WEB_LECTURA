import { describe, expect, it } from 'vitest';

import { AutenticarEstudianteUseCase } from '../../../../src/modules/iam/application/use-cases/autenticar-estudiante.use-case';
import { VincularDispositivoUseCase } from '../../../../src/modules/iam/application/use-cases/vincular-dispositivo.use-case';
import { PerfilBloqueadoError } from '../../../../src/modules/iam/domain/errors/perfil-bloqueado-error';
import { PinIncorrectoError } from '../../../../src/modules/iam/domain/errors/pin-incorrecto-error';
import { EVENTOS_IAM } from '../../../../src/modules/iam/domain/events/eventos-iam';
import { ProhibidoError } from '../../../../src/modules/shared-kernel/public-api';
import { crearEntorno, cuentaActiva, perfilEstudiante } from '../dobles';

/**
 * Nivel 1 — autenticar-estudiante.use-case.ts (RF-006, RN-03, RN-04): el niño entra con avatar y PIN solo desde una
 * tablet activada para su familia o su aula. Valores límite del bloqueo: 4.º fallo avisa, 5.º bloquea.
 */
async function preparar() {
  const e = crearEntorno();
  const familia = await cuentaActiva(e, { rol: 'FAMILIAR' });
  const nino = await perfilEstudiante(e, familia.id, { alias: 'Diego', pin: '2580' });
  const activar = new VincularDispositivoUseCase(e.cuentas, e.dispositivos, e.contextoAula, e.tokens, e.bus, e.generarId, e.reloj.ahora);
  const { tokenDispositivo } = await activar.ejecutar({ cuentaId: familia.id, nombre: '' });
  const caso = new AutenticarEstudianteUseCase(e.perfiles, e.vinculos, e.dispositivos, e.contextoAula, e.hash, e.tokens, e.emisor, e.bus, e.reloj.ahora);
  const entrar = (pin: string, perfilId = nino.id, token = tokenDispositivo) => caso.ejecutar({ perfilId, pin, tokenDispositivo: token });
  return { e, familia, nino, activar, entrar };
}

describe('[IAM][Core][Fast] AutenticarEstudiante (RN-03, RN-04)', () => {
  it('con su PIN entra a su área de estudiante', async () => {
    const { entrar } = await preparar();
    expect((await entrar('2580')).rutaInicial).toBe('/estudiante');
  });

  it('cada fallo dice cuántos intentos quedan; el 5.º bloquea 15 minutos y avisa', async () => {
    const { e, entrar } = await preparar();
    for (let restantes = 4; restantes >= 1; restantes--) {
      await expect(entrar('0001')).rejects.toMatchObject({ detalle: { intentosRestantes: restantes } });
    }
    await expect(entrar('0001')).rejects.toBeInstanceOf(PerfilBloqueadoError);
    expect(e.bus.nombres()).toContain(EVENTOS_IAM.ESTUDIANTE_BLOQUEADO);
    await expect(entrar('2580')).rejects.toBeInstanceOf(PerfilBloqueadoError);
    e.reloj.avanzarMin(15);
    await expect(entrar('2580')).resolves.toBeTruthy();
  });

  it('un PIN correcto reinicia la cuenta de fallos', async () => {
    const { nino, entrar } = await preparar();
    await entrar('0001').catch(() => undefined);
    await entrar('2580');
    expect(nino.intentosFallidos).toBe(0);
  });

  it('un perfil desactivado responde "PIN incorrecto" aunque el PIN sea el suyo (no revela por qué)', async () => {
    const { nino, entrar } = await preparar();
    nino.desactivar();
    await expect(entrar('2580')).rejects.toBeInstanceOf(PinIncorrectoError);
  });

  it('un perfil que no existe no pertenece a la familia de la tablet', async () => {
    const { entrar } = await preparar();
    await expect(entrar('2580', 'no-existe')).rejects.toBeInstanceOf(ProhibidoError);
  });

  it('sin tablet activada (o con el token de otra) no deja entrar', async () => {
    const { entrar } = await preparar();
    await expect(entrar('2580', undefined, 'token-falso')).rejects.toThrow('Esta tablet no está activada');
  });

  it('la tablet de una familia no sirve para niños de otra familia', async () => {
    const { e, entrar } = await preparar();
    const otra = await cuentaActiva(e, { rol: 'FAMILIAR' });
    const ajeno = await perfilEstudiante(e, otra.id, { alias: 'Ajeno' });
    await expect(entrar('2580', ajeno.id)).rejects.toThrow('no está activada para tu familia');
  });

  it('un niño acompañado por la familia (vínculo) sí puede entrar desde su tablet', async () => {
    const { e, familia, entrar } = await preparar();
    const otra = await cuentaActiva(e, { rol: 'FAMILIAR' });
    const sobrina = await perfilEstudiante(e, otra.id, { alias: 'Ana', pin: '3691' });
    await e.vinculos.agregar({ id: 'v', perfilId: sobrina.id, cuentaId: familia.id, origen: 'INVITACION_FAMILIAR', vinculadoEn: e.reloj.ahora() });
    expect((await entrar('3691', sobrina.id)).rol).toBe('ESTUDIANTE');
  });

  it('en la tablet de un aula solo entran sus estudiantes matriculados', async () => {
    const { e, nino, activar, entrar } = await preparar();
    const docente = await cuentaActiva(e, { rol: 'DOCENTE' });
    e.contextoAula.agregarAula('a-1', { docenteId: docente.id, estudiantes: [nino.id] });
    const { tokenDispositivo } = await activar.ejecutar({ cuentaId: docente.id, nombre: '', aulaId: 'a-1' });
    await expect(entrar('2580', nino.id, tokenDispositivo)).resolves.toBeTruthy();

    const familia2 = await cuentaActiva(e, { rol: 'FAMILIAR' });
    const fuera = await perfilEstudiante(e, familia2.id, { alias: 'Fuera', pin: '3691' });
    await expect(entrar('3691', fuera.id, tokenDispositivo)).rejects.toBeInstanceOf(ProhibidoError);
    e.contextoAula.archivar('a-1');
    await expect(entrar('2580', nino.id, tokenDispositivo)).rejects.toThrow('No perteneces a esta aula');
  });
});
