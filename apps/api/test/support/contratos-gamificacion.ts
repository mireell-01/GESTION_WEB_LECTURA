/**
 * Pruebas de CONTRATO de los puertos de Gamificación: el libro de puntos y la cuenta del niño (GamificacionRepository)
 * y las versiones de los parámetros (ParametrosRepository). Cada contrato corre contra el doble en memoria y contra
 * PostgreSQL: si el doble se aparta de la base (orden, candado, idempotencia, retos vencidos), se nota aquí.
 */
import { beforeEach, expect, it, vi } from 'vitest';

import type { GamificacionRepository } from '../../src/modules/gamificacion/application/ports/gamificacion.ports';
import type { ParametrosRepository } from '../../src/modules/gamificacion/application/ports/parametros.repository';
import { CuentaGamificacion, EstadoCuenta } from '../../src/modules/gamificacion/domain/entities/cuenta-gamificacion';
import { RetoDiario } from '../../src/modules/gamificacion/domain/entities/reto-diario';
import { MonedasInsuficientesError, RecompensaYaCanjeadaError } from '../../src/modules/gamificacion/domain/errors/errores-gamificacion';
import { SIN_APARIENCIA } from '../../src/modules/gamificacion/domain/services/apariencia';
import { validarCanje } from '../../src/modules/gamificacion/domain/services/monedas';
import type { ParametrosGamificacion } from '../../src/modules/gamificacion/domain/services/parametros';
import { RACHA_VACIA } from '../../src/modules/gamificacion/domain/services/racha';
import { InsigniaCatalogo, ordenarCatalogo } from '../../src/modules/gamificacion/domain/services/reglas-insignia';
import { uuidV7 } from '../../src/modules/shared-kernel/public-api';

const AYER = '2026-12-01';
const HOY = '2026-12-02';
const AHORA = new Date('2026-12-02T15:00:00.000Z');

