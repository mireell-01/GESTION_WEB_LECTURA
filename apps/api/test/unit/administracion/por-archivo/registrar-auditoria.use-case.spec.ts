import { describe, expect, it } from 'vitest';

import type { RegistrarAuditoriaCommand } from '../../../../src/modules/administracion/application/dto/registrar-auditoria.dto';
import { RegistrarAuditoriaUseCase } from '../../../../src/modules/administracion/application/use-cases/registrar-auditoria.use-case';
import { AuditoriaEnMemoria } from '../dobles';

/**
 * Nivel 1 — registrar-auditoria.use-case.ts (RF-077): cada acción sensible queda registrada con un id nuevo. La IP se
 * guarda solo si es IPv4 o IPv6 válida; si no, se guarda como desconocida sin perder el registro (partición de
 * equivalencia de la IP). Una acción vacía no se registra.
 */
const CUANDO = new Date('2026-11-30T15:00:00Z');

function preparar() {
  const repo = new AuditoriaEnMemoria(() => CUANDO);
  let n = 0;
  const caso = new RegistrarAuditoriaUseCase(repo, () => `reg-${++n}`);
  const comando = (cambios: Partial<RegistrarAuditoriaCommand> = {}): RegistrarAuditoriaCommand => ({
    actorId: 'doc-1', actorRol: 'DOCENTE', accion: 'TARJETAS_ACCESO_GENERADAS', recursoTipo: 'aula', recursoId: 'aula-1',
    ip: '198.51.100.7', datos: { cantidad: 3 }, ocurridoEn: CUANDO, ...cambios,
  });
  return { repo, caso, comando };
}

describe('[Administracion][Core][Fast] Registrar una acción sensible en la auditoría (RF-077)', () => {
  it('guarda todo lo recibido con un id nuevo por registro', async () => {
    const { repo, caso, comando } = preparar();
    expect(await caso.ejecutar(comando())).toEqual({ id: 'reg-1' });
    expect(await caso.ejecutar(comando({ accion: 'AULA_ARCHIVADA' }))).toEqual({ id: 'reg-2' });
    expect(repo.filas[0]).toEqual({ id: 'reg-1', ...comando() });
  });

  it.each([
    ['IPv4', '203.0.113.9', '203.0.113.9'],
    ['IPv6', '2001:db8::1', '2001:db8::1'],
    ['IPv6 con IPv4 incrustada', '::ffff:192.0.2.1', '::ffff:192.0.2.1'],
    ['texto que no es IP', 'no-es-ip', null],
    ['IPv4 fuera de rango', '256.1.1.1', null],
    ['vacía', '', null],
    ['desconocida', null, null],
  ])('IP %s: se guarda %s → %s', async (_caso, ip, guardada) => {
    const { repo, caso, comando } = preparar();
    await caso.ejecutar(comando({ ip }));
    expect(repo.filas[0]?.ip).toBe(guardada);
  });

  it('sin acción o sin tipo de recurso no se registra nada', async () => {
    const { repo, caso, comando } = preparar();
    await expect(caso.ejecutar(comando({ accion: '  ' }))).rejects.toThrow('la acción y el tipo de recurso');
    await expect(caso.ejecutar(comando({ recursoTipo: '' }))).rejects.toThrow('la acción y el tipo de recurso');
    expect(repo.filas).toEqual([]);
  });

  it('guarda una copia de los datos: cambiarlos después no altera el registro', async () => {
    const { repo, caso, comando } = preparar();
    const datos: Record<string, unknown> = { cantidad: 3 };
    await caso.ejecutar(comando({ datos }));
    datos['cantidad'] = 99;
    expect(repo.filas[0]?.datos).toEqual({ cantidad: 3 });
  });
});
