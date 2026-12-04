import { describe, expect, it, vi } from 'vitest';

import { CatalogoLecturas } from '../../../../src/modules/contenido/infrastructure/catalogo-lecturas';
import {
  FuenteAsignable,
  FuenteFichasLectura,
  PrismaService,
  RegistroCatalogoAsignable,
  RegistroFichasLectura,
  uuidV7,
} from '../../../../src/modules/shared-kernel/public-api';

/**
 * Nivel 1 — catalogo-lecturas.ts: lo que Contenido aporta al catálogo que el docente asigna (RF-018) y a las misiones de
 * Aventura (RF-032): solo lecturas publicadas y no archivadas. Dobles: Prisma con consultas espía y registros que
 * capturan la fuente registrada.
 */
type Fila = { id: string; versionPublicada: { titulo: string; rangoEdad: string; nivelDificultad: number; tematica: string; habilidadesObjetivo: string[] } | null };

const fila = (titulo: string, cambios: Partial<NonNullable<Fila['versionPublicada']>> = {}, id = uuidV7()): Fila => ({
  id,
  versionPublicada: { titulo, rangoEdad: 'R2', nivelDificultad: 2, tematica: 'Animales', habilidadesObjetivo: ['LIT'], ...cambios },
});

function preparar(filas: Fila[]) {
  const prisma = {
    lectura: {
      findMany: vi.fn(async () => filas),
      findFirst: vi.fn(async (args: { where: { id: string } }) => filas.find((f) => f.id === args.where.id) ?? null),
    },
  };
  let catalogo: FuenteAsignable | undefined;
  let fichas: FuenteFichasLectura | undefined;
  const registroCatalogo = { registrar: (f: FuenteAsignable) => (catalogo = f) } as unknown as RegistroCatalogoAsignable;
  const registroFichas = { registrar: (f: FuenteFichasLectura) => (fichas = f) } as unknown as RegistroFichasLectura;
  new CatalogoLecturas(prisma as unknown as PrismaService, registroCatalogo, registroFichas).onModuleInit();
  return { prisma, catalogo: catalogo!, fichas: fichas! };
}

describe('[Contenido][Core][Fast] Catálogo asignable de lecturas (RF-018)', () => {
  it('lista solo lecturas publicadas y vigentes, por título en español, con su edad y nivel', async () => {
    const { prisma, catalogo } = preparar([fila('Zorro'), fila('Árbol viejo', { rangoEdad: 'R3', nivelDificultad: 4 }), { id: uuidV7(), versionPublicada: null }]);
    const lista = await catalogo.listar();
    expect(lista.map((c) => [c.titulo, c.detalle, c.tipo])).toEqual([
      ['Árbol viejo', '10–12 años · nivel 4', 'LECTURA'],
      ['Zorro', '8–9 años · nivel 2', 'LECTURA'],
    ]);
    expect(prisma.lectura.findMany).toHaveBeenCalledWith({ where: { archivadaEn: null, versionPublicadaId: { not: null } }, include: { versionPublicada: true } });
  });

  it('una edad que no conoce se muestra tal cual', async () => {
    const { catalogo } = preparar([fila('Raro', { rangoEdad: 'R9', nivelDificultad: 1 })]);
    expect((await catalogo.listar())[0]!.detalle).toBe('R9 · nivel 1');
  });

  it('buscar: un id que no es UUID ni siquiera consulta la base', async () => {
    const { prisma, catalogo } = preparar([]);
    expect(await catalogo.buscar('no-es-uuid')).toBeNull();
    expect(prisma.lectura.findFirst).not.toHaveBeenCalled();
  });

  it('buscar: encuentra una vigente; una archivada o sin publicar es null', async () => {
    const vigente = fila('Zorro');
    const sinPublicar: Fila = { id: uuidV7(), versionPublicada: null };
    const { prisma, catalogo } = preparar([vigente, sinPublicar]);
    expect(await catalogo.buscar(vigente.id)).toEqual({ id: vigente.id, tipo: 'LECTURA', titulo: 'Zorro', detalle: '8–9 años · nivel 2' });
    expect(prisma.lectura.findFirst).toHaveBeenCalledWith({ where: { id: vigente.id, archivadaEn: null }, include: { versionPublicada: true } });
    expect(await catalogo.buscar(sinPublicar.id)).toBeNull();
    expect(await catalogo.buscar(uuidV7())).toBeNull();
  });
});

describe('[Contenido][Menor][Fast] Fichas de lectura para las misiones (RF-032)', () => {
  it('pide a la base solo los ids válidos; si no queda ninguno, no consulta', async () => {
    const zorro = fila('Zorro', { habilidadesObjetivo: ['LIT', 'INF'] });
    const { prisma, fichas } = preparar([zorro]);
    expect(await fichas.fichas(['malo', 'tambien-malo'])).toEqual([]);
    expect(prisma.lectura.findMany).not.toHaveBeenCalled();

    expect(await fichas.fichas([zorro.id, 'malo'])).toEqual([
      { id: zorro.id, titulo: 'Zorro', rangoEdad: 'R2', nivelDificultad: 2, tematica: 'Animales', habilidadesObjetivo: ['LIT', 'INF'] },
    ]);
    expect(prisma.lectura.findMany).toHaveBeenCalledWith({
      where: { id: { in: [zorro.id] }, archivadaEn: null, versionPublicadaId: { not: null } },
      include: { versionPublicada: true },
    });
  });

  it('las publicadas de una edad salen por título y sin las que perdieron su versión', async () => {
    const { prisma, fichas } = preparar([fila('Luna'), fila('Ballena'), { id: uuidV7(), versionPublicada: null }]);
    expect((await fichas.publicadas('R2')).map((f) => f.titulo)).toEqual(['Ballena', 'Luna']);
    expect(prisma.lectura.findMany).toHaveBeenCalledWith({ where: { archivadaEn: null, versionPublicada: { is: { rangoEdad: 'R2' } } }, include: { versionPublicada: true } });
  });
});
