import { describe, expect, it } from 'vitest';

import { Mision } from '../../../../src/modules/aventura/domain/entities/mision';
import { EVENTOS_AVENTURA } from '../../../../src/modules/aventura/domain/events/eventos-aventura';
import { crearEntornoAventura } from '../dobles';

/**
 * Nivel 1 — progreso.use-case.ts (RF-031 a RF-033, RN-09): el mapa avanza solo con los eventos de Diagnóstico, Lectura y
 * Progreso. Lo logrado no se pierde, las lecturas retiradas no cuentan y un mundo no se abre dos veces.
 */
const NINO = 'nino-1';

function preparar() {
  const e = crearEntornoAventura();
  e.identidad.rangos.set(NINO, 'R2');
  const mision = async (mundoId: string, orden: number, lecturaIds: string[]) => {
    const m = Mision.crear({ id: `m-${mundoId}-${orden}`, mundoId, rangoEdad: 'R2', orden, datos: { titulo: `Misión ${orden}`, descripcion: '', lecturaIds } });
    await e.repo.guardarMision(m);
    return m;
  };
  return { e, mision };
}

describe('[Aventura][Core][Fast] Progreso de la aventura por eventos (RF-031 a RF-033)', () => {
  it('el diagnóstico ubica al niño una sola vez', async () => {
    const { e } = preparar();
    await e.progreso.posicionarTrasDiagnostico(NINO, { LIT: 90, INF: 0, VOC: 90, CRI: 0, ARG: 0 });
    await e.progreso.posicionarTrasDiagnostico(NINO, { LIT: 0, INF: 0, VOC: 0, CRI: 0, ARG: 0 });
    expect((await e.repo.progreso(NINO))?.actual?.numero).toBe(2);
  });

  it('sin perfil o sin mapa, leer no hace nada', async () => {
    const { e, mision } = preparar();
    const lectura = e.fichas.publicar('A');
    await mision('mundo-1', 1, [lectura]);
    await e.progreso.registrarAvance('sin-perfil', lectura);
    await e.progreso.registrarAvance(NINO, lectura);
    expect(e.repo.estados.size).toBe(0);
  });

  it('una lectura retirada no impide completar la misión; completarla se anuncia una vez', async () => {
    const { e, mision } = preparar();
    await e.mapa.mapa(NINO);
    const [retirada, vigente] = [e.fichas.publicar('Retirada'), e.fichas.publicar('Vigente')];
    const m = await mision('mundo-1', 1, [retirada, vigente]);
    e.fichas.archivar(retirada);
    e.avance.marcar(NINO, vigente, 'FINALIZADA');
    await e.progreso.registrarAvance(NINO, vigente);
    await e.progreso.registrarAvance(NINO, vigente);
    expect(e.repo.estados.get(`${NINO}|${m.id}`)).toBe('COMPLETADA');
    expect(e.bus.nombres().filter((n) => n === EVENTOS_AVENTURA.MISION_COMPLETADA)).toHaveLength(1);
  });

  it('las misiones de un mundo bloqueado no avanzan aunque compartan la lectura', async () => {
    const { e, mision } = preparar();
    await e.mapa.mapa(NINO);
    const lectura = e.fichas.publicar('Compartida');
    await mision('mundo-1', 1, [lectura]);
    const bloqueada = await mision('mundo-2', 1, [lectura]);
    e.avance.marcar(NINO, lectura, 'EN_CURSO');
    await e.progreso.registrarAvance(NINO, lectura);
    expect(e.repo.estados.get(`${NINO}|m-mundo-1-1`)).toBe('EN_CURSO');
    expect(e.repo.estados.has(`${NINO}|${bloqueada.id}`)).toBe(false);
  });

  it('sin maestría conocida no se evalúa el desbloqueo', async () => {
    const { e } = preparar();
    await e.mapa.mapa(NINO);
    await e.progreso.evaluarDesbloqueo(NINO);
    expect(e.bus.publicados.filter((p) => p.nombreEvento === EVENTOS_AVENTURA.MUNDO_DESBLOQUEADO)).toEqual([]);
  });

  it('cumplido el umbral abre el siguiente y lo anuncia con los dos números; si otro evento ganó, no anuncia', async () => {
    const { e, mision } = preparar();
    await e.mapa.mapa(NINO);
    e.maestria.valores.set(NINO, { LIT: 80, INF: 10, VOC: 80, CRI: 10, ARG: 10 });
    for (const orden of [1, 2, 3]) {
      const m = await mision('mundo-1', orden, [e.fichas.publicar(`L${orden}`)]);
      await e.repo.guardarEstadoMision(NINO, m.id, 'COMPLETADA', e.reloj.ahora());
    }
    e.repo.otroEventoGanaElAvance = true;
    await e.progreso.evaluarDesbloqueo(NINO);
    expect(e.bus.publicados).toHaveLength(1);
    e.repo.otroEventoGanaElAvance = false;
    await e.progreso.evaluarDesbloqueo(NINO);
    expect(e.bus.publicados.at(-1)).toMatchObject({ nombreEvento: EVENTOS_AVENTURA.MUNDO_DESBLOQUEADO, datos: { estudianteId: NINO, mundoCompletado: 1, mundoDesbloqueado: 2 } });
    expect((await e.repo.progreso(NINO))?.actual?.numero).toBe(2);
  });
});
