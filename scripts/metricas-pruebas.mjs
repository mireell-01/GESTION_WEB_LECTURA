// Semanas 12 y 15 del plan de pruebas: cobertura y métricas de ejecución de las pruebas unitarias (API y web).
// Todo queda en coverage/ (en la raíz del proyecto, fuera de git):
//   coverage/api/index.html, coverage/web/index.html         → reportes de cobertura navegables
//   coverage/metricas/api-junit.xml, web-junit.xml            → resultados en XML (JUnit)
//   coverage/metricas/api-resultados.json, web-resultados.json → resultados en JSON
//   coverage/metricas/cobertura-por-modulo.csv               → cobertura agrupada por módulo
//   coverage/metricas/resultados-por-archivo.csv             → pruebas, aprobadas, fallidas y duración por archivo
//   coverage/metricas/resumen.json                           → totales para el análisis de datos
//
// Uso:  npm run test:cobertura
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SALIDA = resolve(RAIZ, 'coverage');
const METRICAS = resolve(SALIDA, 'metricas');

const REPORTEROS_COBERTURA = ['text-summary', 'html', 'json-summary', 'lcov'].map((r) => `--coverage.reporter=${r}`);

const PROYECTOS = [
  {
    nombre: 'api',
    carpeta: 'apps/api',
    // La API ya define en vitest.config.ts qué se mide (dominio y aplicación) y los umbrales 80/80/75/80.
    cobertura: ['--coverage'],
    agrupar: (ruta) => ruta.match(/src\/modules\/([^/]+)\//)?.[1] ?? 'otros',
  },
  {
    nombre: 'web',
    carpeta: 'apps/web',
    cobertura: ['--coverage.enabled', '--coverage.provider=v8', '--coverage.include=src/**'],
    agrupar: (ruta) => ruta.match(/src\/(?:features|shared)\/([^/]+)\//)?.[1] ?? 'paginas',
  },
];

function porcentaje(cubiertos, total) {
  return total === 0 ? 100 : Math.round((cubiertos / total) * 1000) / 10;
}

function celdaCsv(valor) {
  const texto = String(valor);
  return /[",\n]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
}

function csv(filas) {
  return `${filas.map((fila) => fila.map(celdaCsv).join(',')).join('\n')}\n`;
}

/** Corre Vitest con cobertura y con los resultados en JSON y JUnit. Devuelve el código de salida. */
function correr(p) {
  const desdeProyecto = (ruta) => relative(resolve(RAIZ, p.carpeta), ruta).replace(/\\/g, '/');
  const argumentos = [
    'vitest',
    'run',
    ...p.cobertura,
    `--coverage.reportsDirectory=${desdeProyecto(resolve(SALIDA, p.nombre))}`,
    ...REPORTEROS_COBERTURA,
    '--reporter=default',
    '--reporter=json',
    `--outputFile.json=${desdeProyecto(resolve(METRICAS, `${p.nombre}-resultados.json`))}`,
    '--reporter=junit',
    `--outputFile.junit=${desdeProyecto(resolve(METRICAS, `${p.nombre}-junit.xml`))}`,
  ];
  console.log(`\n▶ Pruebas unitarias de ${p.nombre} con cobertura…`);
  const r = spawnSync('npx', argumentos, { cwd: resolve(RAIZ, p.carpeta), stdio: 'inherit', shell: process.platform === 'win32' });
  return r.status ?? 1;
}

/** Cobertura por módulo a partir de coverage-summary.json. */
function coberturaPorModulo(p) {
  const archivo = resolve(SALIDA, p.nombre, 'coverage-summary.json');
  if (!existsSync(archivo)) return [];
  const resumen = JSON.parse(readFileSync(archivo, 'utf8'));
  const grupos = new Map();
  for (const [ruta, datos] of Object.entries(resumen)) {
    if (ruta === 'total') continue;
    const modulo = p.agrupar(ruta.replace(/\\/g, '/'));
    const g = grupos.get(modulo) ?? { archivos: 0, lines: [0, 0], branches: [0, 0], functions: [0, 0], statements: [0, 0] };
    g.archivos += 1;
    for (const medida of ['lines', 'branches', 'functions', 'statements']) {
      g[medida][0] += datos[medida].covered;
      g[medida][1] += datos[medida].total;
    }
    grupos.set(modulo, g);
  }
  return [...grupos.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([modulo, g]) => [
      p.nombre,
      modulo,
      g.archivos,
      porcentaje(...g.lines),
      porcentaje(...g.branches),
      porcentaje(...g.functions),
      porcentaje(...g.statements),
    ]);
}

/** Pruebas por archivo a partir del reporte JSON de Vitest. */
function resultadosPorArchivo(p) {
  const archivo = resolve(METRICAS, `${p.nombre}-resultados.json`);
  if (!existsSync(archivo)) return { filas: [], totales: null };
  const datos = JSON.parse(readFileSync(archivo, 'utf8'));
  const filas = datos.testResults.map((t) => {
    const casos = t.assertionResults;
    const duracion = casos.reduce((suma, c) => suma + (c.duration ?? 0), 0);
    return [
      p.nombre,
      relative(resolve(RAIZ, p.carpeta), t.name).replace(/\\/g, '/'),
      casos.length,
      casos.filter((c) => c.status === 'passed').length,
      casos.filter((c) => c.status === 'failed').length,
      casos.filter((c) => c.status === 'skipped' || c.status === 'pending' || c.status === 'todo').length,
      Math.round(duracion),
    ];
  });
  return {
    filas,
    totales: {
      archivos: datos.numTotalTestSuites,
      pruebas: datos.numTotalTests,
      aprobadas: datos.numPassedTests,
      fallidas: datos.numFailedTests,
      omitidas: datos.numPendingTests + (datos.numTodoTests ?? 0),
    },
  };
}

rmSync(SALIDA, { recursive: true, force: true });
mkdirSync(METRICAS, { recursive: true });

const salidas = Object.fromEntries(PROYECTOS.map((p) => [p.nombre, correr(p)]));

const coberturas = PROYECTOS.flatMap(coberturaPorModulo);
writeFileSync(
  resolve(METRICAS, 'cobertura-por-modulo.csv'),
  csv([['proyecto', 'modulo', 'archivos', 'lineas_%', 'ramas_%', 'funciones_%', 'sentencias_%'], ...coberturas]),
);

const resultados = PROYECTOS.map((p) => ({ p, ...resultadosPorArchivo(p) }));
writeFileSync(
  resolve(METRICAS, 'resultados-por-archivo.csv'),
  csv([
    ['proyecto', 'archivo_de_prueba', 'pruebas', 'aprobadas', 'fallidas', 'omitidas', 'duracion_ms'],
    ...resultados.flatMap((r) => r.filas),
  ]),
);

const resumen = {
  generadoEn: new Date().toISOString(),
  proyectos: Object.fromEntries(
    resultados.map(({ p, totales }) => {
      const archivo = resolve(SALIDA, p.nombre, 'coverage-summary.json');
      const total = existsSync(archivo) ? JSON.parse(readFileSync(archivo, 'utf8')).total : null;
      return [
        p.nombre,
        {
          salida: salidas[p.nombre] === 0 ? 'aprobado' : 'con fallas',
          pruebas: totales,
          cobertura: total && {
            lineas: total.lines.pct,
            ramas: total.branches.pct,
            funciones: total.functions.pct,
            sentencias: total.statements.pct,
          },
          // Patrón de fallas: qué archivos de prueba fallaron (vacío si todo pasó).
          archivosConFallas: resultados.find((r) => r.p === p).filas.filter((f) => f[4] > 0).map((f) => f[1]),
        },
      ];
    }),
  ),
};
writeFileSync(resolve(METRICAS, 'resumen.json'), `${JSON.stringify(resumen, null, 2)}\n`);

console.log(`\n✔ Reportes y métricas en ${relative(RAIZ, SALIDA)}/ (abre coverage/api/index.html y coverage/web/index.html).`);
for (const [nombre, datos] of Object.entries(resumen.proyectos)) {
  const c = datos.cobertura;
  console.log(
    `  ${nombre}: ${datos.pruebas?.aprobadas ?? 0}/${datos.pruebas?.pruebas ?? 0} pruebas aprobadas` +
      (c ? ` · cobertura líneas ${c.lineas}% · ramas ${c.ramas}%` : ''),
  );
}
process.exit(Object.values(salidas).every((s) => s === 0) ? 0 : 1);
