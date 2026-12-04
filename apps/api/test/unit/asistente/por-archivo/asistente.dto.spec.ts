import { describe, expect, it } from 'vitest';

import { ATAJOS, MAX_CARACTERES_MENSAJE } from '../../../../src/modules/asistente/application/dto/asistente.dto';
import { ATAJOS as ATAJOS_DOMINIO } from '../../../../src/modules/asistente/domain/services/mediacion-socratica';
import { MAX_CARACTERES_MENSAJE as MAX_DOMINIO } from '../../../../src/modules/asistente/domain/services/moderacion-entrada';
import { crearEntornoAsistente, preguntaEnCurso, TEXTO_KILLA } from '../dobles';

/**
 * Nivel 1 — asistente.dto.ts: lo que reciben y devuelven los casos de uso del asistente. La capa HTTP valida con los
 * mismos atajos y largo del dominio; las vistas no llevan marcas internas ni datos del niño.
 */
describe('[Asistente][Menor][Fast] DTO del asistente', () => {
  it('reexporta los atajos y el largo máximo del dominio', () => {
    expect(ATAJOS).toBe(ATAJOS_DOMINIO);
    expect(MAX_CARACTERES_MENSAJE).toBe(MAX_DOMINIO);
  });

  it('las vistas tienen solo sus campos; los turnos van sin marcas de filtro ni fechas', async () => {
    const e = crearEntornoAsistente();
    e.preguntas.poner('nino-1', preguntaEnCurso());
    e.activaciones.filas.set('nino-1', { activo: true, cambiadoPor: 'familia', rol: 'FAMILIAR', cambiadoEn: e.reloj.ahora() });
    e.acceso.aulas.set('aula-1', { docenteId: 'docente-1', estudianteIds: ['nino-1'] });
    e.identidad.perfilesPorId.set('nino-1', { alias: 'Killa', avatar: 'llama' });
    e.respuestas.filas.set('resp-1', {
      docenteId: 'docente-1',
      respuesta: { respuestaId: 'resp-1', estudianteId: 'nino-1', rangoEdad: 'R2', enunciado: '¿Qué harías?', habilidad: 'CRI', minPalabras: null, respuesta: 'Lo cuidaría', texto: TEXTO_KILLA },
    });

    const respuesta = await e.conversar.conversar('nino-1', 'sesion-1', { atajo: 'PALABRA' });
    expect(Object.keys(respuesta).sort()).toEqual(['cerrada', 'filtrado', 'restantes', 'texto']);
    const estado = await e.conversar.estado('nino-1', 'sesion-1');
    expect(Object.keys(estado).sort()).toEqual(['disponible', 'intercambios', 'restantes', 'turnos']);
    expect(estado.turnos[0]).toEqual({ emisor: 'ESTUDIANTE', texto: '¿Qué significa una palabra?' });
    e.acceso.responsables.add('familia-1:nino-1');
    expect(await e.activacion.deFamilia('familia-1', 'nino-1')).toEqual({ estudianteId: 'nino-1', activo: true });
    expect((await e.activacion.deAula('docente-1', 'aula-1')).estudiantes[0]).toEqual({ estudianteId: 'nino-1', alias: 'Killa', avatar: 'llama', activo: true });
    expect(Object.keys(await e.borrador.borrador('docente-1', 'resp-1')).sort()).toEqual(['borrador', 'criterios', 'respuestaId']);
  });
});
