import { beforeEach, describe, expect, it } from 'vitest';

import { AutoriaUseCase } from '../../../../src/modules/contenido/application/use-cases/autoria.use-case';
import { BibliotecaUseCase, NIVEL_INICIAL, POR_PAGINA } from '../../../../src/modules/contenido/application/use-cases/biblioteca.use-case';
import { PublicacionUseCase } from '../../../../src/modules/contenido/application/use-cases/publicacion.use-case';
import { DatosMetadatos } from '../../../../src/modules/contenido/domain/value-objects/metadatos-lectura';
import { NoEncontradoError, RolUsuario } from '../../../../src/modules/shared-kernel/public-api';
import { actividadesCompletas, crearEntornoContenido, EntornoContenido, metadatos, TEXTO } from '../dobles';

/**
 * Nivel 1 — biblioteca.use-case.ts (RF-028): el adulto explora todo lo publicado; el niño solo lo de su edad y su nivel ± 1
 * (valores límite en los niveles 1 y 5). Los tipos de texto que se ofrecen son solo los que tienen lecturas.
 */
const NINO = 'nino';
const adulto = { sub: 'docente', rol: 'DOCENTE' as RolUsuario };
const nino = { sub: NINO, rol: 'ESTUDIANTE' as RolUsuario };

describe('[Contenido][Core][Fast] BibliotecaUseCase', () => {
  let e: EntornoContenido;
  let biblioteca: BibliotecaUseCase;
  let autoria: AutoriaUseCase;
  let publicacion: PublicacionUseCase;

  beforeEach(() => {
    e = crearEntornoContenido();
    autoria = new AutoriaUseCase(e.repo, e.bus, e.generarId, e.reloj.ahora);
    publicacion = new PublicacionUseCase(e.repo, e.bus, e.reloj.ahora);
    biblioteca = new BibliotecaUseCase(e.repo, e.lectores, e.nivelLector);
  });

  const publicar = async (cambios: Partial<DatosMetadatos>) => {
    const d = await autoria.crear({ editorId: 'editora', metadatos: metadatos(cambios), texto: TEXTO });
    await autoria.reemplazarActividades({ editorId: 'editora', lecturaId: d.lecturaId, actividades: actividadesCompletas(d.oraciones.map((o) => o.id)) });
    await publicacion.enviarARevision({ editorId: 'editora', lecturaId: d.lecturaId });
    await publicacion.aprobar({ revisorId: 'revisor', lecturaId: d.lecturaId });
    return d.lecturaId;
  };
  /** R2 en los niveles 1 a 5, un poema R2 y una lectura R3. */
  const estante = async () => {
    for (let nivel = 1; nivel <= 5; nivel++) await publicar({ titulo: `Cuento nivel ${nivel}`, nivelDificultad: nivel });
    await publicar({ titulo: 'Poema del mar', tipoTexto: 'POEMA', tematica: 'Mar' });
    await publicar({ titulo: 'Historieta grande', rangoEdad: 'R3', tipoTexto: 'HISTORIETA', nivelDificultad: 3 });
  };
  const titulos = (r: { lecturas: { titulo: string }[] }) => r.lecturas.map((l) => l.titulo);

  describe('adultos', () => {
    it('ven todo lo publicado, sin alcance, y los tipos en el orden del SRS', async () => {
      await estante();
      const r = await biblioteca.explorar(adulto, {});
      expect(r.lecturas).toHaveLength(7);
      expect([r.alcance, r.tipos]).toEqual([null, ['CUENTO', 'HISTORIETA', 'POEMA']]);
    });

    it('filtran por edad y nivel, y los tipos se cuentan en esa elección', async () => {
      await estante();
      const r = await biblioteca.explorar(adulto, { edad: 'R3', nivel: 3 });
      expect([titulos(r), r.tipos]).toEqual([['Historieta grande'], ['HISTORIETA']]);
    });

    it('un tema en blanco no filtra; uno con espacios se recorta', async () => {
      await estante();
      expect((await biblioteca.explorar(adulto, { tema: '   ' })).lecturas).toHaveLength(7);
      expect(titulos(await biblioteca.explorar(adulto, { tema: '  mar ' }))).toEqual(['Poema del mar']);
    });

    it(`pagina de ${POR_PAGINA} en ${POR_PAGINA}`, async () => {
      for (let i = 0; i <= POR_PAGINA; i++) await publicar({ titulo: `Lectura ${String(i).padStart(2, '0')}` });
      const p1 = await biblioteca.explorar(adulto, {});
      expect([p1.lecturas.length, p1.siguiente]).toEqual([POR_PAGINA, expect.any(String)]);
      const p2 = await biblioteca.explorar(adulto, { cursor: p1.siguiente! });
      expect([titulos(p2), p2.siguiente]).toEqual([[`Lectura ${POR_PAGINA}`], null]);
    });
  });

  describe('estudiantes (solo su edad y su nivel ± 1)', () => {
    it('sin perfil activo no ven nada', async () => {
      await estante();
      expect(await biblioteca.explorar(nino, {})).toEqual({ lecturas: [], siguiente: null, alcance: null, tipos: [] });
    });

    it(`sin nivel medido parten del nivel típico de su edad (R2 → ${NIVEL_INICIAL.R2})`, async () => {
      await estante();
      e.lectores.rangos.set(NINO, 'R2');
      const r = await biblioteca.explorar(nino, {});
      expect(r.alcance).toEqual({ rangoEdad: 'R2', niveles: [1, 2, 3] });
      expect(titulos(r).sort()).toEqual(['Cuento nivel 1', 'Cuento nivel 2', 'Cuento nivel 3', 'Poema del mar']);
    });

    it.each([
      [1, [1, 2]],
      [3, [2, 3, 4]],
      [5, [4, 5]],
    ])('con nivel %i ven los niveles %j (nunca fuera de 1 a 5)', async (nivel, esperados) => {
      e.lectores.rangos.set(NINO, 'R2');
      e.nivelLector.niveles.set(NINO, nivel);
      expect((await biblioteca.explorar(nino, {})).alcance?.niveles).toEqual(esperados);
    });

    it('si piden otra edad o un nivel fuera de su alcance, no ven lecturas pero sí los tipos de su alcance', async () => {
      await estante();
      e.lectores.rangos.set(NINO, 'R2');
      for (const filtro of [{ edad: 'R3' }, { nivel: 5 }]) {
        const r = await biblioteca.explorar(nino, filtro);
        expect([r.lecturas, r.siguiente, r.tipos]).toEqual([[], null, ['CUENTO', 'POEMA']]);
      }
    });

    it('un nivel dentro de su alcance filtra a ese nivel', async () => {
      await estante();
      e.lectores.rangos.set(NINO, 'R2');
      expect(titulos(await biblioteca.explorar(nino, { nivel: 1 }))).toEqual(['Cuento nivel 1']);
    });
  });

  describe('detalle de una lectura', () => {
    it('muestra los párrafos, la licencia y cuántas actividades hay en cada momento, sin respuestas', async () => {
      const id = await publicar({});
      const d = await biblioteca.detalle(adulto, id);
      expect(d.parrafos.map((p) => [p.numero, p.oraciones.length])).toEqual([[1, 2], [2, 3], [3, 1]]);
      expect(d).toMatchObject({ licencia: 'CC BY 4.0', imagenes: [], actividadesPorMomento: { ANTES: 1, DURANTE: 1, DESPUES: 1 } });
      expect(JSON.stringify(d)).not.toContain('respuestaCorrecta');
    });

    it('lo que no existe, no está publicado o se archivó no se encuentra', async () => {
      await expect(biblioteca.detalle(adulto, 'no-existe')).rejects.toThrow(NoEncontradoError);
      const borrador = await autoria.crear({ editorId: 'editora', metadatos: metadatos(), texto: TEXTO });
      await expect(biblioteca.detalle(adulto, borrador.lecturaId)).rejects.toThrow(NoEncontradoError);
      const archivada = await publicar({});
      await publicacion.archivar({ actor: { id: 'revisor', rol: 'REVISOR' }, lecturaId: archivada });
      await expect(biblioteca.detalle(adulto, archivada)).rejects.toThrow(NoEncontradoError);
    });

    it('el niño solo abre lecturas de su edad y su nivel; para él, las demás «no existen»', async () => {
      const suya = await publicar({ nivelDificultad: 2 });
      const dificil = await publicar({ nivelDificultad: 5 });
      const otraEdad = await publicar({ rangoEdad: 'R3' });
      await expect(biblioteca.detalle(nino, suya)).rejects.toThrow(NoEncontradoError); // aún sin perfil
      e.lectores.rangos.set(NINO, 'R2');
      expect((await biblioteca.detalle(nino, suya)).lecturaId).toBe(suya);
      await expect(biblioteca.detalle(nino, dificil)).rejects.toThrow(NoEncontradoError);
      await expect(biblioteca.detalle(nino, otraEdad)).rejects.toThrow(NoEncontradoError);
    });
  });
});
