import { afterEach, describe, expect, it, vi } from 'vitest';

import { comparacionSemana, HABILIDAD_FAMILIA } from '@/features/acompanamiento/tipos';
import { ESTADO_CUENTA, fechaHora, NOMBRE_ROL } from '@/features/administracion/tipos';
import { ATAJOS, QUE_HACE_EL_ASISTENTE } from '@/features/asistente/tipos';
import { EDADES as EDADES_AVENTURA, ESTADO_MISION, HABILIDADES as HABILIDADES_AVENTURA } from '@/features/aventura/tipos';
import {
  EDADES as EDADES_CONTENIDO,
  ESTADOS,
  HABILIDADES as HABILIDADES_CONTENIDO,
  kb,
  MODALIDADES,
  MODALIDADES_POR_TIPO,
  TIPOS_ACTIVIDAD,
} from '@/features/contenido/tipos';
import { estrellas, HABILIDAD_CORTA, HABILIDAD_INFANTIL, ORDEN, textosParaEscuchar } from '@/features/diagnostico/tipos';
import { diaEnPalabras, EMOJI_STICKER, guardarArchivo, hoyEnLima, NOMBRE_GRADO, NOMBRE_STICKER } from '@/features/escuela/tipos';
import { EMOJI_INSIGNIA, EMOJI_RECOMPENSA, LUGAR_ACCESORIO, motivoInfantil, PISTA_INSIGNIA } from '@/features/gamificacion/tipos';
import { MESES, NOMBRE_RANGO } from '@/features/iam/tipos';
import { HABILIDAD as HABILIDAD_LECTURA, LETRAS, RUBRICA } from '@/features/lectura/tipos';
import { CHIP_NIVEL } from '@/features/progreso/tipos';
import {
  fechaCorta,
  HABILIDADES,
  horaLima,
  mensajeDeSeguimiento,
  motivosRiesgo,
  NOMBRE_HABILIDAD,
  NOMBRE_NIVEL,
  textoCelda,
} from '@/features/seguimiento/tipos';
import { ErrorApi } from '@/shared/api/client';

/**
 * Nivel 1 — los archivos tipos.ts de la web: además de los contratos con la API traen los textos que ve cada persona
 * y unas funciones pequeñas (fechas de Lima, estrellas, motivos de puntos, alertas). Dobles: reloj falso de Vitest
 * (Fake), un document y un URL de mentira para guardar un archivo (Stub + Spy).
 */
const CINCO = ['ARG', 'CRI', 'INF', 'LIT', 'VOC'];
const claves = (o: object) => Object.keys(o).sort();

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('[Compartido][Core][Fast] Fechas y horas de Lima (UTC−5), no del servidor ni del equipo', () => {
  // 03:10 en UTC del 5 de diciembre son las 22:10 del 4 de diciembre en Lima.
  const NOCHE_EN_LIMA = '2026-12-05T03:10:00Z';

  it('fechaHora muestra el día y la hora de Lima', () => {
    const texto = fechaHora(NOCHE_EN_LIMA);
    expect(texto).toMatch(/^4 dic\.? 2026/);
    expect(texto).toContain('10:10');
  });

  it('fechaCorta usa el día de Lima aunque en UTC ya sea el día siguiente', () => {
    expect(fechaCorta(NOCHE_EN_LIMA)).toMatch(/^4 dic\.?$/);
  });

  it('horaLima muestra la hora de Lima con dos cifras', () => {
    expect(horaLima('2026-12-04T11:05:00Z')).toMatch(/^06:05/);
    expect(horaLima(NOCHE_EN_LIMA)).toMatch(/^10:10/);
  });

  it('diaEnPalabras escribe el día de la semana y el mes en español', () => {
    expect(diaEnPalabras('2026-10-22')).toMatch(/^jueves,? 22 de octubre$/);
    expect(diaEnPalabras('2026-12-31')).toMatch(/^jueves,? 31 de diciembre$/);
  });

  it.each([
    ['a las 22:10 de Lima (03:10 UTC del día siguiente) todavía es el día 4', '2026-12-05T03:10:00Z', '2026-12-04'],
    ['a las 00:00 de Lima (05:00 UTC) ya es el día 5', '2026-12-05T05:00:00Z', '2026-12-05'],
    ['límite: a las 23:59 de Lima sigue siendo el día 4', '2026-12-05T04:59:00Z', '2026-12-04'],
  ])('hoyEnLima: %s', (_caso, ahora, hoy) => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(ahora));
    expect(hoyEnLima()).toBe(hoy);
  });
});

