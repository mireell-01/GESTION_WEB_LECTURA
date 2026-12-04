import { beforeEach, describe, expect, it } from 'vitest';

import { AutoriaUseCase } from '../../../../src/modules/contenido/application/use-cases/autoria.use-case';
import { PublicacionUseCase } from '../../../../src/modules/contenido/application/use-cases/publicacion.use-case';
import {
  DatoLecturaInvalidoError,
  NoEsAutorError,
  TransicionInvalidaError,
  VersionNoEditableError,
} from '../../../../src/modules/contenido/domain/errors/errores-contenido';
import { EVENTOS_CONTENIDO } from '../../../../src/modules/contenido/domain/events/eventos-contenido';
import { NoEncontradoError } from '../../../../src/modules/shared-kernel/public-api';
import { actividadesCompletas, crearEntornoContenido, EntornoContenido, metadatos, TEXTO } from '../dobles';

/**
 * Nivel 1 — autoria.use-case.ts (RF-021, RF-022, RF-024, RF-027, RF-029): crear la lectura, editar su borrador y abrir
 * una versión nueva. Caja blanca de cada camino: quién puede editar, cuándo, y qué evento queda para la auditoría.
 */
const EDITORA = 'editora';

describe('[Contenido][Core][Fast] AutoriaUseCase', () => {
  let e: EntornoContenido;
  let autoria: AutoriaUseCase;
  let publicacion: PublicacionUseCase;

  beforeEach(() => {
    e = crearEntornoContenido();
    autoria = new AutoriaUseCase(e.repo, e.bus, e.generarId, e.reloj.ahora);
    publicacion = new PublicacionUseCase(e.repo, e.bus, e.reloj.ahora);
  });

  const completa = async () => {
    const d = await autoria.crear({ editorId: EDITORA, metadatos: metadatos(), texto: TEXTO });
    await autoria.reemplazarActividades({ editorId: EDITORA, lecturaId: d.lecturaId, actividades: actividadesCompletas(d.oraciones.map((o) => o.id)) });
    return d.lecturaId;
  };
  const publicar = async (lecturaId: string) => {
    await publicacion.enviarARevision({ editorId: EDITORA, lecturaId });
    await publicacion.aprobar({ revisorId: 'revisor', lecturaId });
  };

  describe('crear (RF-021)', () => {
    it('guarda la lectura con su versión 1 y deja el evento para la auditoría', async () => {
      const d = await autoria.crear({ editorId: EDITORA, metadatos: metadatos(), texto: TEXTO });
      expect(e.repo.lecturas.size).toBe(1);
      expect(e.repo.versiones.size).toBe(1);
      expect(e.bus.publicados).toEqual([
        { nombreEvento: EVENTOS_CONTENIDO.LECTURA_CREADA, agregadoId: d.lecturaId, ocurreEn: e.reloj.ahora(), datos: { actorId: EDITORA, versionId: d.versionId } },
      ]);
    });

    it('con metadatos inválidos no guarda nada ni publica eventos', async () => {
      await expect(autoria.crear({ editorId: EDITORA, metadatos: metadatos({ titulo: 'Ab' }), texto: TEXTO })).rejects.toThrow(DatoLecturaInvalidoError);
      expect([e.repo.lecturas.size, e.repo.versiones.size, e.bus.publicados.length]).toEqual([0, 0, 0]);
    });
  });

  describe('editar el borrador (RF-021, RF-022, RF-024)', () => {
    it('cambiar solo los metadatos no toca el texto ni avisa ajustes', async () => {
      const id = await completa();
      const [antes] = await e.repo.versionesDe(id);
      const { detalle, ajustes } = await autoria.actualizarBorrador({ editorId: EDITORA, lecturaId: id, metadatos: metadatos({ nivelDificultad: 3 }) });
      expect([detalle.metadatos.nivelDificultad, detalle.oraciones, ajustes]).toEqual([3, antes!.propsSnapshot.oraciones, []]);
    });

    it('si el texto nuevo borra la oración donde se anclaba una pregunta, la reubica y lo avisa', async () => {
      const id = await completa();
      const nuevo = TEXTO.replace('Quería tocarla con su nariz.', 'Le gustaba mucho.');
      const { detalle, ajustes } = await autoria.actualizarBorrador({ editorId: EDITORA, lecturaId: id, texto: nuevo });
      expect(ajustes.length).toBeGreaterThan(0);
      const ancla = detalle.actividades.find((a) => a.momento === 'DURANTE')!.oracionAnclajeId;
      expect(detalle.oraciones.map((o) => o.id)).toContain(ancla);
    });

    it('una lectura que no existe no se encuentra', async () => {
      await expect(autoria.actualizarBorrador({ editorId: EDITORA, lecturaId: 'no-existe', texto: 'Hola.' })).rejects.toThrow(NoEncontradoError);
    });

    it('solo la autora edita; en revisión ya no se edita (RN-14)', async () => {
      const id = await completa();
      await expect(autoria.reemplazarGrafo({ editorId: 'otra', lecturaId: id, nodos: [] })).rejects.toThrow(NoEsAutorError);
      await publicacion.enviarARevision({ editorId: EDITORA, lecturaId: id });
      await expect(autoria.reemplazarActividades({ editorId: EDITORA, lecturaId: id, actividades: [] })).rejects.toThrow(VersionNoEditableError);
    });

    it('lo editado queda guardado y se devuelve el detalle actualizado', async () => {
      const d = await autoria.crear({ editorId: EDITORA, metadatos: metadatos(), texto: 'Uno. Dos.' });
      const unida = await autoria.unirOraciones({ editorId: EDITORA, lecturaId: d.lecturaId, oracionId: d.oraciones[0]!.id });
      expect(unida.oraciones).toHaveLength(1);
      expect((await e.repo.buscarVersion(d.versionId))!.propsSnapshot.oraciones).toHaveLength(1);
      const dividida = await autoria.dividirOracion({ editorId: EDITORA, lecturaId: d.lecturaId, oracionId: unida.oraciones[0]!.id, posicion: 4 });
      expect(dividida.oraciones.map((o) => o.texto)).toEqual(['Uno.', 'Dos.']);
    });
  });

  describe('nueva versión (RF-027)', () => {
    it('una lectura que nunca se publicó no abre versión nueva', async () => {
      const id = await completa();
      await expect(autoria.nuevaVersion({ editorId: EDITORA, lecturaId: id })).rejects.toThrow(TransicionInvalidaError);
    });

    it('si ya hay una versión nueva en borrador, no abre otra', async () => {
      const id = await completa();
      await publicar(id);
      await autoria.nuevaVersion({ editorId: EDITORA, lecturaId: id });
      await expect(autoria.nuevaVersion({ editorId: EDITORA, lecturaId: id })).rejects.toThrow(TransicionInvalidaError);
    });

    it('numera después de la más alta, la escribe quien la abre y deja el evento', async () => {
      const id = await completa();
      await publicar(id);
      await autoria.nuevaVersion({ editorId: EDITORA, lecturaId: id });
      await publicar(id); // la 2 reemplaza a la 1, que queda archivada
      e.bus.publicados.length = 0;
      const d = await autoria.nuevaVersion({ editorId: 'otra-editora', lecturaId: id });
      expect(d).toMatchObject({ numero: 3, estado: 'BORRADOR', autorId: 'otra-editora', esAutor: true });
      expect(d.publicada?.numero).toBe(2);
      expect(e.bus.publicados.map((x) => [x.nombreEvento, x.datos])).toEqual([
        [EVENTOS_CONTENIDO.VERSION_CREADA, { actorId: 'otra-editora', versionId: d.versionId, numero: 3 }],
      ]);
    });
  });
});