export function contratoGamificacionRepository(preparar: () => Promise<{ repo: GamificacionRepository }>): void {
  let repo: GamificacionRepository;
  let p: ParametrosGamificacion;
  let catalogo: InsigniaCatalogo[];

  /** Aplica un evento nuevo (o el indicado) con lo que haga `accion` sobre la cuenta. */
  const aplicar = (estudianteId: string, hoy: string, accion: (c: CuentaGamificacion, estado: EstadoCuenta) => void, origenId = uuidV7(), tipo: 'ITEM' | 'LECTURA' = 'ITEM') =>
    repo.aplicar(estudianteId, { tipo, origenId }, hoy, (estado) => {
      const c = new CuentaGamificacion(estado, catalogo, p, AHORA);
      accion(c, estado);
      return c;
    });
  const puntos = (estudianteId: string, hoy: string, cantidad: number) => aplicar(estudianteId, hoy, (c) => c.otorgarPuntos('LECTURA_COMPLETADA', cantidad, uuidV7()));
  const reto = (estudianteId: string, fecha: string, habilidad: 'LIT' | 'INF' | 'VOC' = 'VOC') =>
    RetoDiario.proponer({ id: uuidV7(), estudianteId, fecha, habilidad, lectura: null });

  beforeEach(async () => {
    ({ repo } = await preparar());
    p = await repo.parametros();
    catalogo = await repo.insignias();
  });

  it('los catálogos: parámetros vigentes, insignias en el orden del pasaporte y recompensas de los dos tipos', async () => {
    expect(p.version).toBeGreaterThanOrEqual(1);
    expect(catalogo.length).toBeGreaterThan(0);
    expect(catalogo).toEqual(ordenarCatalogo(catalogo));
    const recompensas = await repo.recompensas();
    expect(new Set(recompensas.map((r) => r.tipo))).toEqual(new Set(['ACCESORIO', 'PERSONAJE']));
    expect(recompensas.every((r) => Number.isInteger(r.costo) && r.costo > 0)).toBe(true);
    expect(await repo.recompensas()).toEqual(recompensas);
  });

  it('cada evento se aplica una sola vez; el resumen suma el total, lo de hoy y muestra lo último primero', async () => {
    const nino = uuidV7();
    const origen = uuidV7();
    const operar = vi.fn((c: CuentaGamificacion) => c.otorgarPuntos('ITEM_CORRECTO', 10, origen));
    expect(await aplicar(nino, AYER, operar, origen)).not.toBeNull();
    expect(await aplicar(nino, AYER, operar, origen)).toBeNull();
    expect(operar).toHaveBeenCalledTimes(1);
    await aplicar(nino, HOY, (c) => c.otorgarPuntos('LECTURA_COMPLETADA', 20, origen), origen, 'LECTURA');

    const r = await repo.resumen(nino, HOY);
    expect(r).toMatchObject({ puntosTotales: 30, puntosHoy: 20, monedasGastadas: 0 });
    expect(r.ultimos.map(({ motivo, puntos }) => ({ motivo, puntos }))).toEqual([
      { motivo: 'LECTURA_COMPLETADA', puntos: 20 },
      { motivo: 'ITEM_CORRECTO', puntos: 10 },
    ]);
    expect(r.ultimos.every((a) => a.creadoEn instanceof Date)).toBe(true);
  });

  it('el resumen muestra solo los 5 asientos más recientes', async () => {
    const nino = uuidV7();
    for (let i = 1; i <= 6; i++) await puntos(nino, HOY, i);
    expect((await repo.resumen(nino, HOY)).ultimos.map((a) => a.puntos)).toEqual([6, 5, 4, 3, 2]);
  });

  it('lo guardado vuelve al cargar la cuenta: insignias, avances y racha; otro niño no se mezcla', async () => {
    const nino = uuidV7();
    const deLecturas = catalogo.filter((i) => i.regla.tipo === 'LECTURAS');
    expect(deLecturas.length).toBeGreaterThan(0);
    await aplicar(nino, HOY, (c) => {
      c.contar('LECTURAS', uuidV7());
      c.registrarDiaLector(uuidV7());
    });

    let cargado: EstadoCuenta | undefined;
    await aplicar(nino, HOY, (_c, estado) => {
      cargado = { ...estado, ganadas: new Set(estado.ganadas), avances: new Map(estado.avances) };
    });
    for (const i of deLecturas) {
      expect(cargado?.avances.get(i.id), i.codigo).toBe(1);
      expect(cargado?.ganadas.has(i.id), i.codigo).toBe(i.regla.tipo === 'LECTURAS' && i.regla.meta === 1);
    }
    expect(cargado?.racha).toEqual({ dias: 1, mejor: 1, ultimaFecha: HOY, comodinSemana: null });

    const r = await repo.resumen(nino, HOY);
    expect([...r.avances.keys()].sort()).toEqual(deLecturas.map((i) => i.id).sort());
    expect([...r.ganadas.values()].every((d) => d.getTime() === AHORA.getTime())).toBe(true);
    expect(r.racha).toEqual({ dias: 1, mejor: 1, ultimaFecha: HOY, comodinSemana: null });

    const otro = await repo.resumen(uuidV7(), HOY);
    expect(otro).toMatchObject({ puntosTotales: 0, puntosHoy: 0, monedasGastadas: 0, racha: RACHA_VACIA, apariencia: SIN_APARIENCIA, ultimos: [] });
    expect(otro.ganadas.size + otro.avances.size + otro.canjeadas.size).toBe(0);
  });

  it('reto del día: uno por niño y día (gana el primero) y proponer uno nuevo vence los anteriores sin completar', async () => {
    const nino = uuidV7();
    expect(await repo.retoDe(nino, AYER)).toBeNull();
    const deAyer = reto(nino, AYER, 'INF');
    expect((await repo.proponerReto(deAyer)).datos).toEqual(deAyer.datos);
    const carrera = await repo.proponerReto(reto(nino, AYER, 'LIT'));
    expect(carrera.datos).toMatchObject({ id: deAyer.id, habilidad: 'INF' });

    await repo.proponerReto(reto(nino, HOY));
    expect((await repo.retoDe(nino, AYER))?.datos.estado).toBe('VENCIDO');
    expect((await repo.retoDe(nino, HOY))?.datos).toMatchObject({ estado: 'PROPUESTO', avance: 0, meta: 3, lectura: null });
    expect(await repo.retoDe(uuidV7(), HOY)).toBeNull();
  });

  it('el avance del reto se guarda con cada logro; completado, queda así aunque llegue el reto del día siguiente', async () => {
    const nino = uuidV7();
    await repo.proponerReto(reto(nino, HOY, 'VOC'));
    await aplicar(nino, HOY, (c) => c.avanzarReto('VOC'));
    expect((await repo.retoDe(nino, HOY))?.datos).toMatchObject({ avance: 1, estado: 'PROPUESTO', completadoEn: null });
    await aplicar(nino, HOY, (c) => c.avanzarReto('VOC'));
    await aplicar(nino, HOY, (c) => c.avanzarReto('VOC'));
    expect((await repo.retoDe(nino, HOY))?.datos).toMatchObject({ avance: 3, estado: 'COMPLETADO', completadoEn: AHORA });
    expect((await repo.resumen(nino, HOY)).ultimos.map((a) => a.motivo)).toContain('RETO_DEL_DIA');

    await repo.proponerReto(reto(nino, '2026-12-03'));
    expect((await repo.retoDe(nino, HOY))?.datos.estado).toBe('COMPLETADO');
  });

  it('el cuento del reto: solo a uno propuesto que no lo tenía, sin tocar el avance que ya lleva', async () => {
    const nino = uuidV7();
    const propuesto = await repo.proponerReto(reto(nino, HOY, 'VOC'));
    await aplicar(nino, HOY, (c) => c.avanzarReto('VOC'));
    const viejo = RetoDiario.desdePersistencia({ ...propuesto.datos });
    viejo.sugerir({ id: 'lectura-1', titulo: 'El zorro y el cóndor' });
    expect((await repo.sugerirLectura(viejo)).datos).toMatchObject({ avance: 1, lectura: { id: 'lectura-1', titulo: 'El zorro y el cóndor' } });

    const otro = RetoDiario.desdePersistencia({ ...propuesto.datos });
    otro.sugerir({ id: 'lectura-2', titulo: 'Otro cuento' });
    expect((await repo.sugerirLectura(otro)).datos.lectura).toEqual({ id: 'lectura-1', titulo: 'El zorro y el cóndor' });
  });

  it('canje: valida con el saldo y lo ya canjeado, registra una sola vez y devuelve las monedas que quedan', async () => {
    const nino = uuidV7();
    const lupa = [...(await repo.recompensas())].sort((a, b) => a.costo - b.costo)[0]!;
    await puntos(nino, HOY, 200);
    const validar = vi.fn((s: Parameters<typeof validarCanje>[0]) => validarCanje(s, lupa.costo));
    expect(await repo.canjear(nino, lupa, { id: uuidV7(), ahora: AHORA }, validar)).toBe(20 - lupa.costo);
    expect(validar).toHaveBeenCalledWith({ puntosTotales: 200, gastadas: 0, yaEsTuya: false });

    await expect(repo.canjear(nino, lupa, { id: uuidV7(), ahora: AHORA }, validar)).rejects.toBeInstanceOf(RecompensaYaCanjeadaError);
    expect(validar).toHaveBeenLastCalledWith({ puntosTotales: 200, gastadas: lupa.costo, yaEsTuya: true });
    const r = await repo.resumen(nino, HOY);
    expect(r.monedasGastadas).toBe(lupa.costo);
    expect([...r.canjeadas]).toEqual([lupa.id]);

    const sinPuntos = uuidV7();
    await expect(repo.canjear(sinPuntos, lupa, { id: uuidV7(), ahora: AHORA }, (s) => validarCanje(s, lupa.costo))).rejects.toBeInstanceOf(MonedasInsuficientesError);
    expect((await repo.resumen(sinPuntos, HOY)).canjeadas.size).toBe(0);
  });

  it('apariencia: nada puesto al empezar; al cambiarla se sabe lo canjeado; varias a la vez solo trae a quien tiene', async () => {
    const nino = uuidV7();
    const otro = uuidV7();
    const [lupa, personaje] = [(await repo.recompensas()).find((r) => r.tipo === 'ACCESORIO')!, (await repo.recompensas()).find((r) => r.tipo === 'PERSONAJE')!];
    expect(await repo.apariencia(nino)).toEqual(SIN_APARIENCIA);
    await puntos(nino, HOY, 100);
    await repo.canjear(nino, lupa, { id: uuidV7(), ahora: AHORA }, () => undefined);

    let canjeadas: string[] = [];
    const nueva = await repo.cambiarApariencia(nino, (actual, propias) => {
      canjeadas = [...propias];
      return { ...actual, accesorioId: lupa.id };
    });
    expect(canjeadas).toEqual([lupa.id]);
    expect(nueva).toEqual({ accesorioId: lupa.id, personajeId: null });
    await repo.cambiarApariencia(nino, (actual) => ({ ...actual, personajeId: personaje.id }));
    expect(await repo.apariencia(nino)).toEqual({ accesorioId: lupa.id, personajeId: personaje.id });
    expect(await repo.apariencias([nino, otro])).toEqual(new Map([[nino, { accesorioId: lupa.id, personajeId: personaje.id }]]));
    expect(await repo.apariencias([])).toEqual(new Map());
  });

  it('Copa: los puntos de cada niño entre dos días (incluidos); quien no ganó nada no aparece', async () => {
    const [a, b, c] = [uuidV7(), uuidV7(), uuidV7()];
    await puntos(a, '2026-11-30', 10);
    await puntos(a, HOY, 20);
    await puntos(a, '2026-12-07', 40);
    await puntos(b, AYER, 5);
    expect(await repo.puntosEntre([a, b, c], '2026-11-30', '2026-12-06')).toEqual(new Map([[a, 30], [b, 5]]));
    expect(await repo.puntosEntre([b], '2026-12-02', '2026-12-06')).toEqual(new Map());
    expect(await repo.puntosEntre([], '2026-11-30', '2026-12-06')).toEqual(new Map());
  });
}

