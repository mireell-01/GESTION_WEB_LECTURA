import { beforeEach, describe, expect, it } from 'vitest';

import { AutoriaUseCase } from '../../../../src/modules/contenido/application/use-cases/autoria.use-case';
import { PublicacionUseCase } from '../../../../src/modules/contenido/application/use-cases/publicacion.use-case';
import { RecursosUseCase, VIGENCIA_SUBIDA_MS } from '../../../../src/modules/contenido/application/use-cases/recursos.use-case';
import { DatoLecturaInvalidoError, NoEsAutorError, RecursoInvalidoError, VersionNoEditableError } from '../../../../src/modules/contenido/domain/errors/errores-contenido';
import { EVENTOS_CONTENIDO } from '../../../../src/modules/contenido/domain/events/eventos-contenido';
import { MAX_RECURSOS } from '../../../../src/modules/contenido/domain/services/politica-recursos';
import { NoEncontradoError } from '../../../../src/modules/shared-kernel/public-api';
import { actividadesCompletas, crearEntornoContenido, EntornoContenido, metadatos, TEXTO } from '../dobles';

/**
 * Nivel 1 — recursos.use-case.ts (RF-023): subida en dos pasos como una URL prefirmada de S3. Caja blanca de cada
 * rechazo: enlace vencido o ajeno, versión que ya no existe o ya no se edita, archivo repetido o perdido.
 */
const EDITORA = 'editora';
const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBPVP8 '), Buffer.alloc(40)]);
const token = (url: string) => decodeURIComponent(url.split('token=')[1]!);

