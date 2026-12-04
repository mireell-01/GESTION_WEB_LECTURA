import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';

import { describe, expect, it } from 'vitest';

/**
 * Nivel 1 — los public-api.ts de los 12 módulos: la regla de dependencias del SRS (§5). Cada módulo tiene una sola
 * puerta de entrada; nadie de afuera toca su dominio, sus casos de uso ni su infraestructura. ESLint ya la vigila al
 * escribir; esta prueba la vuelve a comprobar en cada ejecución, leyendo los import de todo src/.
 */
const SRC = resolve(__dirname, '../../../src');
const MODULOS = join(SRC, 'modules');
const NOMBRES = readdirSync(MODULOS).filter((n) => statSync(join(MODULOS, n)).isDirectory()).sort();
/** Especificadores relativos de import/export, import() y require(). */
const IMPORTS = /(?:from\s+|import\s*\(\s*|require\(\s*|^import\s+)['"](\.[^'"]+)['"]/gm;

function archivosTs(carpeta: string): string[] {
  return readdirSync(carpeta).flatMap((n) => {
    const ruta = join(carpeta, n);
    if (statSync(ruta).isDirectory()) return archivosTs(ruta);
    return n.endsWith('.ts') && !n.endsWith('.d.ts') ? [ruta] : [];
  });
}

/** El módulo al que pertenece una ruta (null si está fuera de src/modules). */
function moduloDe(ruta: string): string | null {
  const rel = relative(MODULOS, ruta);
  return rel.startsWith('..') ? null : (rel.split(sep)[0] ?? null);
}

/** Cada import que cruza a otro módulo, con el archivo de destino relativo a ese módulo. */
type Cruce = { archivo: string; destino: string; moduloDestino: string; dentro: string };
let calculados: Cruce[] | null = null;

/** Se lee todo src/ una sola vez y se reutiliza en cada prueba. */
function cruces(): Cruce[] {
  return (calculados ??= leerCruces());
}

function leerCruces(): Cruce[] {
  return archivosTs(SRC).flatMap((archivo) => {
    const origen = moduloDe(archivo);
    return [...readFileSync(archivo, 'utf8').matchAll(IMPORTS)].flatMap(([, especificador = '']) => {
      const destino = resolve(dirname(archivo), especificador);
      const moduloDestino = moduloDe(destino);
      if (!moduloDestino || moduloDestino === origen) return [];
      const dentro = relative(join(MODULOS, moduloDestino), destino).split(sep).join('/');
      return [{ archivo: relative(SRC, archivo).split(sep).join('/'), destino: especificador, moduloDestino, dentro }];
    });
  });
}

const pascal = (nombre: string) => nombre.split('-').map((p) => p[0]!.toUpperCase() + p.slice(1)).join('');

describe('[Compartido][Core][Fast] Puertas públicas de los módulos (public-api.ts)', { timeout: 60_000 }, () => {
  it('hay 12 módulos y cada uno tiene su public-api.ts', () => {
    expect(NOMBRES).toHaveLength(12);
    for (const nombre of NOMBRES) expect(statSync(join(MODULOS, nombre, 'public-api.ts')).isFile(), nombre).toBe(true);
  });

  it('nadie entra a otro módulo por otra puerta que su public-api', () => {
    const lista = cruces();
    expect(lista.length, 'la prueba debe encontrar imports entre módulos').toBeGreaterThan(20);
    expect(lista.filter((c) => c.dentro !== 'public-api').map((c) => `${c.archivo} → ${c.destino}`)).toEqual([]);
  });

  it('el shared-kernel no depende de ningún otro módulo', () => {
    expect(cruces().filter((c) => c.archivo.startsWith('modules/shared-kernel/')).map((c) => c.destino)).toEqual([]);
  });

  it('la aplicación arma cada módulo a través de su public-api', () => {
    const desdeApp = cruces().filter((c) => c.archivo === 'app.module.ts').map((c) => c.moduloDestino).sort();
    expect(desdeApp).toEqual(NOMBRES);
  });

  // Se lee el código en vez de importarlo: importar los 12 módulos compila toda la API (12 s a solas) y, en la
  // corrida completa con cobertura, superó los 60 s (FIRST: Fast y Repeatable). Que cada módulo arranque de verdad
  // lo comprueba el Nivel 2, que levanta AppModule completo (test/integration/setup/app.ts).
  it('cada public-api exporta el módulo NestJS de su carpeta', () => {
    for (const nombre of NOMBRES) {
      const api = readFileSync(join(MODULOS, nombre, 'public-api.ts'), 'utf8');
      expect(api, nombre).toMatch(new RegExp(`^export \\* from '\\./${nombre}\\.module';$`, 'm'));
      const modulo = readFileSync(join(MODULOS, nombre, `${nombre}.module.ts`), 'utf8');
      expect(modulo, nombre).toMatch(new RegExp(`@Module\\(\\{[\\s\\S]*?\\}\\)\\s*export class ${pascal(nombre)}Module\\b`));
    }
  });
});