describe('[Diagnóstico][Core][Fast] Estrellas del niño: un logro, nunca una nota (CNEB: 40 · 65 · 85)', () => {
  it.each([
    [0, 0],
    [39.99, 0],
    [40, 1],
    [64.99, 1],
    [65, 2],
    [84.99, 2],
    [85, 3],
    [100, 3],
  ])('maestría %d → %d estrellas', (valor, esperado) => {
    expect(estrellas(valor)).toBe(esperado);
  });
});

describe('[Diagnostico][Menor][Fast] Lo que dice la voz en el reto inicial a los 6 y 7 años (RF-050)', () => {
  const toby = {
    lectura: {
      titulo: 'Toby en el parque',
      texto: 'Toby es un perro pequeño. Tiene manchas negras. Cada mañana corre al parque con Ana. Allí juega con una pelota roja. Cuando se cansa, toma agua y duerme bajo un árbol.',
    },
    enunciado: '¿Por qué Toby toma agua?',
    opciones: ['Porque corrió y jugó mucho', 'Porque la pelota es roja', 'Porque Ana se fue'],
  };

  it('la lectura: primero el título y luego cada oración por separado (la voz hace sus pausas)', () => {
    expect(textosParaEscuchar(toby).lectura).toEqual([
      'Toby en el parque',
      'Toby es un perro pequeño.',
      'Tiene manchas negras.',
      'Cada mañana corre al parque con Ana.',
      'Allí juega con una pelota roja.',
      'Cuando se cansa, toma agua y duerme bajo un árbol.',
    ]);
  });

  it('la pregunta: el enunciado y cada opción con su letra, como en las lecturas', () => {
    expect(textosParaEscuchar(toby).pregunta).toEqual(['¿Por qué Toby toma agua?', 'A: Porque corrió y jugó mucho', 'B: Porque la pelota es roja', 'C: Porque Ana se fue']);
  });

  it.each([
    ['signos de admiración y de pregunta', '¡Qué día tan bonito! ¿Vamos al río? Sí, vamos.', ['¡Qué día tan bonito!', '¿Vamos al río?', 'Sí, vamos.']],
    ['puntos suspensivos y saltos de línea', 'Había una vez…\nun cóndor.', ['Había una vez…', 'un cóndor.']],
    ['una última frase sin punto', 'Killa canta. Su mamá la escucha', ['Killa canta.', 'Su mamá la escucha']],
    ['un texto vacío (solo se lee el título)', '   ', []],
  ])('con %s, no se pierde ni se repite nada', (_caso, texto, oraciones) => {
    expect(textosParaEscuchar({ ...toby, lectura: { titulo: 'T', texto } }).lectura).toEqual(['T', ...oraciones]);
  });
});

describe('[Acompañamiento][Menor][Fast] La familia compara la semana con la anterior (RF-071)', () => {
  it.each([
    ['sin lectura en ninguna de las dos', 0, 0, 'La semana anterior: 0 min'],
    ['el mismo tiempo', 20, 20, 'Igual que la semana anterior'],
    ['más tiempo', 30, 15, '15 min más que la semana anterior'],
    ['menos tiempo', 10, 15, '5 min menos que la semana anterior'],
    ['empezó a leer esta semana', 12, 0, '12 min más que la semana anterior'],
  ])('%s', (_caso, actual, anterior, texto) => {
    expect(comparacionSemana(actual, anterior)).toBe(texto);
  });
});

