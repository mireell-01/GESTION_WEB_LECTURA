import { describe, expect, it } from 'vitest';

import { ContenidoFacade } from '../../../../src/modules/contenido/application/contenido.facade';
import { Lectura } from '../../../../src/modules/contenido/domain/entities/lectura';
import { Recurso, VersionLectura } from '../../../../src/modules/contenido/domain/entities/version-lectura';
import { uuidV7 } from '../../../../src/modules/shared-kernel/public-api';
import { actividadesCompletas, LecturasEnMemoria, meta, TEXTO } from '../dobles';

/**
 * Nivel 1 — contenido.facade.ts: lo que Contenido entrega a la lectura interactiva (Módulo 6). Solo versiones que fueron
 * publicadas (RN-14: ya no cambian), con todo lo necesario para corregir en el servidor.
 */
const AHORA = new Date('2026-10-20T15:00:00Z');
const id = () => uuidV7();

const archivo = (tipo: 'IMAGEN' | 'AUDIO', textoAlternativo: string | null): Recurso => ({
  id: id(), tipo, claveAlmacen: `lecturas/${id()}`, tipoMime: tipo === 'IMAGEN' ? 'image/webp' : 'audio/mpeg', bytes: 100, textoAlternativo, duracionSeg: tipo === 'AUDIO' ? 30 : null, creadoEn: AHORA,
});

async function preparar(opciones: { publicar?: boolean; archivar?: boolean; recursos?: Recurso[] } = {}) {
  const repo = new LecturasEnMemoria();
  const lectura = Lectura.crear({ id: id(), autorId: 'editora', ahora: AHORA });
  const v = VersionLectura.crearBorrador({ id: id(), lecturaId: lectura.id, numero: 1, metadatos: meta(), texto: TEXTO, autorId: 'editora', ahora: AHORA, generarId: id });
  v.reemplazarActividades(actividadesCompletas(v.propsSnapshot.oraciones.map((o) => o.id)), id);
  for (const r of opciones.recursos ?? []) v.agregarRecurso(r);
  if (opciones.publicar !== false) {
    v.enviarARevision('editora', AHORA);
    v.aprobar('revisor', AHORA);
    lectura.publicar(v.id);
  }
  if (opciones.archivar) {
    v.archivar(AHORA);
    lectura.archivar(AHORA);
  }
  await repo.guardarLectura(lectura);
  await repo.guardarVersion(v);
  return { repo, facade: new ContenidoFacade(repo), lectura, version: v };
}

describe('[Contenido][Core][Fast] ContenidoFacade.versionPublicadaId', () => {
  it('da la versión publicada vigente de una lectura', async () => {
    const { facade, lectura, version } = await preparar();
    expect(await facade.versionPublicadaId(lectura.id)).toBe(version.id);
  });

  it('null si el id no es válido, no existe, no se publicó o se archivó', async () => {
    expect(await (await preparar()).facade.versionPublicadaId('no-es-uuid')).toBeNull();
    expect(await (await preparar()).facade.versionPublicadaId(id())).toBeNull();
    const sinPublicar = await preparar({ publicar: false });
    expect(await sinPublicar.facade.versionPublicadaId(sinPublicar.lectura.id)).toBeNull();
    const archivada = await preparar({ archivar: true });
    expect(await archivada.facade.versionPublicadaId(archivada.lectura.id)).toBeNull();
  });
});

describe('[Contenido][Core][Fast] ContenidoFacade.versionParaLeer (RN-14, RF-027)', () => {
  it('entrega texto, actividades con sus respuestas y pistas, e imágenes en orden', async () => {
    const imagen1 = archivo('IMAGEN', 'El zorro');
    const audio = archivo('AUDIO', null);
    const imagen2 = archivo('IMAGEN', null);
    const { facade, lectura, version } = await preparar({ recursos: [imagen1, audio, imagen2] });
    const leer = await facade.versionParaLeer(version.id);

    expect(leer).toMatchObject({ lecturaId: lectura.id, versionId: version.id, titulo: 'El zorro y la luna', rangoEdad: 'R2', nivelDificultad: 2 });
    expect(leer!.oraciones).toEqual(version.propsSnapshot.oraciones);
    expect(leer!.imagenes).toEqual([
      { url: `/api/v1/biblioteca/recursos/${imagen1.id}`, textoAlternativo: 'El zorro' },
      { url: `/api/v1/biblioteca/recursos/${imagen2.id}`, textoAlternativo: '' },
    ]);
    expect(leer!.imagen).toEqual(leer!.imagenes[0]);
    const seleccion = leer!.actividades.find((a) => a.momento === 'DURANTE')!.items[0]!;
    expect(seleccion).toMatchObject({ respuestaCorrecta: { indice: 0 }, contenido: { opciones: ['Tocar la luna', 'Dormir', 'Comer'] } });
    expect(seleccion.pistas.map((p) => p.nivel)).toEqual(['P1', 'P2']);
    const evidencia = leer!.actividades.find((a) => a.momento === 'DESPUES')!.items[0]!;
    expect(evidencia.clavesEvidencia).toEqual([version.propsSnapshot.oraciones[4]!.id]);
  });

  it('sin imágenes, la imagen principal es null', async () => {
    const { facade, version } = await preparar();
    expect(await facade.versionParaLeer(version.id)).toMatchObject({ imagen: null, imagenes: [] });
  });

  it('una versión archivada que fue publicada se sigue leyendo (las sesiones en curso no se cortan)', async () => {
    const { facade, version } = await preparar({ archivar: true });
    expect((await facade.versionParaLeer(version.id))?.versionId).toBe(version.id);
  });

  it('null si el id no es válido, no existe o nunca se publicó', async () => {
    const borrador = await preparar({ publicar: false });
    expect(await borrador.facade.versionParaLeer(borrador.version.id)).toBeNull();
    expect(await borrador.facade.versionParaLeer('no-es-uuid')).toBeNull();
    expect(await borrador.facade.versionParaLeer(id())).toBeNull();
    // Archivada sin haberse publicado nunca (dato inconsistente): no se lee.
    const v = VersionLectura.desdePersistencia({ ...borrador.version.propsSnapshot, id: id(), estado: 'ARCHIVADO', publicadaEn: null });
    await borrador.repo.guardarVersion(v);
    expect(await borrador.facade.versionParaLeer(v.id)).toBeNull();
  });

  it('entrega copias: cambiar lo recibido no cambia lo guardado', async () => {
    const { facade, version } = await preparar();
    const primera = await facade.versionParaLeer(version.id);
    primera!.oraciones[0]!.texto = 'cambiado';
    primera!.actividades[1]!.items[0]!.pistas.push({ nivel: 'P3', texto: 'extra' });
    const segunda = await facade.versionParaLeer(version.id);
    expect(segunda!.oraciones[0]!.texto).not.toBe('cambiado');
    expect(segunda!.actividades[1]!.items[0]!.pistas).toHaveLength(2);
  });
});
