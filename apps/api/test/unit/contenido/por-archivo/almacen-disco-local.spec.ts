import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { AlmacenDiscoLocal } from '../../../../src/modules/contenido/infrastructure/almacen/almacen-disco-local';

/**
 * Nivel 1 — almacen-disco-local.ts: el almacén de archivos en disco (en la nube será S3). Guarda los bytes exactos,
 * crea las carpetas que falten y nunca escribe ni lee fuera de su carpeta (caja blanca de la validación de la clave).
 */
let carpeta: string;
let almacen: AlmacenDiscoLocal;

beforeEach(async () => {
  carpeta = await mkdtemp(join(tmpdir(), 'almacen-local-'));
  almacen = new AlmacenDiscoLocal(carpeta);
});

afterEach(async () => {
  await rm(carpeta, { recursive: true, force: true });
});

describe('[Contenido][Menor][Fast] AlmacenDiscoLocal: guardar y leer', () => {
  it('guarda los bytes exactos (binario) creando las carpetas que falten', async () => {
    const binario = Buffer.from(Array.from({ length: 256 }, (_, i) => i));
    await almacen.guardar('lecturas/l-1/sub/r-1.webp', binario);
    expect(await readFile(join(carpeta, 'lecturas', 'l-1', 'sub', 'r-1.webp'))).toEqual(binario);
    expect(await almacen.leer('lecturas/l-1/sub/r-1.webp')).toEqual(binario);
  });

  it('guardar otra vez con la misma clave reemplaza el archivo', async () => {
    await almacen.guardar('a.bin', Buffer.from('primero'));
    await almacen.guardar('a.bin', Buffer.from('segundo'));
    expect((await almacen.leer('a.bin'))?.toString()).toBe('segundo');
  });

  it('leer algo que no es un archivo (una carpeta) devuelve null', async () => {
    await almacen.guardar('lecturas/x.bin', Buffer.from('x'));
    expect(await almacen.leer('lecturas')).toBeNull();
  });

  it('una carpeta relativa se resuelve a ruta absoluta', () => {
    expect((new AlmacenDiscoLocal('almacen-relativo') as unknown as { base: string }).base).toBe(resolve('almacen-relativo'));
  });
});

describe('[Contenido][Core][Fast] AlmacenDiscoLocal: no sale de su carpeta', () => {
  it.each(['../fuera.txt', 'a/../../fuera.txt', '.', ''])('rechaza la clave «%s»', async (clave) => {
    await expect(almacen.guardar(clave, Buffer.from('x'))).rejects.toThrow(/inválida/);
  });

  it('una clave con «..» que sigue dentro de la carpeta sí vale', async () => {
    await almacen.guardar('a/../b.txt', Buffer.from('dentro'));
    expect((await readFile(join(carpeta, 'b.txt'))).toString()).toBe('dentro');
  });
});
