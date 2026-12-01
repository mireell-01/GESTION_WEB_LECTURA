/**
 * Prueba de CONTRATO del puerto LecturaRepository de Contenido: lo que toda implementación debe cumplir.
 * Se corre contra el doble en memoria (Nivel 1) y contra el adaptador Prisma con PostgreSQL real (Nivel 2), así el
 * doble que usan las pruebas de casos de uso se comporta igual que la base.
 */
import { beforeEach, expect, it } from 'vitest';

import type { LecturaRepository } from '../../src/modules/contenido/application/ports/lectura.repository';
import { Lectura } from '../../src/modules/contenido/domain/entities/lectura';
import { Recurso, VersionLectura } from '../../src/modules/contenido/domain/entities/version-lectura';
import { ActividadNueva } from '../../src/modules/contenido/domain/services/actividades';
import { DatosMetadatos, MetadatosLectura } from '../../src/modules/contenido/domain/value-objects/metadatos-lectura';
import { uuidV7 } from '../../src/modules/shared-kernel/public-api';

export const AHORA_CONTENIDO = new Date('2026-10-20T15:00:00Z');
const id = () => uuidV7();
const AUTORA = id();
const REVISORA = id();

/** 2 párrafos y 4 oraciones. */
const TEXTO = 'Había una vez un zorro que miraba la luna. Quería tocarla.\nUna tarde subió al cerro. La luna seguía lejos.';

const datos = (cambios: Partial<DatosMetadatos> = {}): DatosMetadatos => ({
  titulo: 'El zorro y la luna',
  rangoEdad: 'R2',
  nivelDificultad: 2,
  tematica: 'Animales',
  tipoTexto: 'CUENTO',
  habilidadesObjetivo: ['LIT', 'INF'],
  licencia: 'Dominio público',
  ...cambios,
});

/** Antes, durante (anclada, con pistas) y después (evidencia): pasa la revisión. */
const actividades = (o: string[]): ActividadNueva[] => [
  {
    momento: 'ANTES', tipo: 'PREDICCION',
    items: [{ habilidad: 'INF', nivelDificultad: 1, modalidad: 'ESCRITURA', enunciado: '¿De qué crees que trata?', explicacionModelada: 'El título habla de un zorro.' }],
  },
  {
    momento: 'DURANTE', tipo: 'SELECCION', oracionAnclajeId: o[1],
    items: [{
      habilidad: 'LIT', nivelDificultad: 2, modalidad: 'SELECCION', enunciado: '¿Qué quería el zorro?', opciones: ['Tocar la luna', 'Dormir'], indiceCorrecto: 0,
      explicacionModelada: 'Quería tocarla.', pistas: [{ nivel: 'P1', texto: 'Relee la segunda oración.' }, { nivel: 'P2', texto: 'Mira el verbo «tocar».' }],
    }],
  },
  {
    momento: 'DESPUES', tipo: 'EVIDENCIA',
    items: [{
      habilidad: 'INF', nivelDificultad: 3, modalidad: 'EVIDENCIA', enunciado: 'Marca dónde se ve que la luna estaba lejos',
      clavesEvidencia: [o[3] as string], explicacionModelada: 'Dice que seguía lejos.', pistas: [{ nivel: 'P1', texto: 'Busca en el segundo párrafo.' }],
    }],
  },
];

function borrador(lecturaId: string, cambios: Partial<DatosMetadatos> = {}): VersionLectura {
  const v = VersionLectura.crearBorrador({
    id: id(), lecturaId, numero: 1, metadatos: MetadatosLectura.de(datos(cambios)), texto: TEXTO, autorId: AUTORA, ahora: AHORA_CONTENIDO, generarId: id,
  });
  v.reemplazarActividades(actividades(v.propsSnapshot.oraciones.map((x) => x.id)), id);
  return v;
}