describe('[Gamificación][Menor][Fast] Por qué ganó puntos, en palabras de niño (RF-056)', () => {
  it.each([
    ['ITEM_CORRECTO', 'Respuesta correcta'],
    ['CORRECTO_TRAS_PISTA', 'Corregiste con una pista'],
    ['LECTURA_COMPLETADA', 'Lectura terminada'],
    ['RETO_DEL_DIA', 'Reto del día cumplido'],
    ['RACHA_7', 'Racha de 7 días'],
    ['RACHA_30', 'Racha de 30 días'],
    ['RACHA_', 'Puntos ganados'],
    ['UN_MOTIVO_NUEVO', 'Puntos ganados'],
  ])('%s → «%s»', (motivo, texto) => {
    expect(motivoInfantil(motivo)).toBe(texto);
  });

  it('cada insignia tiene su dibujo y su pista, y cada accesorio que luce el avatar se puede ganar', () => {
    expect(claves(PISTA_INSIGNIA)).toEqual(claves(EMOJI_INSIGNIA));
    for (const accesorio of Object.keys(LUGAR_ACCESORIO)) expect(EMOJI_RECOMPENSA[accesorio]).toBeDefined();
  });
});

describe('[Seguimiento][Core][Fast] Lo que lee la docente en el mapa de calor y las alertas (RF-063, RF-066)', () => {
  it.each([
    ['sin respuestas aún', { habilidad: 'LIT', valor: null, items: 0, nivel: null }, 'sin datos'],
    ['con nivel declarado, redondeado', { habilidad: 'INF', valor: 72.6, items: 6, nivel: 'A' }, 'Logrado (73)'],
    ['con menos de 5 ítems todavía no hay nivel', { habilidad: 'VOC', valor: 30.2, items: 3, nivel: null }, 'Aún descubriendo (30)'],
  ] as const)('celda %s', (_caso, celda, texto) => {
    expect(textoCelda(celda)).toBe(texto);
  });

  it('una alerta puede tener los dos motivos, cada uno en palabras de la docente', () => {
    expect(
      motivosRiesgo({ enRiesgo: true, motivos: ['SIN_ACTIVIDAD', 'HABILIDADES_EN_INICIO'], diasSinActividad: 9, habilidadesEnInicio: ['INF', 'VOC'] }),
    ).toEqual(['9 días sin actividad', '2 habilidades en inicio: inferencias, vocabulario']);
  });

  it('un niño que nunca leyó no tiene "días sin actividad": aún no empieza', () => {
    expect(motivosRiesgo({ enRiesgo: true, motivos: ['SIN_ACTIVIDAD'], diasSinActividad: null, habilidadesEnInicio: [] })).toEqual([
      'Aún no empieza a leer',
    ]);
  });

  it('RN-17: un aula ajena se ve igual que una que no existe (404 → el mismo mensaje)', () => {
    expect(mensajeDeSeguimiento(new ErrorApi(404, 'Aula no encontrada'), 'No encontramos esa aula.')).toBe('No encontramos esa aula.');
  });

  it('otros errores conservan su mensaje y, sin conexión, se pide revisar el internet', () => {
    expect(mensajeDeSeguimiento(new ErrorApi(403, 'No tienes permiso.'), 'x')).toBe('No tienes permiso.');
    expect(mensajeDeSeguimiento(new TypeError('Failed to fetch'), 'x')).toMatch(/No hay conexión/);
  });
});

describe('[Contenido][Menor][Fast] Tamaño de un archivo en KB para la docente', () => {
  it.each([
    ['un archivo vacío muestra al menos 1 KB', 0, '1 KB'],
    ['menos de medio KB también', 300, '1 KB'],
    ['redondea al KB más cercano', 1536, '2 KB'],
    ['el límite de imagen', 200 * 1024, '200 KB'],
    ['con separador de miles de Perú', 1536 * 1024, '1,536 KB'],
  ])('%s', (_caso, bytes, texto) => {
    expect(kb(bytes)).toBe(texto);
  });

  it('cada tipo de actividad solo ofrece formas de responder que existen', () => {
    expect(claves(MODALIDADES_POR_TIPO)).toEqual(claves(TIPOS_ACTIVIDAD));
    for (const modalidades of Object.values(MODALIDADES_POR_TIPO)) {
      expect(modalidades.length).toBeGreaterThan(0);
      for (const m of modalidades) expect(MODALIDADES[m]).toBeDefined();
    }
    expect(ESTADOS.PUBLICADO.texto).toBe('Publicada');
  });
});

