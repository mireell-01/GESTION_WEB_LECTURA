import { describe, expect, it } from 'vitest';

import { Actor, detalleBackoffice, detalleDeTrabajo, versionDeTrabajo } from '../../../../src/modules/contenido/application/services/versiones';
import { Lectura } from '../../../../src/modules/contenido/domain/entities/lectura';
import { EstadoVersion, VersionLectura } from '../../../../src/modules/contenido/domain/entities/version-lectura';
import { NoEncontradoError } from '../../../../src/modules/shared-kernel/public-api';
import { actividadesCompletas, LecturasEnMemoria, meta, TEXTO } from '../dobles';

/**
 * Nivel 1 — services/versiones.ts: cuál es la versión «de trabajo» de una lectura y qué puede hacer cada persona con
 * ella en el backoffice (caja blanca de cada permiso: editar, enviar, revisar, abrir versión nueva y archivar).
 */
const AHORA = new Date('2026-10-20T15:00:00Z');
let n = 0;
const id = () => `id-${++n}`;
const EDITORA = 'editora';

function version(lecturaId: string, numero: number, estado: EstadoVersion = 'BORRADOR', licencia: string | null = 'CC BY 4.0'): VersionLectura {
  const v = VersionLectura.crearBorrador({ id: id(), lecturaId, numero, metadatos: meta({ licencia }), texto: TEXTO, autorId: EDITORA, ahora: AHORA, generarId: id });
  v.reemplazarActividades(actividadesCompletas(v.propsSnapshot.oraciones.map((o) => o.id)), id);
  if (estado === 'BORRADOR') return v;
  v.enviarARevision(EDITORA, AHORA);
  if (estado === 'EN_REVISION') return v;
  v.aprobar('revisor', AHORA);
  if (estado === 'ARCHIVADO') v.archivar(AHORA);
  return v;
}

/** Guarda la lectura con sus versiones ya en su estado final. */
async function lecturaCon(repo: LecturasEnMemoria, estados: EstadoVersion[], publicada?: number) {
  const lectura = Lectura.crear({ id: id(), autorId: EDITORA, ahora: AHORA });
  const versiones = estados.map((e, i) => version(lectura.id, i + 1, e));
  if (publicada) lectura.publicar(versiones[publicada - 1]!.id);
  await repo.guardarLectura(lectura);
  for (const v of versiones) await repo.guardarVersion(v);
  return { lectura, versiones };
}

describe('[Contenido][Core][Fast] versionDeTrabajo: la versión que se edita o revisa', () => {
  it('una lectura que no existe, o que no tiene versiones, no se encuentra', async () => {
    const repo = new LecturasEnMemoria();
    await expect(versionDeTrabajo(repo, 'no-existe')).rejects.toThrow(NoEncontradoError);
    const vacia = Lectura.crear({ id: id(), autorId: EDITORA, ahora: AHORA });
    await repo.guardarLectura(vacia);
    await expect(versionDeTrabajo(repo, vacia.id)).rejects.toThrow(NoEncontradoError);
  });

  it.each([
    ['un borrador nuevo antes que la publicada', ['PUBLICADO', 'BORRADOR'], 1, 2],
    ['la que está en revisión antes que la publicada', ['PUBLICADO', 'EN_REVISION'], 1, 2],
    ['sin borrador ni revisión, la publicada vigente', ['ARCHIVADO', 'PUBLICADO'], 2, 2],
    ['si todo está archivado, la más reciente', ['ARCHIVADO', 'ARCHIVADO'], undefined, 2],
  ] as const)('elige %s', async (_caso, estados, publicada, esperada) => {
    const repo = new LecturasEnMemoria();
    const { lectura, versiones } = await lecturaCon(repo, [...estados], publicada);
    const { version: elegida } = await versionDeTrabajo(repo, lectura.id);
    expect(elegida.id).toBe(versiones[esperada - 1]!.id);
  });
});

