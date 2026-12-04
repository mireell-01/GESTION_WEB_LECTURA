import { beforeEach, describe, expect, it } from 'vitest';

import { AutoriaUseCase } from '../../../../src/modules/contenido/application/use-cases/autoria.use-case';
import { PublicacionUseCase } from '../../../../src/modules/contenido/application/use-cases/publicacion.use-case';
import {
  AutorNoPuedeAprobarError,
  DatoLecturaInvalidoError,
  LecturaIncompletaError,
  TransicionInvalidaError,
} from '../../../../src/modules/contenido/domain/errors/errores-contenido';
import { EVENTOS_CONTENIDO } from '../../../../src/modules/contenido/domain/events/eventos-contenido';
import { NoEncontradoError, ProhibidoError } from '../../../../src/modules/shared-kernel/public-api';
import { actividadesCompletas, crearEntornoContenido, EntornoContenido, metadatos, TEXTO } from '../dobles';

/**
 * Nivel 1 — publicacion.use-case.ts (RF-026, RF-027, RN-14, RN-15): enviar a revisión, aprobar o devolver, archivar y
 * el listado del backoffice. Cada paso deja su evento para la auditoría de Administración.
 */
const EDITORA = 'editora';
const REVISOR = 'revisor';

describe('[Contenido][Core][Fast] PublicacionUseCase', () => {
  let e: EntornoContenido;
  let autoria: AutoriaUseCase;
  let publicacion: PublicacionUseCase;

  beforeEach(() => {
    e = crearEntornoContenido();
    autoria = new AutoriaUseCase(e.repo, e.bus, e.generarId, e.reloj.ahora);
    publicacion = new PublicacionUseCase(e.repo, e.bus, e.reloj.ahora);
  });

  const crear = async (titulo = 'El zorro y la luna', autor = EDITORA) => {
    const d = await autoria.crear({ editorId: autor, metadatos: metadatos({ titulo }), texto: TEXTO });
    await autoria.reemplazarActividades({ editorId: autor, lecturaId: d.lecturaId, actividades: actividadesCompletas(d.oraciones.map((o) => o.id)) });
    return d.lecturaId;
  };
  const enRevision = async (titulo?: string, autor = EDITORA) => {
    const id = await crear(titulo, autor);
    await publicacion.enviarARevision({ editorId: autor, lecturaId: id });
    return id;
  };
  const publicada = async (titulo?: string) => {
    const id = await enRevision(titulo);
    await publicacion.aprobar({ revisorId: REVISOR, lecturaId: id });
    return id;
  };
  const ultimo = () => {
    const x = e.bus.publicados[e.bus.publicados.length - 1]!;
    return [x.nombreEvento, x.datos];
  };

  describe('enviar a revisión', () => {
    it('una lectura incompleta no se envía ni deja evento', async () => {
      const d = await autoria.crear({ editorId: EDITORA, metadatos: metadatos(), texto: TEXTO });
      await expect(publicacion.enviarARevision({ editorId: EDITORA, lecturaId: d.lecturaId })).rejects.toThrow(LecturaIncompletaError);
      expect(e.bus.nombres()).toEqual([EVENTOS_CONTENIDO.LECTURA_CREADA]);
    });

    it('completa, pasa a revisión y deja el evento', async () => {
      const id = await crear();
      const d = await publicacion.enviarARevision({ editorId: EDITORA, lecturaId: id });
      expect(d.estado).toBe('EN_REVISION');
      expect(ultimo()).toEqual([EVENTOS_CONTENIDO.ENVIADA_A_REVISION, { actorId: EDITORA, versionId: d.versionId }]);
    });
  });

  describe('aprobar (RN-15)', () => {
    it('la autora no aprueba lo suyo', async () => {
      const id = await enRevision();
      await expect(publicacion.aprobar({ revisorId: EDITORA, lecturaId: id })).rejects.toThrow(AutorNoPuedeAprobarError);
    });

    it('la primera publicación no reemplaza a ninguna', async () => {
      const id = await enRevision();
      const d = await publicacion.aprobar({ revisorId: REVISOR, lecturaId: id });
      expect(d.estado).toBe('PUBLICADO');
      expect((await e.repo.buscarLectura(id))!.versionPublicadaId).toBe(d.versionId);
      expect(ultimo()).toEqual([EVENTOS_CONTENIDO.VERSION_PUBLICADA, { actorId: REVISOR, versionId: d.versionId, numero: 1, reemplazaA: null }]);
    });

    it('al publicar una versión nueva, la anterior queda archivada (RF-027)', async () => {
      const id = await publicada();
      const v1 = (await e.repo.buscarLectura(id))!.versionPublicadaId!;
      await autoria.nuevaVersion({ editorId: EDITORA, lecturaId: id });
      await publicacion.enviarARevision({ editorId: EDITORA, lecturaId: id });
      const d = await publicacion.aprobar({ revisorId: REVISOR, lecturaId: id });
      expect((await e.repo.buscarVersion(v1))!.propsSnapshot).toMatchObject({ estado: 'ARCHIVADO', archivadaEn: e.reloj.ahora() });
      expect((await e.repo.buscarLectura(id))!.versionPublicadaId).toBe(d.versionId);
      expect(ultimo()).toEqual([EVENTOS_CONTENIDO.VERSION_PUBLICADA, { actorId: REVISOR, versionId: d.versionId, numero: 2, reemplazaA: v1 }]);
    });
  });

  describe('rechazar', () => {
    it('vuelve a borrador con el motivo sin espacios sobrantes', async () => {
      const id = await enRevision();
      const d = await publicacion.rechazar({ revisorId: REVISOR, lecturaId: id, comentario: '  Falta una pista.  ' });
      expect([d.estado, d.comentarioRevision]).toEqual(['BORRADOR', 'Falta una pista.']);
      expect(ultimo()).toEqual([EVENTOS_CONTENIDO.VERSION_RECHAZADA, { actorId: REVISOR, versionId: d.versionId, motivo: 'Falta una pista.' }]);
    });

    it('un motivo de menos de 5 letras no sirve', async () => {
      const id = await enRevision();
      await expect(publicacion.rechazar({ revisorId: REVISOR, lecturaId: id, comentario: 'mal' })).rejects.toThrow(DatoLecturaInvalidoError);
    });
  });

  describe('archivar', () => {
    it('una lectura que no existe no se encuentra', async () => {
      await expect(publicacion.archivar({ actor: { id: REVISOR, rol: 'REVISOR' }, lecturaId: 'no-existe' })).rejects.toThrow(NoEncontradoError);
    });

    it.each([
      ['otro editor', { id: 'otro', rol: 'EDITOR' }],
      ['la administración', { id: 'admin', rol: 'ADMIN_PLATAFORMA' }],
    ] as const)('%s no puede archivar', async (_quien, actor) => {
      const id = await publicada();
      await expect(publicacion.archivar({ actor, lecturaId: id })).rejects.toThrow(ProhibidoError);
    });

    it('sin una versión publicada no hay nada que archivar', async () => {
      const id = await crear();
      await expect(publicacion.archivar({ actor: { id: EDITORA, rol: 'EDITOR' }, lecturaId: id })).rejects.toThrow(TransicionInvalidaError);
    });

    it.each([
      ['su autora', { id: EDITORA, rol: 'EDITOR' }],
      ['un revisor', { id: REVISOR, rol: 'REVISOR' }],
    ] as const)('la archiva %s y queda el evento con su rol', async (_quien, actor) => {
      const id = await publicada();
      const d = await publicacion.archivar({ actor, lecturaId: id });
      expect(d.estado).toBe('ARCHIVADO');
      expect((await e.repo.buscarLectura(id))!.archivada).toBe(true);
      expect(ultimo()).toEqual([EVENTOS_CONTENIDO.LECTURA_ARCHIVADA, { actorId: actor.id, versionId: d.versionId, rol: actor.rol }]);
    });
  });

  describe('listado del backoffice', () => {
    it('al revisor le muestra primero su cola de revisión; luego lo más reciente', async () => {
      await crear('Borrador viejo');
      e.reloj.avanzarMin(1);
      await enRevision('Para revisar');
      e.reloj.avanzarMin(1);
      await enRevision('Escrita por el revisor', REVISOR);
      e.reloj.avanzarMin(1);
      await publicada('Ya publicada');
      const lista = await publicacion.listar({ id: REVISOR, rol: 'REVISOR' });
      // Lo suyo en revisión no es su cola (no puede aprobarlo): va con el resto, por fecha.
      expect(lista.map((r) => r.titulo)).toEqual(['Para revisar', 'Ya publicada', 'Escrita por el revisor', 'Borrador viejo']);
      expect(lista.find((r) => r.titulo === 'Escrita por el revisor')!.esAutor).toBe(true);
    });

    it('a la editora le muestra primero sus borradores', async () => {
      await publicada('Publicada');
      e.reloj.avanzarMin(1);
      await crear('De otra persona', 'otra');
      e.reloj.avanzarMin(1);
      await crear('Mi borrador');
      const lista = await publicacion.listar({ id: EDITORA, rol: 'EDITOR' });
      expect(lista.map((r) => [r.titulo, r.esAutor])).toEqual([['Mi borrador', true], ['De otra persona', false], ['Publicada', true]]);
      expect(lista[2]).toMatchObject({ estado: 'PUBLICADO', tienePublicada: true, archivada: false, numero: 1 });
    });

    it('el detalle es el de la versión de trabajo para esa persona', async () => {
      const id = await enRevision();
      expect((await publicacion.detalle({ id: REVISOR, rol: 'REVISOR' }, id)).permisos.revisar).toBe(true);
    });
  });
});
