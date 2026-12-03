import { describe, expect, it, vi } from 'vitest';

import type { AuditoriaRepository } from '../../../../src/modules/administracion/application/ports/auditoria.repository';
import { AuditoriaUseCase, DocentesAdminUseCase } from '../../../../src/modules/administracion/application/use-cases/plataforma.use-cases';
import type { AuditoriaProps } from '../../../../src/modules/administracion/domain/entities/auditoria';
import { ACCIONES_AUDITADAS } from '../../../../src/modules/administracion/domain/services/acciones-auditadas';
import { cursorDe, POR_PAGINA } from '../../../../src/modules/administracion/domain/services/consulta-auditoria';
import type { DocenteAdministrado } from '../../../../src/modules/iam/public-api';
import { CuentasFalsas, EscuelaFalsa, GamificacionFalsa } from '../dobles';
import { InstitucionesAdminUseCase, ParametrosGamificacionUseCase } from '../../../../src/modules/administracion/application/use-cases/plataforma.use-cases';

/**
 * Nivel 1 — plataforma.use-cases.ts (RF-076 a RF-078): docentes con sus aulas (suspendido con aulas → solo lectura),
 * instituciones, parámetros de gamificación y la consulta de auditoría (página de 50, actor, datos ocultos, depurar).
 */
const docente = (id: string, estado: DocenteAdministrado['estado']): DocenteAdministrado => ({ id, nombre: id, email: `${id}@ejemplo.pe`, estado, creadoEn: '2026-11-01T00:00:00.000Z' });

describe('[Administracion][Core][Fast] Docentes administrados (RF-076)', () => {
  it.each([
    ['ACTIVA', 2, false],
    ['SUSPENDIDA', 0, false],
    ['SUSPENDIDA', 1, true],
    ['PENDIENTE_VERIFICACION', 1, false],
  ] as const)('estado %s con %i aulas → aulas en solo lectura: %s', async (estado, aulas, soloLectura) => {
    const cuentas = new CuentasFalsas();
    const escuela = new EscuelaFalsa();
    cuentas.docentes.set('d', docente('d', estado));
    escuela.aulas.set('d', { aulas, estudiantes: aulas * 10 });
    const [vista] = await new DocentesAdminUseCase(cuentas, escuela).listar({});
    expect(vista).toMatchObject({ aulas, estudiantes: aulas * 10, aulasEnSoloLectura: soloLectura });
  });

  it('dar de alta: sin aulas todavía; suspender y reactivar dicen quién lo hizo y traen sus aulas', async () => {
    const cuentas = new CuentasFalsas();
    const escuela = new EscuelaFalsa();
    const caso = new DocentesAdminUseCase(cuentas, escuela);
    const alta = await caso.darDeAlta({ nombre: 'Rosa', email: 'rosa@ejemplo.pe' }, 'adm');
    expect(alta).toMatchObject({ aulas: 0, estudiantes: 0, aulasEnSoloLectura: false });
    escuela.aulas.set(alta.id, { aulas: 1, estudiantes: 12 });
    expect(await caso.suspender(alta.id, 'adm')).toMatchObject({ estado: 'SUSPENDIDA', aulas: 1, aulasEnSoloLectura: true });
    expect(await caso.reactivar(alta.id, 'adm')).toMatchObject({ estado: 'ACTIVA', aulasEnSoloLectura: false });
    expect(cuentas.acciones).toEqual(['alta:adm', `suspender:${alta.id}:adm`, `reactivar:${alta.id}:adm`]);
  });

  it('un docente que no existe no se suspende', async () => {
    await expect(new DocentesAdminUseCase(new CuentasFalsas(), new EscuelaFalsa()).suspender('nadie', 'adm')).rejects.toThrow('no encontrado');
  });
});

describe('[Administracion][Menor][Fast] Instituciones y parámetros de gamificación (RF-076, RF-078)', () => {
  it('instituciones: crear, listar y suspender pasan a Escuela', async () => {
    const escuela = new EscuelaFalsa();
    const caso = new InstitucionesAdminUseCase(escuela);
    const i = await caso.crear({ nombre: 'IE Paucar del Sarasara', codigoModular: '1234567', region: 'Ayacucho' }, 'adm');
    expect(await caso.listar()).toEqual([i]);
    expect((await caso.cambiarEstado(i.id, 'SUSPENDIDA', 'adm')).estado).toBe('SUSPENDIDA');
  });

  it('parámetros: vigentes, historial y publicar una versión nueva con la administradora como autora', async () => {
    const gamificacion = new GamificacionFalsa();
    const caso = new ParametrosGamificacionUseCase(gamificacion);
    expect(await caso.vigentes()).toEqual({ version: 1 });
    expect(await caso.historial()).toHaveLength(1);
    expect(await caso.publicar({ puntos: {} }, 'adm')).toEqual({ version: 2 });
    expect(gamificacion.publicadas).toEqual([{ entrada: { puntos: {} }, adminId: 'adm' }]);
  });
});

