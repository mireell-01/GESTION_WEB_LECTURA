/**
 * Prueba de CONTRATO de los puertos del Diagnóstico (RF-034 a RF-037): DiagnosticoRepository (un solo reto sin terminar
 * por niño, único por niño/tipo/secuencia, lo respondido no se cambia ni se pierde) y BancoItems (cada edad y forma con
 * sus preguntas en orden, repartidas por igual en las 5 habilidades). Corre contra los dobles y contra PostgreSQL.
 */
import { beforeEach, expect, it } from 'vitest';

import type { BancoItems, DiagnosticoRepository } from '../../src/modules/diagnostico/application/ports/diagnostico.ports';
import { Diagnostico } from '../../src/modules/diagnostico/domain/entities/diagnostico';
import type { ItemDiagnostico } from '../../src/modules/diagnostico/domain/entities/item-diagnostico';
import { ITEMS_POR_RANGO, ORDEN_HABILIDADES } from '../../src/modules/diagnostico/domain/value-objects/plan-diagnostico';
import { HABILIDADES, RANGOS_EDAD, uuidV7 } from '../../src/modules/shared-kernel/public-api';

const INICIO = new Date('2026-12-02T15:00:00.000Z');
const minuto = (n: number) => new Date(INICIO.getTime() + n * 60_000);

export function contratoDiagnosticoRepository(preparar: () => Promise<{ repo: DiagnosticoRepository; banco: BancoItems }>): void {
  let repo: DiagnosticoRepository;
  let banco: BancoItems;
  const inicial = (estudianteId = uuidV7()) => Diagnostico.crearInicial({ id: uuidV7(), estudianteId, rangoEdad: 'R2' });
  const reevaluacion = (estudianteId: string, secuencia: number) =>
    Diagnostico.crearReevaluacion({ id: uuidV7(), estudianteId, rangoEdad: 'R2', secuencia, asignadoPor: uuidV7() });
  const items = (d: Diagnostico) => banco.items(d.rangoEdad, d.forma);
  /** Responde n preguntas en orden (la correcta si acierta), un minuto después de la anterior. */
  const responder = async (d: Diagnostico, n: number, acierta = true) => {
    const lista = await items(d);
    for (let i = 0; i < n; i++) {
      const item = d.siguiente(lista) as ItemDiagnostico;
      d.responder(lista, item.id, acierta ? item.indiceCorrecto : (item.indiceCorrecto + 1) % item.opciones.length, minuto(d.respondidos + 1));
    }
  };
  const creado = async (d: Diagnostico) => {
    expect(await repo.crear(d)).toBe(true);
    return d;
  };
  const terminar = async (d: Diagnostico) => {
    d.comenzar(INICIO);
    await responder(d, d.totalItems - d.respondidos);
    d.finalizar(await items(d), minuto(30));
    await repo.guardar(d);
    return d;
  };

  beforeEach(async () => {
    ({ repo, banco } = await preparar());
  });

  it('crear y buscar: vuelve tal cual nació; un id que no existe (o no es UUID) no se encuentra', async () => {
    const d = inicial();
    expect(await repo.crear(d)).toBe(true);
    expect((await repo.buscar(d.id))?.snapshot).toEqual(d.snapshot);
    expect(await repo.buscar(uuidV7())).toBeNull();
    expect(await repo.buscar('no-es-uuid')).toBeNull();
  });

  it('guardar: estado, fechas y respuestas en el orden en que se dieron', async () => {
    const d = inicial();
    await repo.crear(d);
    d.comenzar(INICIO);
    await responder(d, 3);
    d.pausar(minuto(10));
    await repo.guardar(d);
    const vuelto = (await repo.buscar(d.id)) as Diagnostico;
    expect(vuelto.snapshot).toEqual(d.snapshot);
    expect(vuelto.snapshot.respuestas.map((r) => r.respondidaEn)).toEqual([minuto(1), minuto(2), minuto(3)]);
  });

  it('el reto terminado vuelve con su resultado por habilidad', async () => {
    const d = await terminar(await creado(inicial()));
    const vuelto = (await repo.buscar(d.id)) as Diagnostico;
    expect(vuelto.estado).toBe('FINALIZADO');
    expect(vuelto.resultado).toEqual(d.resultado);
    expect(Object.keys(vuelto.resultado?.habilidades ?? {}).sort()).toEqual([...HABILIDADES].sort());
  });

  it('lo ya respondido no se cambia: una copia vieja que respondió distinto no lo pisa', async () => {
    const d = inicial();
    await repo.crear(d);
    d.comenzar(INICIO);
    await repo.guardar(d);
    const otraPestana = (await repo.buscar(d.id)) as Diagnostico;
    await responder(d, 1, true);
    await repo.guardar(d);
    await responder(otraPestana, 2, false);
    await repo.guardar(otraPestana);
    const vuelto = (await repo.buscar(d.id)) as Diagnostico;
    expect(vuelto.respondidos).toBe(2);
    expect(vuelto.snapshot.respuestas.map((r) => r.esCorrecta)).toEqual([true, false]);
  });

  it('un solo reto sin terminar por niño, y único por niño, tipo y secuencia', async () => {
    const d = inicial();
    expect(await repo.crear(d)).toBe(true);
    expect(await repo.crear(inicial(d.estudianteId))).toBe(false);
    expect(await repo.crear(reevaluacion(d.estudianteId, 1))).toBe(false);
    expect(await repo.crear(inicial())).toBe(true);
    await terminar(d);
    const r1 = reevaluacion(d.estudianteId, 1);
    expect(await repo.crear(r1)).toBe(true);
    await terminar(r1);
    expect(await repo.crear(reevaluacion(d.estudianteId, 1))).toBe(false);
    expect(await repo.crear(reevaluacion(d.estudianteId, 2))).toBe(true);
  });

  it('pendienteDe e inicialDe: el pendiente desaparece al terminar; el inicial siempre se encuentra', async () => {
    const d = inicial();
    await repo.crear(d);
    expect((await repo.pendienteDe(d.estudianteId))?.id).toBe(d.id);
    expect((await repo.inicialDe(d.estudianteId))?.id).toBe(d.id);
    await terminar(d);
    expect(await repo.pendienteDe(d.estudianteId)).toBeNull();
    expect((await repo.inicialDe(d.estudianteId))?.estado).toBe('FINALIZADO');
    const r1 = reevaluacion(d.estudianteId, 1);
    await repo.crear(r1);
    expect((await repo.pendienteDe(d.estudianteId))?.id).toBe(r1.id);
    expect((await repo.inicialDe(d.estudianteId))?.id).toBe(d.id);
    expect(await repo.pendienteDe(uuidV7())).toBeNull();
    expect(await repo.inicialDe(uuidV7())).toBeNull();
  });

  it('ultimaSecuencia por tipo (0 si no hay) y deEstudiantes solo de los pedidos', async () => {
    const d = await terminar(await creado(inicial()));
    const otro = inicial();
    await repo.crear(otro);
    expect(await repo.ultimaSecuencia(d.estudianteId, 'REEVALUACION')).toBe(0);
    expect(await repo.ultimaSecuencia(d.estudianteId, 'INICIAL')).toBe(1);
    await terminar(await creado(reevaluacion(d.estudianteId, 1)));
    await creado(reevaluacion(d.estudianteId, 2));
    expect(await repo.ultimaSecuencia(d.estudianteId, 'REEVALUACION')).toBe(2);
    expect((await repo.deEstudiantes([d.estudianteId])).map((x) => `${x.tipo}-${x.secuencia}`).sort()).toEqual(['INICIAL-1', 'REEVALUACION-1', 'REEVALUACION-2']);
    expect((await repo.deEstudiantes([otro.estudianteId])).map((x) => x.id)).toEqual([otro.id]);
    expect(await repo.deEstudiantes([])).toEqual([]);
  });
}

