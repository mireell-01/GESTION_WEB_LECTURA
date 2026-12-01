import { describe, expect, it } from 'vitest';

import { fichaDe, URL_RECURSO_BACKOFFICE, URL_RECURSO_BIBLIOTECA, vistaRecurso } from '../../../../src/modules/contenido/application/dto/contenido.dto';
import { Recurso, VersionLectura } from '../../../../src/modules/contenido/domain/entities/version-lectura';
import { meta } from '../dobles';

/**
 * Nivel 1 — dto/contenido.dto.ts: cómo se muestran los archivos y la ficha de la biblioteca (RF-028). La ficha nunca
 * lleva respuestas ni pistas, y su resumen tiene como máximo 180 caracteres (valores límite).
 */
const AHORA = new Date('2026-10-20T15:00:00Z');
const recurso: Recurso = { id: 'r-1', tipo: 'AUDIO', claveAlmacen: 'lecturas/l-1/r-1.mp3', tipoMime: 'audio/mpeg', bytes: 2048, textoAlternativo: null, duracionSeg: 42, creadoEn: AHORA };

function version(oraciones: string[]): VersionLectura {
  return VersionLectura.desdePersistencia({
    id: 'v-1', lecturaId: 'l-1', numero: 1, estado: 'PUBLICADO', metadatos: meta(), autorId: 'editora', revisorId: 'revisor',
    oraciones: oraciones.map((texto, i) => ({ id: `o-${i + 1}`, orden: i + 1, parrafo: 1, texto })).reverse(),
    actividades: [], recursos: [], nodos: [], comentarioRevision: null, creadaEn: AHORA, enviadaRevisionEn: AHORA, publicadaEn: AHORA, archivadaEn: null,
  });
}

describe('[Contenido][Menor][Fast] URLs y vista de archivos', () => {
  it('cada recurso tiene su URL del backoffice y de la biblioteca', () => {
    expect(URL_RECURSO_BACKOFFICE('r-1')).toBe('/api/v1/backoffice/recursos/r-1/archivo');
    expect(URL_RECURSO_BIBLIOTECA('r-1')).toBe('/api/v1/biblioteca/recursos/r-1');
  });

  it('la vista de un archivo no muestra dónde se guarda', () => {
    expect(vistaRecurso(recurso, URL_RECURSO_BIBLIOTECA)).toEqual({
      id: 'r-1', tipo: 'AUDIO', tipoMime: 'audio/mpeg', bytes: 2048, textoAlternativo: null, duracionSeg: 42, url: '/api/v1/biblioteca/recursos/r-1',
    });
  });
});

describe('[Contenido][Core][Fast] Ficha de la biblioteca (RF-028)', () => {
  it('resume con las dos primeras oraciones en su orden y copia los metadatos', () => {
    const v = version(['Había una vez un zorro.', 'Miraba la luna.', 'Esta oración no entra.']);
    expect(fichaDe(v)).toEqual({
      lecturaId: 'l-1', versionId: 'v-1', titulo: 'El zorro y la luna', rangoEdad: 'R2', nivelDificultad: 2, tematica: 'Animales', tipoTexto: 'CUENTO',
      habilidades: ['LIT', 'INF'], esRamificada: false, resumen: 'Había una vez un zorro. Miraba la luna.', totalActividades: 0,
    });
  });

  it('un resumen de 180 caracteres justos se deja entero', () => {
    const resumen = fichaDe(version(['a'.repeat(100), 'b'.repeat(79)])).resumen;
    expect(resumen).toHaveLength(180);
    expect(resumen.endsWith('...')).toBe(false);
  });

  it('con 181 caracteres se corta en 177, sin espacio colgando, y termina en «...»', () => {
    const resumen = fichaDe(version(['a'.repeat(176), 'bcde'])).resumen;
    expect(resumen).toBe(`${'a'.repeat(176)}...`);
  });

  it('una oración sola también sirve de resumen', () => {
    expect(fichaDe(version(['Solo una.'])).resumen).toBe('Solo una.');
  });

  it('las habilidades de la ficha son una copia', () => {
    const v = version(['Hola.']);
    fichaDe(v).habilidades.push('VOC');
    expect(fichaDe(v).habilidades).toEqual(['LIT', 'INF']);
  });
});
