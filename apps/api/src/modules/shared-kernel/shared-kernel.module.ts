import { Global, Module } from '@nestjs/common';

import { PREGUNTA_EN_CURSO, RESPUESTAS_ABIERTAS } from './application/asistencia-lectura';
import { BUS_EVENTOS } from './application/bus-eventos';
import { CATALOGO_ASIGNABLE } from './application/catalogo-asignable';
import { CONTEXTO_AULA } from './application/contexto-aula';
import { FICHAS_LECTURA } from './application/fichas-lectura';
import { HISTORIAL_LECTURA } from './application/historial-lectura';
import { LECTURAS_REALIZADAS, MUNDOS_COMPLETADOS } from './application/logros-lector';
import { NIVEL_LECTOR } from './application/nivel-lector';
import { AVANCE_LECTURAS, DIAGNOSTICO_INICIAL, MAESTRIA_LECTOR, MISION_EN_CURSO } from './application/progreso-lector';
import { RECOLECTOR_DATOS } from './application/recolector-datos';
import { BusEventosOutbox } from './infrastructure/bus-eventos-outbox';
import { RegistroCatalogoAsignableMemoria } from './infrastructure/catalogo-asignable-registro';
import { RegistroContextoAulaDelegado } from './infrastructure/contexto-aula-registro';
import { RegistroNivelLectorDelegado } from './infrastructure/nivel-lector-registro';
import { PrismaService } from './infrastructure/prisma.service';
import { RecolectorDatosMemoria } from './infrastructure/recolector-datos-memoria';
import {
  RegistroAvanceLecturasDelegado,
  RegistroDiagnosticoInicialDelegado,
  RegistroFichasLecturaDelegado,
  RegistroHistorialLecturaDelegado,
  RegistroLecturasRealizadasDelegado,
  RegistroMaestriaDelegado,
  RegistroMisionEnCursoDelegado,
  RegistroMundosCompletadosDelegado,
  RegistroPreguntaEnCursoDelegado,
  RegistroRespuestasAbiertasDelegado,
} from './infrastructure/registros-integracion';
import { SaludController } from './interface/salud.controller';

/**
 * Shared Kernel: abstracciones compartidas entre módulos (eventos, persistencia, autorización,
 * contexto de aula, catálogo asignable). Es global para que cada módulo las reciba sin importarlo.
 */
@Global()
@Module({
  // El pulso de la API (GET /api/v1/salud) para el vigilante del servidor.
  controllers: [SaludController],
  providers: [
    PrismaService,
    BusEventosOutbox,
    { provide: BUS_EVENTOS, useExisting: BusEventosOutbox },
    { provide: RECOLECTOR_DATOS, useClass: RecolectorDatosMemoria },
    { provide: CONTEXTO_AULA, useClass: RegistroContextoAulaDelegado },
    { provide: CATALOGO_ASIGNABLE, useClass: RegistroCatalogoAsignableMemoria },
    { provide: NIVEL_LECTOR, useClass: RegistroNivelLectorDelegado },
    // Módulo 4: lo que Aventura necesita de Contenido y de los Módulos 5, 6 y 7.
    { provide: FICHAS_LECTURA, useClass: RegistroFichasLecturaDelegado },
    { provide: DIAGNOSTICO_INICIAL, useClass: RegistroDiagnosticoInicialDelegado },
    { provide: MAESTRIA_LECTOR, useClass: RegistroMaestriaDelegado },
    { provide: AVANCE_LECTURAS, useClass: RegistroAvanceLecturasDelegado },
    // Módulo 7: lo que Progreso necesita de Aventura para recomendar (RN-20).
    { provide: MISION_EN_CURSO, useClass: RegistroMisionEnCursoDelegado },
    // Módulo 8: lo que el Pasaporte del Lector muestra de Lectura y Aventura (RF-059).
    { provide: LECTURAS_REALIZADAS, useClass: RegistroLecturasRealizadasDelegado },
    { provide: MUNDOS_COMPLETADOS, useClass: RegistroMundosCompletadosDelegado },
    // Módulo 9: el historial de lecturas del estudiante para el detalle docente (RF-064).
    { provide: HISTORIAL_LECTURA, useClass: RegistroHistorialLecturaDelegado },
    // Módulo 11: la pregunta en curso y las respuestas abiertas para el asistente de lectura.
    { provide: PREGUNTA_EN_CURSO, useClass: RegistroPreguntaEnCursoDelegado },
    { provide: RESPUESTAS_ABIERTAS, useClass: RegistroRespuestasAbiertasDelegado },
  ],
  exports: [
    PrismaService,
    BUS_EVENTOS,
    RECOLECTOR_DATOS,
    CONTEXTO_AULA,
    CATALOGO_ASIGNABLE,
    NIVEL_LECTOR,
    FICHAS_LECTURA,
    DIAGNOSTICO_INICIAL,
    MAESTRIA_LECTOR,
    AVANCE_LECTURAS,
    MISION_EN_CURSO,
    LECTURAS_REALIZADAS,
    MUNDOS_COMPLETADOS,
    HISTORIAL_LECTURA,
    PREGUNTA_EN_CURSO,
    RESPUESTAS_ABIERTAS,
  ],
})
export class SharedKernelModule {}