export function contratoBancoItems(preparar: () => Promise<{ banco: BancoItems }>): void {
  let banco: BancoItems;

  beforeEach(async () => {
    ({ banco } = await preparar());
  });

  it('cada edad y forma tiene sus preguntas en orden, repartidas por igual en las 5 habilidades', async () => {
    for (const rango of RANGOS_EDAD) {
      for (const forma of ['A', 'B'] as const) {
        const lista = await banco.items(rango, forma);
        expect(lista).toHaveLength(ITEMS_POR_RANGO[rango]);
        expect(lista.map((i) => i.orden)).toEqual(lista.map((_, n) => n + 1));
        expect(lista.every((i) => i.rangoEdad === rango && i.forma === forma)).toBe(true);
        for (const h of ORDEN_HABILIDADES) expect(lista.filter((i) => i.habilidad === h)).toHaveLength(ITEMS_POR_RANGO[rango] / 5);
      }
    }
  });

  it('cada pregunta tiene su lectura, opciones y una respuesta correcta entre ellas, con dificultad de 1 a 5', async () => {
    const lista = [...(await banco.items('R1', 'A')), ...(await banco.items('R3', 'B'))];
    for (const i of lista) {
      expect(i.enunciado.length).toBeGreaterThan(0);
      expect(i.lectura.titulo.length).toBeGreaterThan(0);
      expect(i.lectura.texto.length).toBeGreaterThan(0);
      expect(i.opciones.length).toBeGreaterThanOrEqual(2);
      expect(i.indiceCorrecto).toBeGreaterThanOrEqual(0);
      expect(i.indiceCorrecto).toBeLessThan(i.opciones.length);
      expect(i.nivelDificultad).toBeGreaterThanOrEqual(1);
      expect(i.nivelDificultad).toBeLessThanOrEqual(5);
    }
  });

  it('las formas A y B son distintas pero equivalentes (mismas habilidades en el mismo orden)', async () => {
    const [a, b] = [await banco.items('R2', 'A'), await banco.items('R2', 'B')];
    expect(new Set([...a, ...b].map((i) => i.id)).size).toBe(a.length + b.length);
    expect(a.map((i) => i.habilidad)).toEqual(b.map((i) => i.habilidad));
  });
}
