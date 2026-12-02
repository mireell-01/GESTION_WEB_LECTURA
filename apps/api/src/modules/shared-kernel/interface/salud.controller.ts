import { Controller, Get, Header, Logger, ServiceUnavailableException } from '@nestjs/common';

import { PrismaService } from '../infrastructure/prisma.service';
import { redactar } from '../infrastructure/redaccion';
import { Publico } from './autorizacion';

/** Si PostgreSQL no contesta en este tiempo, se considera caído. */
const ESPERA_MAXIMA_MS = 3_000;

export interface EstadoSalud {
  estado: 'ok';
  baseDeDatos: 'ok';
}

/** Promesa que se rinde a los `ms` milisegundos. */
function conPlazo<T>(promesa: Promise<T>, ms: number): Promise<T> {
  let reloj: NodeJS.Timeout | undefined;
  const plazo = new Promise<never>((_, rechazar) => {
    reloj = setTimeout(() => rechazar(new Error(`sin respuesta en ${ms} ms`)), ms);
  });
  return Promise.race([promesa, plazo]).finally(() => clearTimeout(reloj));
}

/**
 * El "pulso" de la API: `GET /api/v1/salud`. Un vigilante externo lo consulta cada pocos minutos y avisa
 * si deja de responder 200. Es público y no muestra datos: solo si la API y PostgreSQL están vivos.
 */
@Controller('salud')
export class SaludController {
  private readonly logger = new Logger('Salud');

  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @Publico()
  @Header('Cache-Control', 'no-store')
  async revisar(): Promise<EstadoSalud> {
    try {
      await conPlazo(this.prisma.$queryRaw`SELECT 1`, ESPERA_MAXIMA_MS);
    } catch (error) {
      this.logger.error(redactar(`PostgreSQL no responde: ${(error as Error).message}`));
      throw new ServiceUnavailableException('La base de datos no responde.');
    }
    return { estado: 'ok', baseDeDatos: 'ok' };
  }
}