describe('[Escuela][Menor][Fast] Guardar en el equipo un archivo que llegó de la API (tarjetas PIN)', () => {
  it('crea un enlace de descarga con el nombre pedido, lo usa y libera la memoria después', () => {
    vi.useFakeTimers();
    const crear = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:tarjetas');
    const liberar = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    const enlace = { href: '', download: '', click: vi.fn(), remove: vi.fn() };
    const agregar = vi.fn();
    vi.stubGlobal('document', { createElement: vi.fn(() => enlace), body: { appendChild: agregar } });

    const pdf = new Blob(['%PDF'], { type: 'application/pdf' });
    guardarArchivo(pdf, 'tarjetas-4A.pdf');

    expect(crear).toHaveBeenCalledWith(pdf);
    expect(enlace).toMatchObject({ href: 'blob:tarjetas', download: 'tarjetas-4A.pdf' });
    expect(agregar).toHaveBeenCalledWith(enlace);
    expect(enlace.click).toHaveBeenCalledOnce();
    expect(enlace.remove).toHaveBeenCalledOnce();
    expect(liberar).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    expect(liberar).toHaveBeenCalledWith('blob:tarjetas');
  });
});

describe('[Compartido][Menor][Fast] Los mismos nombres en todas las pantallas', () => {
  it('las 5 habilidades del SRS están en cada pantalla que las nombra', () => {
    for (const tabla of [HABILIDAD_FAMILIA, HABILIDAD_CORTA, HABILIDAD_INFANTIL, NOMBRE_HABILIDAD, HABILIDAD_LECTURA, HABILIDADES_AVENTURA, HABILIDADES_CONTENIDO]) {
      expect(claves(tabla)).toEqual(CINCO);
    }
    expect([...ORDEN].sort()).toEqual(CINCO);
    expect([...HABILIDADES].sort()).toEqual(CINCO);
  });

  it('los 4 niveles CNEB tienen nombre y color de chip; los rangos de edad dicen lo mismo en todas partes', () => {
    expect(claves(CHIP_NIVEL)).toEqual(claves(NOMBRE_NIVEL));
    expect(Object.values(NOMBRE_NIVEL)).toEqual(['En inicio', 'En proceso', 'Logrado', 'Destacado']);
    expect(EDADES_AVENTURA).toEqual(NOMBRE_RANGO);
    expect(EDADES_CONTENIDO).toEqual(NOMBRE_RANGO);
  });

  it('textos fijos: 12 meses, 6 grados, 5 letras de opción, rúbrica de 3 niveles y stickers con nombre', () => {
    expect(MESES).toHaveLength(12);
    expect(Object.keys(NOMBRE_GRADO)).toHaveLength(6);
    expect(LETRAS).toEqual(['A', 'B', 'C', 'D', 'E']);
    expect(RUBRICA.map((r) => r.nivel)).toEqual([1, 2, 3]);
    expect(claves(NOMBRE_STICKER)).toEqual(claves(EMOJI_STICKER));
  });

  it('textos de estado y del asistente que leen los adultos', () => {
    expect(ESTADO_CUENTA.PENDIENTE_VERIFICACION.tipo).toBe('aviso');
    expect(NOMBRE_ROL.FAMILIAR).toBe('Familia');
    expect(ESTADO_MISION.COMPLETADA.chip).toBe('exito');
    expect(ATAJOS).toHaveLength(4);
    // ADR-008: lo que se promete a la familia antes de activar el asistente.
    expect(QUE_HACE_EL_ASISTENTE).toContain('nunca le da la respuesta');
    expect(QUE_HACE_EL_ASISTENTE).toContain('no pide datos personales');
  });
});
