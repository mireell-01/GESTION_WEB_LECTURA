import { describe, expect, expectTypeOf, it } from 'vitest';

import type { RegistrarAuditoriaCommand, RegistrarAuditoriaResult } from '../../../../src/modules/administracion/application/dto/registrar-auditoria.dto';
import { RegistrarAuditoriaUseCase } from '../../../../src/modules/administracion/application/use-cases/registrar-auditoria.use-case';
import { AuditoriaEnMemoria } from '../dobles';

/**
 * Nivel 1 — dto/registrar-auditoria.dto.ts: lo que entra para registrar una acción sensible (quién, qué, a qué recurso,
 * desde qué IP y cuándo) y lo que sale (solo el id del registro). Se comprueba con tipos y con el caso de uso real.
 */
describe('[Administracion][Menor][Fast] Forma de los datos para registrar auditoría', () => {
  it('los tipos: actor, rol, recurso e IP pueden faltar; la acción, el tipo de recurso y la fecha no', () => {
    expectTypeOf<RegistrarAuditoriaCommand['actorId']>().toEqualTypeOf<string | null>();
    expectTypeOf<RegistrarAuditoriaCommand['ip']>().toEqualTypeOf<string | null>();
    expectTypeOf<RegistrarAuditoriaCommand['accion']>().toEqualTypeOf<string>();
    expectTypeOf<RegistrarAuditoriaCommand['recursoTipo']>().toEqualTypeOf<string>();
    expectTypeOf<RegistrarAuditoriaCommand['ocurridoEn']>().toEqualTypeOf<Date>();
    expectTypeOf<RegistrarAuditoriaResult>().toEqualTypeOf<{ id: string }>();
  });

  it('el resultado trae solo el id del registro guardado (nada de los datos)', async () => {
    const repo = new AuditoriaEnMemoria(() => new Date());
    const comando: RegistrarAuditoriaCommand = {
      actorId: null, actorRol: null, accion: 'AULA_ARCHIVADA', recursoTipo: 'aula', recursoId: 'aula-1', ip: null, datos: {}, ocurridoEn: new Date(),
    };
    const resultado = await new RegistrarAuditoriaUseCase(repo, () => 'reg-1').ejecutar(comando);
    expect(resultado).toEqual({ id: 'reg-1' });
    expect(repo.filas.map((f) => f.id)).toEqual(['reg-1']);
  });
});
