import { describe, expect, it, vi } from 'vitest';

import { DiagnosticoInicialRegistro } from '../../../../src/modules/diagnostico/infrastructure/diagnostico-inicial-registro';
import { calcularResultado } from '../../../../src/modules/diagnostico/domain/services/calculo-nivel';
import { RegistroDiagnosticoInicialDelegado } from '../../../../src/modules/shared-kernel/infrastructure/registros-integracion';
import type { PrismaService } from '../../../../src/modules/shared-kernel/public-api';

/**
 * Nivel 1 — diagnostico-inicial-registro.ts (RN-05, RF-033): Aventura pregunta por el reto inicial del niño. Solo con el
 * reto terminado recibe sus maestrías; si no, el mapa sigue cerrado.
 */
const resultado = { habilidades: calcularResultado([{ habilidad: 'LIT', nivelDificultad: 1, esCorrecta: true }]), aciertos: 1, total: 1 };
const fila = (estado: string, conResultado = true) => ({
  id: 'diag-1', estudianteId: 'nino-1', tipo: 'INICIAL', secuencia: 1, estado, rangoEdad: 'R2', totalItems: 15, asignadoPor: null,
  respuestas: [], resultado: conResultado ? resultado : null, iniciadoEn: null, pausadoEn: null, finalizadoEn: null,
});

function preparar(devuelve: unknown) {
  const prisma = { diagnostico: { findUnique: vi.fn(async () => devuelve) } };
  const registro = new RegistroDiagnosticoInicialDelegado();
  new DiagnosticoInicialRegistro(prisma as unknown as PrismaService, registro).onModuleInit();
  return { prisma, registro };
}

describe('[Diagnostico][Core][Fast] El reto inicial, para Aventura (RN-05)', () => {
  it('terminado: las maestrías y las preguntas por habilidad, con el id del reto', async () => {
    const { prisma, registro } = preparar(fila('FINALIZADO'));
    expect(await registro.resultadoDe('nino-1')).toEqual({
      estado: 'FINALIZADO',
      maestrias: { LIT: 90, INF: 0, VOC: 0, CRI: 0, ARG: 0 },
      items: { LIT: 1, INF: 0, VOC: 0, CRI: 0, ARG: 0 },
      diagnosticoId: 'diag-1',
    });
    expect(prisma.diagnostico.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { estudianteId_tipo_secuencia: { estudianteId: 'nino-1', tipo: 'INICIAL', secuencia: 1 } } }),
    );
  });

  it('sin reto, a medias o sin resultado guardado: pendiente', async () => {
    for (const devuelve of [null, fila('EN_CURSO'), fila('PAUSADO'), fila('FINALIZADO', false)]) {
      expect(await preparar(devuelve).registro.resultadoDe('nino-1')).toEqual({ estado: 'PENDIENTE' });
    }
  });
});
