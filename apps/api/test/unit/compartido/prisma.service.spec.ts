import { INJECTABLE_WATERMARK } from '@nestjs/common/constants';
import { PrismaClient } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';

import { PrismaService } from '../../../src/modules/shared-kernel/infrastructure/prisma.service';

/**
 * Nivel 1 — prisma.service.ts: el único cliente de base de datos de la aplicación (ADR-004). Es inyectable y, al
 * apagarse la API, cierra la conexión (no deja conexiones colgadas en PostgreSQL). No se conecta al crearse.
 */
describe('[Compartido][Menor][Fast] PrismaService', () => {
  it('es un cliente Prisma inyectable', () => {
    expect(new PrismaService()).toBeInstanceOf(PrismaClient);
    expect(Reflect.getMetadata(INJECTABLE_WATERMARK, PrismaService)).toBe(true);
  });

  it('al apagarse el módulo, se desconecta', async () => {
    const servicio = new PrismaService();
    const desconectar = vi.spyOn(servicio, '$disconnect').mockResolvedValue(undefined);
    await servicio.onModuleDestroy();
    expect(desconectar).toHaveBeenCalledOnce();
  });
});