export function contratoParametrosRepository(preparar: () => Promise<{ repo: ParametrosRepository }>): void {
  let repo: ParametrosRepository;

  beforeEach(async () => {
    ({ repo } = await preparar());
  });

  it('las versiones van de la más reciente a la más antigua; la 1 la sembró la migración, sin autora', async () => {
    const versiones = await repo.versiones();
    expect(versiones.map((v) => v.version)).toEqual([...versiones.map((v) => v.version)].sort((x, y) => y - x));
    expect(versiones.at(-1)).toMatchObject({ version: 1, creadoPor: null });
  });

  it('publicar guarda la versión siguiente, vigente desde ese momento, con su autora y sus parámetros', async () => {
    const antes = (await repo.versiones())[0]!.version;
    const admin = uuidV7();
    const ahora = new Date(Date.now() - 1000);
    const parametros = { puntos: { itemCorrecto: 10 }, insignias: { PRIMERA_LECTURA: 1 } };
    expect(await repo.publicar({ parametros, creadoPor: admin, ahora })).toBe(antes + 1);
    expect((await repo.versiones())[0]).toEqual({ version: antes + 1, vigenteDesde: ahora, creadoPor: admin, creadoEn: ahora, parametros });
  });

  it('dos publicaciones a la vez reciben números distintos y seguidos', async () => {
    const antes = (await repo.versiones())[0]!.version;
    const admin = uuidV7();
    const ahora = new Date(Date.now() - 1000);
    const numeros = await Promise.all([repo.publicar({ parametros: {}, creadoPor: admin, ahora }), repo.publicar({ parametros: {}, creadoPor: admin, ahora })]);
    expect(numeros.sort()).toEqual([antes + 1, antes + 2]);
  });
}
