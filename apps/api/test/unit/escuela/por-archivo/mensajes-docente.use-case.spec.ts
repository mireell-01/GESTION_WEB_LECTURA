import { describe, expect, it } from 'vitest';

import { MAX_ENVIOS_POR_DIA, MensajesDocenteUseCase } from '../../../../src/modules/escuela/application/use-cases/mensajes-docente.use-case';
import { DemasiadosMensajesError } from '../../../../src/modules/escuela/domain/errors/errores-escuela';
import { NoEncontradoError } from '../../../../src/modules/shared-kernel/public-api';
import { aulaDe, crearEntornoEscuela, estudianteEn, MensajesEnMemoria } from '../dobles';

/**
 * Nivel 1 — mensajes-docente.use-case.ts: tope de 30 envíos por día de Lima (se reinicia a la medianoche de Lima),
 * a quién se muestra cada envío y qué ve el niño. Doble: MensajesEnMemoria.
 */
async function preparar() {
  const e = crearEntornoEscuela();
  const aula = await aulaDe(e, 'doc', { nombre: 'magicos' });
  const ana = await estudianteEn(e, aula, 'Ana', 'zorro');
  const beto = await estudianteEn(e, aula, 'Beto', 'panda');
  const mensajes = new MensajesEnMemoria();
  const caso = new MensajesDocenteUseCase(e.aulas, e.matriculas, mensajes, e.identidad, e.bus, e.generarId, e.reloj.ahora);
  return { e, aula, ana, beto, mensajes, caso };
}

describe('[Escuela][Menor][Fast] MensajesDocente: tope diario en hora de Lima', () => {
  it('admite 30 envíos al día; el 31.º se rechaza', async () => {
    const { aula, caso } = await preparar();
    expect(MAX_ENVIOS_POR_DIA).toBe(30);
    for (let i = 0; i < 30; i++) await caso.enviar({ docenteId: 'doc', aulaId: aula.id, sticker: 'SOL', texto: `Mensaje ${i}` });
    await expect(caso.enviar({ docenteId: 'doc', aulaId: aula.id, sticker: 'SOL', texto: 'Uno más' })).rejects.toBeInstanceOf(DemasiadosMensajesError);
  });

  it('el tope se reinicia a la medianoche de Lima (05:00 UTC), no a la de UTC', async () => {
    const { e, aula, caso } = await preparar();
    e.reloj.actual = new Date('2026-10-16T04:30:00Z'); // 23:30 del 15 en Lima
    for (let i = 0; i < 30; i++) await caso.enviar({ docenteId: 'doc', aulaId: aula.id, sticker: 'SOL', texto: `Mensaje ${i}` });
    e.reloj.actual = new Date('2026-10-16T04:59:00Z');
    await expect(caso.enviar({ docenteId: 'doc', aulaId: aula.id, sticker: 'SOL', texto: 'Aún es el 15' })).rejects.toBeInstanceOf(DemasiadosMensajesError);
    e.reloj.actual = new Date('2026-10-16T05:00:00Z');
    await expect(caso.enviar({ docenteId: 'doc', aulaId: aula.id, sticker: 'SOL', texto: 'Ya es el 16' })).resolves.toBeTruthy();
  });
});

describe('[Escuela][Menor][Fast] MensajesDocente: envíos y lo que ve cada niño', () => {
  it('el envío a toda el aula dice "Toda el aula"; el individual, el alias del niño', async () => {
    const { aula, ana, caso } = await preparar();
    const todos = await caso.enviar({ docenteId: 'doc', aulaId: aula.id, sticker: 'FIESTA', texto: '¡Bien!' });
    const uno = await caso.enviar({ docenteId: 'doc', aulaId: aula.id, estudianteId: ana, sticker: 'ESTRELLA', texto: '¡Genial, Ana!' });
    expect([todos.para, todos.total]).toEqual(['Toda el aula', 2]);
    expect([uno.para, uno.total, uno.leidos]).toEqual(['Ana', 1, 0]);
    expect((await caso.enviados({ docenteId: 'doc', aulaId: aula.id })).map((x) => x.para)).toEqual(['Ana', 'Toda el aula']);
  });

  it('el niño ve sus mensajes sin leer con el nombre del aula; al marcarlo leído, desaparece', async () => {
    const { aula, ana, beto, caso } = await preparar();
    await caso.enviar({ docenteId: 'doc', aulaId: aula.id, estudianteId: ana, sticker: 'SOL', texto: 'Para Ana' });
    const [mensaje] = await caso.paraEstudiante(ana);
    expect(mensaje).toMatchObject({ texto: 'Para Ana', sticker: 'SOL', aula: 'magicos' });
    expect(await caso.paraEstudiante(beto)).toEqual([]);
    expect(await caso.marcarLeido(ana, mensaje!.id)).toEqual({ leido: true });
    expect(await caso.paraEstudiante(ana)).toEqual([]);
  });

  it('un niño no puede marcar el mensaje de otro; sin aulas activas no ve nada', async () => {
    const { e, aula, ana, beto, caso } = await preparar();
    await caso.enviar({ docenteId: 'doc', aulaId: aula.id, estudianteId: ana, sticker: 'SOL', texto: 'Para Ana' });
    const [mensaje] = await caso.paraEstudiante(ana);
    await expect(caso.marcarLeido(beto, mensaje!.id)).rejects.toBeInstanceOf(NoEncontradoError);
    (await e.matriculas.buscar(aula.id, ana))!.retirar(e.reloj.ahora());
    expect(await caso.paraEstudiante(ana)).toEqual([]);
  });

  it('no envía a un estudiante que no es del aula', async () => {
    const { aula, caso } = await preparar();
    await expect(caso.enviar({ docenteId: 'doc', aulaId: aula.id, estudianteId: 'intruso', sticker: 'SOL', texto: 'Hola' })).rejects.toThrow('matriculado en esta aula');
  });
});
