import { describe, expect, it } from 'vitest';

import { CASOS_USO_ASISTENTE } from '../../../../src/modules/asistente/application/casos-uso-asistente';
import { ActivacionUseCase } from '../../../../src/modules/asistente/application/use-cases/activacion.use-case';
import { BorradorUseCase } from '../../../../src/modules/asistente/application/use-cases/borrador.use-case';
import { ConversarUseCase } from '../../../../src/modules/asistente/application/use-cases/conversar.use-case';
import { crearCasosUsoAsistente } from '../../../../src/modules/asistente/infrastructure/asistente.providers';
import { PrismaConversacionRepository } from '../../../../src/modules/asistente/infrastructure/persistence/prisma-asistente-repositories';
import type { EscuelaFacade } from '../../../../src/modules/escuela/public-api';
import type { IamFacade } from '../../../../src/modules/iam/public-api';
import type { PrismaService, ResolutorPreguntaEnCurso, ResolutorRespuestasAbiertas } from '../../../../src/modules/shared-kernel/public-api';

/** Nivel 1 — casos-uso-asistente.ts: el catálogo que reciben los controladores y el trabajo de retención. */
describe('[Asistente][Menor][Fast] Catálogo de casos de uso del Asistente', () => {
  it('se inyecta con un símbolo propio', () => {
    expect(typeof CASOS_USO_ASISTENTE).toBe('symbol');
    expect(CASOS_USO_ASISTENTE.description).toBe('CASOS_USO_ASISTENTE');
  });

  it('el ensamblado entrega conversar, activación, borrador y la retención de 30 días', () => {
    const casos = crearCasosUsoAsistente(
      {} as PrismaService,
      {} as IamFacade,
      {} as EscuelaFacade,
      {} as ResolutorPreguntaEnCurso,
      {} as ResolutorRespuestasAbiertas,
    );
    expect(Object.keys(casos).sort()).toEqual(['activacion', 'borrador', 'conversar', 'retencion']);
    expect(casos.conversar).toBeInstanceOf(ConversarUseCase);
    expect(casos.activacion).toBeInstanceOf(ActivacionUseCase);
    expect(casos.borrador).toBeInstanceOf(BorradorUseCase);
    expect(casos.retencion).toBeInstanceOf(PrismaConversacionRepository);
  });
});
