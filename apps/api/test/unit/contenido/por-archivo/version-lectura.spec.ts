import { describe, expect, it } from 'vitest';

import { PESO_MAXIMO_LECTURA, VersionLectura } from '../../../../src/modules/contenido/domain/entities/version-lectura';
import {
  AutorNoPuedeAprobarError,
  DatoLecturaInvalidoError,
  LecturaIncompletaError,
  NoEsAutorError,
  TransicionInvalidaError,
  VersionNoEditableError,
} from '../../../../src/modules/contenido/domain/errors/errores-contenido';
import { ActividadNueva } from '../../../../src/modules/contenido/domain/services/actividades';
import { MetadatosLectura } from '../../../../src/modules/contenido/domain/value-objects/metadatos-lectura';

/**
 * Nivel 1 — version-lectura.ts (RF-025 a RF-027, RN-15): ciclo de vida de una lectura
 * BORRADOR → EN_REVISION → PUBLICADO → ARCHIVADO, con revisor distinto del autor, y edición del texto sin perder las
 * preguntas ancladas. Caja blanca de cada transición permitida y prohibida.
 */
const AHORA = new Date('2026-10-15T15:00:00Z');
let n = 0;
const id = () => `id-${++n}`;
const metadatos = (licencia: string | null = 'Dominio público') =>
  MetadatosLectura.de({ titulo: 'La llama Pancho', rangoEdad: 'R2', nivelDificultad: 2, tematica: 'Animales', tipoTexto: 'CUENTO', habilidadesObjetivo: ['LIT'], licencia });

function borrador(licencia?: string | null) {
  const v = VersionLectura.crearBorrador({ id: 'v1', lecturaId: 'l1', numero: 1, metadatos: metadatos(licencia), texto: 'Pancho no quiso comer. La niña lo cuidó.', autorId: 'editora', ahora: AHORA, generarId: id });
  const [o1] = v.propsSnapshot.oraciones;
  const actividades: ActividadNueva[] = [
    { momento: 'DURANTE', tipo: 'SELECCION', oracionAnclajeId: o1!.id, items: [{ habilidad: 'LIT', nivelDificultad: 2, modalidad: 'SELECCION', enunciado: '¿Qué pasó?', opciones: ['No comió', 'Voló'], indiceCorrecto: 0, explicacionModelada: 'Lo dice el texto.', pistas: [{ nivel: 'P1', texto: 'Mira la primera oración' }] }] },
    { momento: 'DESPUES', tipo: 'ESCRITURA', items: [{ habilidad: 'CRI', nivelDificultad: 2, modalidad: 'ESCRITURA', enunciado: '¿Qué harías tú?', explicacionModelada: 'Una respuesta posible.' }] },
  ];
  v.reemplazarActividades(actividades, id);
  return v;
}

describe('[Contenido][Core][Fast] VersionLectura: revisión y publicación (RN-15)', () => {
  it('borrador → en revisión → publicado, con un revisor distinto del autor', () => {
    const v = borrador();
    v.enviarARevision('editora', AHORA);
    expect(v.estado).toBe('EN_REVISION');
    expect(() => v.aprobar('editora', AHORA)).toThrow(AutorNoPuedeAprobarError);
    v.aprobar('revisor', AHORA);
    expect(v.estado).toBe('PUBLICADO');
    expect(v.propsSnapshot.revisorId).toBe('revisor');
  });

  it('el revisor la devuelve con un comentario de 5 a 1000 caracteres y vuelve a ser borrador', () => {
    const v = borrador();
    v.enviarARevision('editora', AHORA);
    expect(() => v.rechazar('revisor', 'Mal')).toThrow(DatoLecturaInvalidoError);
    expect(() => v.rechazar('editora', 'Corregir la pista')).toThrow(AutorNoPuedeAprobarError);
    v.rechazar('revisor', '  Corregir la pista  ');
    expect([v.estado, v.propsSnapshot.comentarioRevision]).toEqual(['BORRADOR', 'Corregir la pista']);
  });

  it('no se envía a revisión si le falta algo (por ejemplo la licencia)', () => {
    const v = borrador(null);
    expect(v.problemasParaRevision()).toContain('Declara la licencia del texto');
    expect(() => v.enviarARevision('editora', AHORA)).toThrow(LecturaIncompletaError);
  });

  it('solo su autora edita, y solo mientras es borrador', () => {
    const v = borrador();
    expect(() => v.asegurarEditablePor('otra')).toThrow(NoEsAutorError);
    v.enviarARevision('editora', AHORA);
    expect(() => v.asegurarEditablePor('editora')).toThrow(VersionNoEditableError);
  });

  it('transiciones no permitidas', () => {
    const v = borrador();
    expect(() => v.aprobar('revisor', AHORA)).toThrow(TransicionInvalidaError);
    expect(() => v.rechazar('revisor', 'Corregir algo')).toThrow(TransicionInvalidaError);
    expect(() => v.archivar(AHORA)).toThrow(TransicionInvalidaError);
    expect(() => VersionLectura.nuevaDesde(v, { id: 'v2', numero: 2, autorId: 'editora', ahora: AHORA, generarId: id })).toThrow(TransicionInvalidaError);
  });

  it('una versión publicada se archiva o da origen a una nueva, con ids nuevos y referencias intactas', () => {
    const v = borrador();
    v.enviarARevision('editora', AHORA);
    v.aprobar('revisor', AHORA);
    const v2 = VersionLectura.nuevaDesde(v, { id: 'v2', numero: 2, autorId: 'otra-editora', ahora: AHORA, generarId: id });
    const p = v2.propsSnapshot;
    expect([v2.estado, p.numero, p.autorId, p.revisorId]).toEqual(['BORRADOR', 2, 'otra-editora', null]);
    expect(p.oraciones[0]!.id).not.toBe(v.propsSnapshot.oraciones[0]!.id);
    expect(p.actividades[0]!.oracionAnclajeId).toBe(p.oraciones[0]!.id);
    v.archivar(AHORA);
    expect(v.estado).toBe('ARCHIVADO');
  });
});

