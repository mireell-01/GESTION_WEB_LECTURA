/**
 * Prueba de CONTRATO del puerto AuditoriaRepository (RF-077): solo se agrega; se consulta de lo más reciente a lo más
 * antiguo (por fecha y id) con filtros y cursor; y solo se borra lo que superó los 2 años (si el pedido incluye algo
 * más nuevo, no se borra nada). Se corre contra el doble en memoria y contra PostgreSQL (con su trigger).
 */
import { beforeEach, expect, it } from 'vitest';

import type { AuditoriaRepository } from '../../src/modules/administracion/application/ports/auditoria.repository';
import { Auditoria, AuditoriaProps } from '../../src/modules/administracion/domain/entities/auditoria';
import { FiltroAuditoria } from '../../src/modules/administracion/domain/services/consulta-auditoria';
import { uuidV7 } from '../../src/modules/shared-kernel/public-api';

const DIA = 86_400_000;
const SIN_FILTRO: FiltroAuditoria = { desde: null, hasta: null, accion: null, actorId: null, recursoTipo: null, recursoId: null, antesDe: null };

export function contratoAuditoriaRepository(preparar: () => Promise<{ repo: AuditoriaRepository }>): void {
  let repo: AuditoriaRepository;
  const ahora = Date.now();
  const hace = (dias: number) => new Date(ahora - dias * DIA);
  const registro = (cambios: Partial<AuditoriaProps> = {}): AuditoriaProps => ({
    id: uuidV7(), actorId: uuidV7(), actorRol: 'DOCENTE', accion: 'PIN_RESTABLECIDO', recursoTipo: 'perfil_estudiante', recursoId: 'perfil-1',
    ip: '198.51.100.7', datos: { motivo: 'olvidó su PIN', cantidad: 2, anidado: { ok: true } }, ocurridoEn: hace(1), ...cambios,
  });
  const agregar = async (...registros: AuditoriaProps[]) => {
    for (const r of registros) await repo.agregar(Auditoria.registrar(r));
    return registros;
  };
  const ids = async (filtro: Partial<FiltroAuditoria> = {}, limite = 10) => (await repo.consultar({ ...SIN_FILTRO, ...filtro }, limite)).map((r) => r.id);

  beforeEach(async () => {
    ({ repo } = await preparar());
  });

  it('guarda cada registro con todos sus datos y los devuelve de lo más reciente a lo más antiguo', async () => {
    const [viejo, nuevo, medio] = await agregar(registro({ ocurridoEn: hace(3) }), registro({ ocurridoEn: hace(1), ip: '2001:db8::7', actorId: null, actorRol: null, recursoId: null }), registro({ ocurridoEn: hace(2) }));
    const filas = await repo.consultar(SIN_FILTRO, 10);
    expect(filas).toEqual([nuevo, medio, viejo]);
  });

  it('a la misma hora ordena por id, y el cursor sigue sin repetir ni saltar', async () => {
    const misma = hace(1);
    const creados = await agregar(registro({ ocurridoEn: misma }), registro({ ocurridoEn: misma }), registro({ ocurridoEn: misma }));
    const [mayor, medio, menor] = creados.map((r) => r.id).sort().reverse() as [string, string, string];
    expect(await ids({}, 2)).toEqual([mayor, medio]);
    expect(await ids({ antesDe: { ocurridoEn: misma, id: medio } })).toEqual([menor]);
  });

  it('filtra por fechas (incluidos los extremos), acción, actor y recurso', async () => {
    const actor = uuidV7();
    const [r1, r2, r3] = await agregar(
      registro({ ocurridoEn: hace(5), accion: 'DATOS_EXPORTADOS' }),
      registro({ ocurridoEn: hace(3), actorId: actor, recursoTipo: 'aula', recursoId: 'aula-9' }),
      registro({ ocurridoEn: hace(1), actorId: actor }),
    );
    expect(await ids({ desde: hace(3), hasta: hace(1) })).toEqual([r3?.id, r2?.id]);
    expect(await ids({ accion: 'DATOS_EXPORTADOS' })).toEqual([r1?.id]);
    expect(await ids({ actorId: actor })).toEqual([r3?.id, r2?.id]);
    expect(await ids({ recursoTipo: 'aula', recursoId: 'aula-9' })).toEqual([r2?.id]);
    expect(await ids({ recursoId: 'no-existe' })).toEqual([]);
  });

  it('nunca devuelve más que el límite pedido', async () => {
    await agregar(registro(), registro(), registro());
    expect(await ids({}, 2)).toHaveLength(2);
  });

  it('borra solo lo que superó los 2 años; si el pedido alcanza algo más nuevo, no borra nada', async () => {
    const [viejo, reciente] = await agregar(registro({ ocurridoEn: hace(3 * 365) }), registro({ ocurridoEn: hace(1) }));
    expect(await repo.borrarAnterioresA(hace(2 * 365 + 2))).toBe(1);
    expect(await ids()).toEqual([reciente?.id]);
    await expect(repo.borrarAnterioresA(new Date(ahora + DIA))).rejects.toThrow();
    expect(await ids()).toEqual([reciente?.id]);
    expect(viejo).toBeDefined();
  });
}