describe('[Contenido][Core][Fast] detalleBackoffice: permisos de cada persona', () => {
  const lectura = Lectura.crear({ id: 'l-1', autorId: EDITORA, ahora: AHORA });
  const permisos = (v: VersionLectura, actor: Actor) => detalleBackoffice(lectura, v, actor, null).permisos;
  const editora: Actor = { id: EDITORA, rol: 'EDITOR' };
  const otroEditor: Actor = { id: 'otro', rol: 'EDITOR' };
  const revisor: Actor = { id: 'revisor', rol: 'REVISOR' };

  it('la autora edita y envía su borrador completo; nadie más puede', () => {
    const v = version('l-1', 1);
    expect(permisos(v, editora)).toEqual({ editar: true, enviar: true, revisar: false, nuevaVersion: false, archivar: false });
    expect(permisos(v, otroEditor)).toEqual({ editar: false, enviar: false, revisar: false, nuevaVersion: false, archivar: false });
    expect(permisos(v, revisor).editar).toBe(false);
  });

  it('un borrador incompleto se edita pero no se envía, y dice lo que falta', () => {
    const d = detalleBackoffice(lectura, version('l-1', 1, 'BORRADOR', null), editora, null);
    expect(d.permisos).toMatchObject({ editar: true, enviar: false });
    expect(d.problemas).toEqual(['Declara la licencia del texto']);
  });

  it('en revisión la revisa otra persona, nunca su autora (RN-15)', () => {
    const v = version('l-1', 1, 'EN_REVISION');
    expect(permisos(v, revisor).revisar).toBe(true);
    expect(permisos(v, { id: EDITORA, rol: 'REVISOR' }).revisar).toBe(false);
    expect(permisos(v, editora)).toEqual({ editar: false, enviar: false, revisar: false, nuevaVersion: false, archivar: false });
  });

  it('publicada: un editor abre versión nueva; archivan la autora o un revisor', () => {
    const v = version('l-1', 1, 'PUBLICADO');
    expect(permisos(v, editora)).toMatchObject({ nuevaVersion: true, archivar: true });
    expect(permisos(v, otroEditor)).toMatchObject({ nuevaVersion: true, archivar: false });
    expect(permisos(v, revisor)).toMatchObject({ nuevaVersion: false, archivar: true });
    expect(permisos(v, { id: 'admin', rol: 'ADMIN_PLATAFORMA' })).toEqual({ editar: false, enviar: false, revisar: false, nuevaVersion: false, archivar: false });
  });

  it('muestra la publicada vigente solo si es otra versión', () => {
    const publicada = version('l-1', 1, 'PUBLICADO');
    const nueva = version('l-1', 2);
    expect(detalleBackoffice(lectura, nueva, editora, publicada).publicada).toEqual({ versionId: publicada.id, numero: 1 });
    expect(detalleBackoffice(lectura, publicada, editora, publicada).publicada).toBeNull();
    expect(detalleBackoffice(lectura, nueva, editora, null).publicada).toBeNull();
  });

  it('ordena las oraciones, da las fechas en ISO y la URL de cada archivo del backoffice', () => {
    const base = version('l-1', 1, 'EN_REVISION');
    const v = VersionLectura.desdePersistencia({
      ...base.propsSnapshot,
      oraciones: [...base.propsSnapshot.oraciones].reverse(),
      recursos: [{ id: 'r-1', tipo: 'IMAGEN', claveAlmacen: 'secreta/r-1.webp', tipoMime: 'image/webp', bytes: 10, textoAlternativo: 'Zorro', duracionSeg: null, creadoEn: AHORA }],
    });
    const d = detalleBackoffice(lectura, v, revisor, null);
    expect(d.oraciones.map((o) => o.orden)).toEqual([1, 2, 3, 4, 5, 6]);
    expect([d.creadaEn, d.enviadaRevisionEn, d.publicadaEn]).toEqual([AHORA.toISOString(), AHORA.toISOString(), null]);
    expect(d.recursos).toEqual([{ id: 'r-1', tipo: 'IMAGEN', tipoMime: 'image/webp', bytes: 10, textoAlternativo: 'Zorro', duracionSeg: null, url: '/api/v1/backoffice/recursos/r-1/archivo' }]);
    expect(d).toMatchObject({ lecturaId: 'l-1', numero: 1, estado: 'EN_REVISION', esAutor: false, esRamificada: false });
  });
});

describe('[Contenido][Menor][Fast] detalleDeTrabajo', () => {
  it('con un borrador nuevo, trae también la publicada vigente como referencia', async () => {
    const repo = new LecturasEnMemoria();
    const { lectura, versiones } = await lecturaCon(repo, ['PUBLICADO', 'BORRADOR'], 1);
    const d = await detalleDeTrabajo(repo, lectura.id, { id: EDITORA, rol: 'EDITOR' });
    expect([d.versionId, d.publicada]).toEqual([versiones[1]!.id, { versionId: versiones[0]!.id, numero: 1 }]);
  });

  it('si la de trabajo es la publicada, no la repite', async () => {
    const repo = new LecturasEnMemoria();
    const { lectura } = await lecturaCon(repo, ['PUBLICADO'], 1);
    expect((await detalleDeTrabajo(repo, lectura.id, { id: EDITORA, rol: 'EDITOR' })).publicada).toBeNull();
  });
});
