import { describe, expect, it } from 'vitest';

import { EVENTOS_AVENTURA } from '../../../../src/modules/aventura/domain/events/eventos-aventura';
import { Posicionamiento } from '../../../../src/modules/aventura/application/services/posicionamiento';
import { ProgresoAventura } from '../../../../src/modules/aventura/domain/entities/progreso-aventura';
import { crearEntornoAventura, MUNDOS } from '../dobles';

/**
 * Nivel 1 — services/posicionamiento.ts (RF-033, RN-05): la primera vez ubica al niño en su mundo inicial según el
 * diagnóstico; con el diagnóstico pendiente no hay mapa; si ya tenía mapa, no cambia.
 */
const NINO = 'nino-1';
const posicionamiento = (e: ReturnType<typeof crearEntornoAventura>) => new Posicionamiento(e.repo, e.diagnostico, e.bus, e.reloj.ahora);

describe('[Aventura][Core][Fast] Posición inicial en el mapa (RF-033, RN-05)', () => {
  it('con el diagnóstico pendiente no hay mapa ni se guarda nada', async () => {
    const e = crearEntornoAventura();
    e.diagnostico.resultados.set(NINO, { estado: 'PENDIENTE' });
    expect(await posicionamiento(e).progresoDe(NINO, MUNDOS)).toBeNull();
    expect(e.repo.progresos.size).toBe(0);
    expect(e.bus.publicados).toEqual([]);
  });

  it('con el diagnóstico: LIT y VOC en 65 o más empieza en el mundo 2 y se anuncia con su origen', async () => {
    const e = crearEntornoAventura();
    e.diagnostico.resultados.set(NINO, { estado: 'FINALIZADO', maestrias: { LIT: 65, INF: 10, VOC: 65, CRI: 10, ARG: 10 } });
    expect((await posicionamiento(e).progresoDe(NINO, MUNDOS))?.actual?.numero).toBe(2);
    expect(e.bus.publicados).toEqual([
      expect.objectContaining({ nombreEvento: EVENTOS_AVENTURA.ESTUDIANTE_POSICIONADO, agregadoId: NINO, datos: { estudianteId: NINO, mundoInicial: 2, origen: 'DIAGNOSTICO' } }),
    ]);
  });

  it('mientras no exista el módulo de diagnóstico, empieza en el mundo 1', async () => {
    const e = crearEntornoAventura();
    expect((await posicionamiento(e).progresoDe(NINO, MUNDOS))?.actual?.numero).toBe(1);
    expect(e.bus.publicados[0]?.datos).toMatchObject({ mundoInicial: 1, origen: 'SIN_DIAGNOSTICO' });
  });

  it('si ya tenía mapa, lo devuelve sin preguntar al diagnóstico ni anunciar nada', async () => {
    const e = crearEntornoAventura();
    await e.repo.crearProgreso(ProgresoAventura.posicionar(NINO, MUNDOS, 2, e.reloj.ahora()));
    e.diagnostico.resultados.set(NINO, { estado: 'PENDIENTE' });
    expect((await posicionamiento(e).progresoDe(NINO, MUNDOS))?.actual?.numero).toBe(2);
    expect(e.bus.publicados).toEqual([]);
  });

  it('dos pedidos a la vez: el segundo ve el mapa del primero y no se anuncia dos veces', async () => {
    const e = crearEntornoAventura();
    await posicionamiento(e).posicionar(NINO, MUNDOS, 1, 'SIN_DIAGNOSTICO');
    const segundo = await posicionamiento(e).posicionar(NINO, MUNDOS, 2, 'DIAGNOSTICO');
    expect(segundo.actual?.numero).toBe(1);
    expect(e.bus.publicados).toHaveLength(1);
  });
});
