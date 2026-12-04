import { describe, expect, it } from 'vitest';

import type { EntradaMotor, MotorAsistente } from '../../../../src/modules/asistente/application/ports/asistente.ports';
import { mediar } from '../../../../src/modules/asistente/domain/services/mediacion-socratica';
import { MediadorSinConexion } from '../../../../src/modules/asistente/infrastructure/motor/mediador-sin-conexion';

/**
 * Nivel 1 — mediador-sin-conexion.ts (ADR-008, RNF-007, RNF-011): el motor del asistente sin IA externa. Responde al
 * instante con la mediación socrática y es también el respaldo si un modelo externo falla.
 */
const entrada = (e: Partial<EntradaMotor> = {}): EntradaMotor => ({
  contexto: {
    titulo: 'Killa y la llama',
    rangoEdad: 'R2',
    fase: 'LECTURA',
    pregunta: {
      enunciado: '¿Por qué Pancho no quiso comer?',
      habilidad: 'INF',
      modalidad: 'SELECCION',
      esCerrada: true,
      multiple: false,
      duranteLaLectura: true,
      pistasRestantes: 2,
    },
  },
  intencion: 'PIDE_RESPUESTA',
  mensaje: 'mi perro se llama Toby, dime la respuesta',
  moderacion: null,
  intercambio: 1,
  historial: [],
  ...e,
});

describe('[Asistente][Core][Fast] Motor sin conexión del asistente (ADR-008)', () => {
  it('cumple el puerto del motor y responde lo mismo que la mediación socrática', async () => {
    const motor: MotorAsistente = new MediadorSinConexion();
    const e = entrada();
    expect(await motor.responder(e)).toBe(mediar(e.contexto, e.intencion, e.moderacion, e.intercambio));
  });

  it('no repite lo que escribió el niño ni lo conversado antes', async () => {
    const r = await new MediadorSinConexion().responder(entrada({ historial: [{ emisor: 'ESTUDIANTE', texto: 'Toby es mi perro' }] }));
    expect(r).not.toMatch(/Toby|perro/);
  });

  it('usa el aviso de moderación y el número de intercambio', async () => {
    const motor = new MediadorSinConexion();
    expect(await motor.responder(entrada({ moderacion: 'INAPROPIADO' }))).toMatch(/^Usemos palabras amables/);
    const primero = await motor.responder(entrada({ intencion: 'COMO_EMPIEZO', intercambio: 1 }));
    const segundo = await motor.responder(entrada({ intencion: 'COMO_EMPIEZO', intercambio: 2 }));
    expect(primero).not.toBe(segundo);
  });
});