describe('[Contenido][Core][Fast] VersionLectura: editar el texto sin perder las preguntas', () => {
  it('si la oración anclada desaparece, la pregunta pasa a la oración de esa posición y avisa', () => {
    const v = borrador();
    const ajustes = v.actualizar({ texto: 'Pancho tenía hambre. La niña lo cuidó.' }, id);
    expect(ajustes).toEqual(['Actividad 1: su oración cambió; revisa dónde aparece']);
    expect(v.propsSnapshot.actividades[0]!.oracionAnclajeId).toBe(v.propsSnapshot.oraciones[0]!.id);
  });

  it('cambiar solo los metadatos no toca las oraciones; dejar el texto vacío no se permite', () => {
    const v = borrador();
    const antes = v.propsSnapshot.oraciones;
    expect(v.actualizar({ metadatos: metadatos('CC BY') }, id)).toEqual([]);
    expect(v.propsSnapshot.oraciones).toBe(antes);
    expect(() => v.actualizar({ texto: '   ' }, id)).toThrow('necesita texto');
  });

  it('unir oraciones mueve la pregunta anclada a la oración que queda', () => {
    const v = borrador();
    const [o1, o2] = v.propsSnapshot.oraciones;
    v.propsSnapshot.actividades[0]!.oracionAnclajeId = o2!.id;
    v.unirOraciones(o1!.id);
    expect(v.propsSnapshot.oraciones).toHaveLength(1);
    expect(v.propsSnapshot.actividades[0]!.oracionAnclajeId).toBe(o1!.id);
    expect(v.texto).toBe('Pancho no quiso comer. La niña lo cuidó.');
  });

  it('recursos: se agregan, se quitan y cuentan en el peso (máximo 1,5 MB)', () => {
    const v = borrador();
    expect(PESO_MAXIMO_LECTURA).toBe(1_572_864);
    v.agregarRecurso({ id: 'r1', tipo: 'AUDIO', claveAlmacen: 'k', tipoMime: 'audio/mpeg', bytes: PESO_MAXIMO_LECTURA, textoAlternativo: null, duracionSeg: 60, creadoEn: AHORA });
    expect(v.problemasParaRevision().some((p) => p.includes('el máximo es 1,5 MB'))).toBe(true);
    v.quitarRecurso('r1');
    expect(() => v.quitarRecurso('r1')).toThrow('no está en esta lectura');
    expect(v.problemasParaRevision()).toEqual([]);
  });

  it('una historia ramificada vacía no cuenta como historia; con nodos, sí', () => {
    const v = borrador();
    expect(v.esRamificada).toBe(false);
    v.reemplazarGrafo([{ clave: 'inicio', contenido: 'Había una vez', esInicio: true, esFinal: true }], id);
    expect(v.esRamificada).toBe(true);
  });
});