const recurso = (): Recurso => ({
  id: id(), tipo: 'IMAGEN', claveAlmacen: `lecturas/${id()}.webp`, tipoMime: 'image/webp', bytes: 2048,
  textoAlternativo: 'Un zorro mira la luna', duracionSeg: null, creadoEn: AHORA_CONTENIDO,
});

const titulos = (versiones: VersionLectura[]) => versiones.map((v) => v.propsSnapshot.metadatos.titulo);
const porClave = <T extends { clave: string }>(xs: readonly T[]) => [...xs].sort((a, b) => a.clave.localeCompare(b.clave));

/** Se limpia antes de cada prueba (en memoria, un repositorio nuevo; en la base, vaciarla). */
type Preparar = () => Promise<{ repo: LecturaRepository }>;

export function contratoLecturaRepository(preparar: Preparar): void {
  let repo: LecturaRepository;
  beforeEach(async () => ({ repo } = await preparar()));

  const nuevaLectura = async () => {
    const lectura = Lectura.crear({ id: id(), autorId: AUTORA, ahora: AHORA_CONTENIDO });
    await repo.guardarLectura(lectura);
    return lectura;
  };

  /** Borrador → en revisión → publicada por otra persona, como en el flujo real (RN-15). */
  const publicada = async (cambios: Partial<DatosMetadatos> = {}) => {
    const lectura = await nuevaLectura();
    const version = borrador(lectura.id, cambios);
    await repo.guardarVersion(version);
    version.enviarARevision(AUTORA, AHORA_CONTENIDO);
    await repo.guardarVersion(version);
    version.aprobar(REVISORA, AHORA_CONTENIDO);
    await repo.guardarVersion(version);
    lectura.publicar(version.id);
    await repo.guardarLectura(lectura);
    return { lectura, version };
  };

  const archivar = async ({ lectura, version }: { lectura: Lectura; version: VersionLectura }) => {
    version.archivar(AHORA_CONTENIDO);
    await repo.guardarVersion(version);
    lectura.archivar(AHORA_CONTENIDO);
    await repo.guardarLectura(lectura);
  };

  it('guarda y recupera una lectura; lo que no existe es null', async () => {
    const lectura = await nuevaLectura();
    expect((await repo.buscarLectura(lectura.id))?.propsSnapshot).toMatchObject({ id: lectura.id, autorId: AUTORA, versionPublicadaId: null, archivadaEn: null });
    expect(await repo.buscarLectura(id())).toBeNull();
    expect(await repo.buscarVersion(id())).toBeNull();
    expect(await repo.buscarRecurso(id())).toBeNull();
    expect(await repo.versionesDe(id())).toEqual([]);
  });

  it('un borrador se guarda completo: oraciones, actividades con pistas y evidencias, recursos e historia', async () => {
    const lectura = await nuevaLectura();
    const v = borrador(lectura.id);
    v.reemplazarGrafo(
      [
        { clave: 'inicio', contenido: '¿Subes al cerro?', esInicio: true, opciones: [{ texto: 'Sí', destino: 'fin' }] },
        { clave: 'fin', contenido: 'Ves la luna de cerca.', esFinal: true },
      ],
      id,
    );
    v.agregarRecurso(recurso());
    await repo.guardarVersion(v);

    const leida = await repo.buscarVersion(v.id);
    const p = leida!.propsSnapshot;
    const esperado = v.propsSnapshot;
    expect(p).toMatchObject({ id: v.id, lecturaId: lectura.id, numero: 1, estado: 'BORRADOR', autorId: AUTORA });
    expect(p.metadatos.datos).toEqual(esperado.metadatos.datos);
    expect(leida!.texto).toBe(v.texto);
    expect(p.oraciones).toEqual(esperado.oraciones);
    expect(p.actividades).toEqual(esperado.actividades);
    expect(p.recursos).toEqual(esperado.recursos);
    expect(porClave(p.nodos)).toEqual(porClave(esperado.nodos));
    expect(leida!.esRamificada).toBe(true);
  });

  it('volver a guardar un borrador reemplaza su texto; las oraciones que no cambian conservan su id', async () => {
    const lectura = await nuevaLectura();
    const v = borrador(lectura.id);
    await repo.guardarVersion(v);
    const primera = v.propsSnapshot.oraciones[0]!.id;
    v.actualizar({ texto: `${TEXTO}\nAl final se durmió feliz.` }, id);
    await repo.guardarVersion(v);

    const oraciones = (await repo.buscarVersion(v.id))!.propsSnapshot.oraciones;
    expect(oraciones.map((o) => o.texto)).toEqual(v.propsSnapshot.oraciones.map((o) => o.texto));
    expect(oraciones).toHaveLength(5);
    expect(oraciones[0]!.id).toBe(primera);
  });

  it('fuera de borrador el contenido ya no cambia; solo su estado (RN-14)', async () => {
    const lectura = await nuevaLectura();
    const v = borrador(lectura.id);
    await repo.guardarVersion(v);
    v.enviarARevision(AUTORA, AHORA_CONTENIDO);
    await repo.guardarVersion(v);

    const alterada = VersionLectura.desdePersistencia({
      ...v.propsSnapshot,
      oraciones: v.propsSnapshot.oraciones.slice(0, 1),
      actividades: [],
      estado: 'PUBLICADO',
      revisorId: REVISORA,
      publicadaEn: AHORA_CONTENIDO,
    });
    await repo.guardarVersion(alterada);

    const p = (await repo.buscarVersion(v.id))!.propsSnapshot;
    expect(p).toMatchObject({ estado: 'PUBLICADO', revisorId: REVISORA, publicadaEn: AHORA_CONTENIDO, enviadaRevisionEn: AHORA_CONTENIDO });
    expect(p.oraciones).toHaveLength(4);
    expect(p.actividades).toHaveLength(3);
  });

  it('versionesDe trae todas las versiones de la lectura', async () => {
    const { lectura, version } = await publicada();
    const segunda = VersionLectura.nuevaDesde(version, { id: id(), numero: 2, autorId: AUTORA, ahora: AHORA_CONTENIDO, generarId: id });
    await repo.guardarVersion(segunda);
    const versiones = await repo.versionesDe(lectura.id);
    expect(versiones.map((v) => v.propsSnapshot.numero).sort()).toEqual([1, 2]);
    expect(versiones.find((v) => v.id === segunda.id)?.estado).toBe('BORRADOR');
  });

  it('el resumen muestra la versión más reciente de cada lectura y si tiene publicada o está archivada', async () => {
    const a = await publicada({ titulo: 'Las aves' });
    const segunda = VersionLectura.nuevaDesde(a.version, { id: id(), numero: 2, autorId: AUTORA, ahora: AHORA_CONTENIDO, generarId: id });
    await repo.guardarVersion(segunda);
    const b = await publicada({ titulo: 'El pez' });
    await archivar(b);
    const sinVersiones = await nuevaLectura();

    const resumen = await repo.listarResumen();
    expect(resumen.find((r) => r.lecturaId === a.lectura.id)).toMatchObject({
      versionId: segunda.id, numero: 2, estado: 'BORRADOR', titulo: 'Las aves', rangoEdad: 'R2', nivelDificultad: 2, autorId: AUTORA,
      tienePublicada: true, archivada: false,
    });
    expect(resumen.find((r) => r.lecturaId === b.lectura.id)).toMatchObject({ numero: 1, estado: 'ARCHIVADO', tienePublicada: false, archivada: true });
    expect(resumen.some((r) => r.lecturaId === sinVersiones.id)).toBe(false);
  });

  it('la biblioteca solo muestra lo publicado y vigente, filtra y pagina en orden de título (RF-028)', async () => {
    await publicada({ titulo: 'Ardilla', rangoEdad: 'R1', nivelDificultad: 1, tematica: 'Bosque', tipoTexto: 'POEMA', habilidadesObjetivo: ['LIT'] });
    const ballena = await publicada({ titulo: 'Ballena', tematica: 'Mar azul' });
    await publicada({ titulo: 'Caracol', nivelDificultad: 3, tematica: 'Animales del mar' });
    await archivar(await publicada({ titulo: 'Delfin', tipoTexto: 'HISTORIETA' }));
    const enBorrador = await nuevaLectura();
    await repo.guardarVersion(borrador(enBorrador.id, { titulo: 'Erizo' }));
    // Una versión nueva en borrador no reemplaza a la publicada hasta que se apruebe (RF-027).
    await repo.guardarVersion(VersionLectura.nuevaDesde(ballena.version, { id: id(), numero: 2, autorId: AUTORA, ahora: AHORA_CONTENIDO, generarId: id }));

    const todo = await repo.biblioteca({ limite: 10 });
    expect(titulos(todo.versiones)).toEqual(['Ardilla', 'Ballena', 'Caracol']);
    expect(todo.versiones[1]!.id).toBe(ballena.version.id);
    expect(todo.siguiente).toBeNull();

    expect(titulos((await repo.biblioteca({ rangos: ['R1'], limite: 10 })).versiones)).toEqual(['Ardilla']);
    expect(titulos((await repo.biblioteca({ niveles: [2, 3], limite: 10 })).versiones)).toEqual(['Ballena', 'Caracol']);
    expect(titulos((await repo.biblioteca({ tema: 'MAR', limite: 10 })).versiones)).toEqual(['Ballena', 'Caracol']);
    expect(titulos((await repo.biblioteca({ tipo: 'POEMA', limite: 10 })).versiones)).toEqual(['Ardilla']);
    expect(titulos((await repo.biblioteca({ habilidad: 'INF', limite: 10 })).versiones)).toEqual(['Ballena', 'Caracol']);
    expect((await repo.biblioteca({ rangos: ['R3'], limite: 10 })).versiones).toEqual([]);

    const pagina1 = await repo.biblioteca({ limite: 2 });
    expect(titulos(pagina1.versiones)).toEqual(['Ardilla', 'Ballena']);
    expect(pagina1.siguiente).not.toBeNull();
    const pagina2 = await repo.biblioteca({ limite: 2, cursor: pagina1.siguiente });
    expect(titulos(pagina2.versiones)).toEqual(['Caracol']);
    expect(pagina2.siguiente).toBeNull();
  });

  it('los tipos de texto de la biblioteca salen solo de lo publicado y vigente, en ese alcance', async () => {
    await publicada({ titulo: 'Ardilla', rangoEdad: 'R1', tematica: 'Bosque', tipoTexto: 'POEMA' });
    await publicada({ titulo: 'Ballena', tematica: 'Mar azul' });
    await archivar(await publicada({ titulo: 'Delfin', tipoTexto: 'HISTORIETA' }));

    expect((await repo.tiposEnBiblioteca({})).sort()).toEqual(['CUENTO', 'POEMA']);
    expect(await repo.tiposEnBiblioteca({ rangos: ['R2'] })).toEqual(['CUENTO']);
    expect(await repo.tiposEnBiblioteca({ tema: 'bosque' })).toEqual(['POEMA']);
    expect(await repo.tiposEnBiblioteca({ niveles: [5] })).toEqual([]);
  });

  it('busca un recurso por su id junto con la versión a la que pertenece y su estado', async () => {
    const lectura = await nuevaLectura();
    const v = borrador(lectura.id);
    const imagen = recurso();
    v.agregarRecurso(imagen);
    await repo.guardarVersion(v);
    expect(await repo.buscarRecurso(imagen.id)).toEqual({ recurso: imagen, versionId: v.id, estado: 'BORRADOR' });
  });
}
