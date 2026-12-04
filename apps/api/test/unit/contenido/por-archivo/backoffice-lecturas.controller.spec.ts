import { StreamableFile } from '@nestjs/common';
import type { Request, Response } from 'express';
import { describe, expect, it, vi } from 'vitest';

import { CasosUsoContenido } from '../../../../src/modules/contenido/application/casos-uso-contenido';
import { BackofficeLecturasController } from '../../../../src/modules/contenido/interface/http/backoffice-lecturas.controller';
import { ErrorDeNegocio, ROLES_PERMITIDOS, UsuarioAutenticado } from '../../../../src/modules/shared-kernel/public-api';

/**
 * Nivel 1 — backoffice-lecturas.controller.ts: quién puede llamar a cada ruta (el editor escribe; el revisor aprueba o
 * devuelve) y que se delega con el usuario autenticado, nunca con un id enviado por el cliente. Doble: casos de uso espía.
 */
function preparar() {
  const espia = () => vi.fn(async () => 'ok');
  const casos = {
    autoria: { crear: espia(), actualizarBorrador: espia(), unirOraciones: espia(), dividirOracion: espia(), reemplazarActividades: espia(), reemplazarGrafo: espia(), nuevaVersion: espia() },
    publicacion: { listar: espia(), detalle: espia(), enviarARevision: espia(), aprobar: espia(), rechazar: espia(), archivar: espia() },
    recursos: { solicitarSubida: espia(), recibirArchivo: espia(), quitar: espia(), archivo: vi.fn(async () => ({ datos: Buffer.from('img'), tipoMime: 'image/webp' })) },
  };
  return { casos, ctrl: new BackofficeLecturasController(casos as unknown as CasosUsoContenido) };
}
const yo = (sub: string, rol: UsuarioAutenticado['rol']): UsuarioAutenticado => ({ sub, rol, mfa: true, sid: 's' });
const roles = (metodo: keyof BackofficeLecturasController) => Reflect.getMetadata(ROLES_PERMITIDOS, BackofficeLecturasController.prototype[metodo]);
const editora = yo('editora', 'EDITOR');
const revisor = yo('revisor', 'REVISOR');