describe('[Contenido][Core][Fast] RecursosUseCase', () => {
  let e: EntornoContenido;
  let autoria: AutoriaUseCase;
  let recursos: RecursosUseCase;
  let lecturaId: string;

  beforeEach(async () => {
    e = crearEntornoContenido();
    autoria = new AutoriaUseCase(e.repo, e.bus, e.generarId, e.reloj.ahora);
    recursos = new RecursosUseCase(e.repo, e.almacen, e.firmador, e.bus, e.generarId, e.reloj.ahora);
    const d = await autoria.crear({ editorId: EDITORA, metadatos: metadatos(), texto: TEXTO });
    await autoria.reemplazarActividades({ editorId: EDITORA, lecturaId: d.lecturaId, actividades: actividadesCompletas(d.oraciones.map((o) => o.id)) });
    lecturaId = d.lecturaId;
  });

  const solicitar = (editorId = EDITORA) =>
    recursos.solicitarSubida({ editorId, lecturaId, tipo: 'IMAGEN', tipoMime: 'image/webp', bytes: WEBP.length, textoAlternativo: 'Un zorro mira la luna' });
  const subir = async () => {
    const s = await solicitar();
    return { s, vista: await recursos.recibirArchivo({ editorId: EDITORA, recursoId: s.recursoId, token: token(s.url), archivo: WEBP }) };
  };

  describe('paso 1: declarar el archivo', () => {
    it('devuelve una URL firmada que vence en 10 minutos y todavía no guarda nada', async () => {
      const s = await solicitar();
      expect(s.expiraEn).toBe(new Date(e.reloj.ahora().getTime() + VIGENCIA_SUBIDA_MS).toISOString());
      expect(s.url.startsWith(`/api/v1/backoffice/recursos/${s.recursoId}/archivo?token=`)).toBe(true);
      expect(e.almacen.archivos.size).toBe(0);
      expect((await e.repo.versionesDe(lecturaId))[0]!.propsSnapshot.recursos).toEqual([]);
    });

    it('solo la autora del borrador puede subir archivos', async () => {
      await expect(solicitar('otra')).rejects.toThrow(NoEsAutorError);
    });

    it(`una lectura admite hasta ${MAX_RECURSOS} archivos`, async () => {
      for (let i = 0; i < MAX_RECURSOS; i++) await subir();
      await expect(solicitar()).rejects.toThrow(new RegExp(`hasta ${MAX_RECURSOS}`));
    });

    it('una imagen sin texto alternativo no se acepta (accesibilidad)', async () => {
      await expect(
        recursos.solicitarSubida({ editorId: EDITORA, lecturaId, tipo: 'IMAGEN', tipoMime: 'image/webp', bytes: WEBP.length }),
      ).rejects.toThrow(RecursoInvalidoError);
    });
  });

  describe('paso 2: recibir el archivo', () => {
    it('lo guarda con su clave y formato, lo agrega al borrador y deja el evento', async () => {
      const { s, vista } = await subir();
      const clave = `lecturas/${lecturaId}/${s.recursoId}.webp`;
      expect(e.almacen.archivos.get(clave)).toEqual({ datos: WEBP, tipoMime: 'image/webp' });
      expect(vista).toEqual({
        id: s.recursoId, tipo: 'IMAGEN', tipoMime: 'image/webp', bytes: WEBP.length, textoAlternativo: 'Un zorro mira la luna', duracionSeg: null,
        url: `/api/v1/backoffice/recursos/${s.recursoId}/archivo`,
      });
      const [v] = await e.repo.versionesDe(lecturaId);
      expect(v!.propsSnapshot.recursos.map((r) => r.claveAlmacen)).toEqual([clave]);
      const evento = e.bus.publicados.at(-1)!;
      expect([evento.nombreEvento, evento.datos]).toEqual([EVENTOS_CONTENIDO.RECURSO_ADJUNTO, { actorId: EDITORA, recursoId: s.recursoId, tipo: 'IMAGEN', bytes: WEBP.length }]);
    });

    it('un enlace vencido (más de 10 minutos) ya no sirve', async () => {
      const s = await solicitar();
      e.reloj.avanzarMin(11);
      await expect(recursos.recibirArchivo({ editorId: EDITORA, recursoId: s.recursoId, token: token(s.url), archivo: WEBP })).rejects.toThrow(/venció/);
    });

    it('el enlace es de un archivo y una persona: no sirve para otro archivo ni para otra persona', async () => {
      const s = await solicitar();
      await expect(recursos.recibirArchivo({ editorId: EDITORA, recursoId: 'otro-recurso', token: token(s.url), archivo: WEBP })).rejects.toThrow(RecursoInvalidoError);
      await expect(recursos.recibirArchivo({ editorId: 'otra', recursoId: s.recursoId, token: token(s.url), archivo: WEBP })).rejects.toThrow(RecursoInvalidoError);
      await expect(recursos.recibirArchivo({ editorId: EDITORA, recursoId: s.recursoId, token: 'inventado', archivo: WEBP })).rejects.toThrow(RecursoInvalidoError);
    });

    it('si la versión ya no existe, no se encuentra', async () => {
      const firmado = e.firmador.firmar(
        { recursoId: 'r-x', versionId: 'no-existe', lecturaId, editorId: EDITORA, tipo: 'IMAGEN', tipoMime: 'image/webp', bytes: WEBP.length, textoAlternativo: 'Zorro', duracionSeg: null },
        new Date(e.reloj.ahora().getTime() + 60_000),
      );
      await expect(recursos.recibirArchivo({ editorId: EDITORA, recursoId: 'r-x', token: firmado, archivo: WEBP })).rejects.toThrow(NoEncontradoError);
    });

    it('si la lectura se envió a revisión mientras tanto, ya no recibe archivos (RN-14)', async () => {
      const s = await solicitar();
      await new PublicacionUseCase(e.repo, e.bus, e.reloj.ahora).enviarARevision({ editorId: EDITORA, lecturaId });
      await expect(recursos.recibirArchivo({ editorId: EDITORA, recursoId: s.recursoId, token: token(s.url), archivo: WEBP })).rejects.toThrow(VersionNoEditableError);
      expect(e.almacen.archivos.size).toBe(0);
    });
  });

  describe('quitar y descargar', () => {
    it('quitar un archivo que no está en la lectura avisa el error', async () => {
      await expect(recursos.quitar({ editorId: EDITORA, lecturaId, recursoId: 'no-esta' })).rejects.toThrow(DatoLecturaInvalidoError);
    });

    it('quitar lo saca del borrador', async () => {
      const { s } = await subir();
      const d = await recursos.quitar({ editorId: EDITORA, lecturaId, recursoId: s.recursoId });
      expect(d.recursos).toEqual([]);
    });

    it('un archivo desconocido, o que se perdió del almacén, no se encuentra', async () => {
      await expect(recursos.archivo('no-existe', false)).rejects.toThrow(NoEncontradoError);
      const { s } = await subir();
      e.almacen.archivos.clear();
      await expect(recursos.archivo(s.recursoId, false)).rejects.toThrow(NoEncontradoError);
    });

    it('el backoffice descarga archivos de borradores; la biblioteca no', async () => {
      const { s } = await subir();
      expect(await recursos.archivo(s.recursoId, false)).toEqual({ datos: WEBP, tipoMime: 'image/webp' });
      await expect(recursos.archivo(s.recursoId, true)).rejects.toThrow(NoEncontradoError);
    });
  });
});