describe('[Administracion][Core][Fast] Consulta y depuración de la auditoría (RF-077)', () => {
  const BASE = new Date('2026-12-01T15:00:00Z').getTime();
  const fila = (i: number, cambios: Partial<AuditoriaProps> = {}): AuditoriaProps => ({
    id: `0192f000-0000-7000-8000-${String(i).padStart(12, '0')}`, actorId: null, actorRol: null, accion: 'AULA_ARCHIVADA', recursoTipo: 'aula',
    recursoId: 'aula-1', ip: null, datos: {}, ocurridoEn: new Date(BASE - i * 1000), ...cambios,
  });
  const repoCon = (filas: AuditoriaProps[]) => {
    const repo = { agregar: vi.fn(), consultar: vi.fn(async (_f, limite: number) => filas.slice(0, limite)), borrarAnterioresA: vi.fn(async () => 4) };
    return repo as AuditoriaRepository & typeof repo;
  };

  it('las acciones del filtro salen todas, en el orden del catálogo y con su nombre', () => {
    const acciones = new AuditoriaUseCase(repoCon([]), new CuentasFalsas()).acciones();
    expect(acciones.map((a) => a.accion)).toEqual(Object.keys(ACCIONES_AUDITADAS));
    expect(acciones[0]).toEqual({ accion: 'CONSENTIMIENTO_OTORGADO', etiqueta: 'Consentimiento otorgado' });
  });

  it(`valor límite: con ${POR_PAGINA} registros no hay página siguiente; con ${POR_PAGINA + 1}, sí (desde el último mostrado)`, async () => {
    const cincuenta = Array.from({ length: POR_PAGINA }, (_, i) => fila(i + 1));
    const repo = repoCon(cincuenta);
    const pagina = await new AuditoriaUseCase(repo, new CuentasFalsas()).consultar({});
    expect(pagina.registros).toHaveLength(POR_PAGINA);
    expect(pagina.siguiente).toBeNull();
    expect(repo.consultar).toHaveBeenCalledWith(expect.anything(), POR_PAGINA + 1);

    const conUnoMas = [...cincuenta, fila(POR_PAGINA + 1)];
    const otra = await new AuditoriaUseCase(repoCon(conUnoMas), new CuentasFalsas()).consultar({});
    expect(otra.registros).toHaveLength(POR_PAGINA);
    expect(otra.siguiente).toBe(cursorDe(cincuenta[POR_PAGINA - 1] as AuditoriaProps));
  });

  it('el actor: nombre de la cuenta adulta; el rol del registro manda; un estudiante solo con su id', async () => {
    const cuentas = new CuentasFalsas();
    cuentas.adultos.set('adm', { nombre: 'Ana', rol: 'ADMIN_PLATAFORMA' });
    const espia = vi.spyOn(cuentas, 'actores');
    const filas = [
      fila(1, { actorId: 'adm' }),
      fila(2, { actorId: 'adm', actorRol: 'DOCENTE' }),
      fila(3, { actorId: 'nino-1', actorRol: 'ESTUDIANTE' }),
      fila(4, { actorId: null }),
    ];
    const { registros } = await new AuditoriaUseCase(repoCon(filas), cuentas).consultar({});
    expect(registros.map((r) => r.actor)).toEqual([
      { id: 'adm', nombre: 'Ana', rol: 'ADMIN_PLATAFORMA' },
      { id: 'adm', nombre: 'Ana', rol: 'DOCENTE' },
      { id: 'nino-1', nombre: null, rol: 'ESTUDIANTE' },
      { id: null, nombre: null, rol: null },
    ]);
    expect(espia).toHaveBeenCalledWith(['adm', 'nino-1']);
  });

  it('muestra la fecha en ISO, el nombre de la acción y los datos sin lo que ya está en otras columnas', async () => {
    const f = fila(1, { ip: '198.51.100.7', datos: { evento: 'x', agregadoId: 'a', actorId: 'b', rol: 'c', ip: 'd', cantidad: 3 } });
    const [r] = (await new AuditoriaUseCase(repoCon([f]), new CuentasFalsas()).consultar({})).registros;
    expect(r).toEqual({
      id: f.id, ocurridoEn: f.ocurridoEn.toISOString(), accion: 'AULA_ARCHIVADA', etiqueta: 'Aula archivada',
      actor: { id: null, nombre: null, rol: null }, recurso: { tipo: 'aula', id: 'aula-1' }, ip: '198.51.100.7', datos: { cantidad: 3 },
    });
  });

  it('un filtro inválido no llega a la base', async () => {
    const repo = repoCon([]);
    await expect(new AuditoriaUseCase(repo, new CuentasFalsas()).consultar({ accion: 'BORRAR_TODO' })).rejects.toThrow('no se audita');
    expect(repo.consultar).not.toHaveBeenCalled();
  });

  it('depurar pide borrar lo anterior a hace 2 años menos un día de margen, y devuelve cuántos', async () => {
    const repo = repoCon([]);
    expect(await new AuditoriaUseCase(repo, new CuentasFalsas()).depurar(new Date('2026-12-03T10:00:00Z'))).toBe(4);
    expect(repo.borrarAnterioresA).toHaveBeenCalledWith(new Date('2024-12-02T10:00:00Z'));
  });
});