describe('[Contenido][Core][Fast] BackofficeLecturasController: roles y delegación (RN-15)', () => {
  it('escribir es del editor; aprobar y devolver, del revisor; ver y archivar, de ambos', () => {
    const delEditor = ['crear', 'borrador', 'unir', 'dividir', 'actividades', 'grafo', 'nuevaVersion', 'enviar', 'solicitarSubida', 'subir', 'quitarRecurso'] as const;
    for (const m of delEditor) expect(roles(m), m).toEqual(['EDITOR']);
    for (const m of ['aprobar', 'rechazar'] as const) expect(roles(m), m).toEqual(['REVISOR']);
    for (const m of ['listar', 'detalle', 'archivar', 'archivo'] as const) expect(roles(m), m).toEqual(['EDITOR', 'REVISOR']);
  });

  it('la autoría usa el id del usuario autenticado', async () => {
    const { casos, ctrl } = preparar();
    const metadatos = { titulo: 'El zorro' } as never;
    await ctrl.crear(editora, { metadatos, texto: 'Hola.' });
    await ctrl.borrador(editora, 'l-1', { texto: 'Chau.' });
    await ctrl.unir(editora, 'l-1', 'o-1');
    await ctrl.dividir(editora, 'l-1', 'o-1', { posicion: 3 });
    await ctrl.actividades(editora, 'l-1', { actividades: [] });
    await ctrl.grafo(editora, 'l-1', { nodos: [] });
    await ctrl.nuevaVersion(editora, 'l-1');
    expect(casos.autoria.crear).toHaveBeenCalledWith({ editorId: 'editora', metadatos, texto: 'Hola.' });
    expect(casos.autoria.actualizarBorrador).toHaveBeenCalledWith({ editorId: 'editora', lecturaId: 'l-1', metadatos: undefined, texto: 'Chau.' });
    expect(casos.autoria.unirOraciones).toHaveBeenCalledWith({ editorId: 'editora', lecturaId: 'l-1', oracionId: 'o-1' });
    expect(casos.autoria.dividirOracion).toHaveBeenCalledWith({ editorId: 'editora', lecturaId: 'l-1', oracionId: 'o-1', posicion: 3 });
    expect(casos.autoria.reemplazarActividades).toHaveBeenCalledWith({ editorId: 'editora', lecturaId: 'l-1', actividades: [] });
    expect(casos.autoria.reemplazarGrafo).toHaveBeenCalledWith({ editorId: 'editora', lecturaId: 'l-1', nodos: [] });
    expect(casos.autoria.nuevaVersion).toHaveBeenCalledWith({ editorId: 'editora', lecturaId: 'l-1' });
  });

  it('la publicación pasa quién actúa y con qué rol', async () => {
    const { casos, ctrl } = preparar();
    await ctrl.listar(revisor);
    await ctrl.detalle(editora, 'l-1');
    await ctrl.enviar(editora, 'l-1');
    await ctrl.aprobar(revisor, 'l-1');
    await ctrl.rechazar(revisor, 'l-1', { comentario: 'Falta una pista.' });
    await ctrl.archivar(revisor, 'l-1');
    expect(casos.publicacion.listar).toHaveBeenCalledWith({ id: 'revisor', rol: 'REVISOR' });
    expect(casos.publicacion.detalle).toHaveBeenCalledWith({ id: 'editora', rol: 'EDITOR' }, 'l-1');
    expect(casos.publicacion.enviarARevision).toHaveBeenCalledWith({ editorId: 'editora', lecturaId: 'l-1' });
    expect(casos.publicacion.aprobar).toHaveBeenCalledWith({ revisorId: 'revisor', lecturaId: 'l-1' });
    expect(casos.publicacion.rechazar).toHaveBeenCalledWith({ revisorId: 'revisor', lecturaId: 'l-1', comentario: 'Falta una pista.' });
    expect(casos.publicacion.archivar).toHaveBeenCalledWith({ actor: { id: 'revisor', rol: 'REVISOR' }, lecturaId: 'l-1' });
  });
});

describe('[Contenido][Core][Fast] BackofficeLecturasController: archivos (RF-023)', () => {
  it('declarar una subida agrega quién la pide', async () => {
    const { casos, ctrl } = preparar();
    const dto = { lecturaId: 'l-1', tipo: 'IMAGEN', tipoMime: 'image/webp', bytes: 10, textoAlternativo: 'Zorro' };
    await ctrl.solicitarSubida(editora, dto);
    expect(casos.recursos.solicitarSubida).toHaveBeenCalledWith({ editorId: 'editora', ...dto });
  });

  it('el archivo debe llegar en binario; sin token se pasa vacío (y el caso de uso lo rechaza)', async () => {
    const { casos, ctrl } = preparar();
    expect(() => ctrl.subir(editora, 'r-1', 't', { body: { no: 'binario' } } as Request)).toThrow(ErrorDeNegocio);
    const archivo = Buffer.from('bytes');
    await ctrl.subir(editora, 'r-1', undefined as unknown as string, { body: archivo } as Request);
    expect(casos.recursos.recibirArchivo).toHaveBeenCalledWith({ editorId: 'editora', recursoId: 'r-1', token: '', archivo });
  });

  it('descargar desde el backoffice: cualquier estado, sin guardar en caché y sin adivinar el tipo', async () => {
    const { casos, ctrl } = preparar();
    const res = { set: vi.fn() };
    const archivo = await ctrl.archivo('r-1', res as unknown as Response);
    expect(casos.recursos.archivo).toHaveBeenCalledWith('r-1', false);
    expect(res.set).toHaveBeenCalledWith({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
    expect(archivo).toBeInstanceOf(StreamableFile);
    expect(archivo.getHeaders().type).toBe('image/webp');
  });

  it('quitar un archivo del borrador', async () => {
    const { casos, ctrl } = preparar();
    await ctrl.quitarRecurso(editora, 'l-1', 'r-1');
    expect(casos.recursos.quitar).toHaveBeenCalledWith({ editorId: 'editora', lecturaId: 'l-1', recursoId: 'r-1' });
  });
});
