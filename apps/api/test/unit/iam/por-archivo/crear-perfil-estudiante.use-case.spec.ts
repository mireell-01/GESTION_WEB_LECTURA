import { describe, expect, it } from 'vitest';

import {
  CrearPerfilEstudianteUseCase,
  MAX_PERFILES_FAMILIA,
} from '../../../../src/modules/iam/application/use-cases/crear-perfil-estudiante.use-case';
import { Consentimiento } from '../../../../src/modules/iam/domain/entities/consentimiento';
import { ConsentimientoRequeridoError } from '../../../../src/modules/iam/domain/errors/consentimiento-requerido-error';
import { AliasRepetidoError, DatoInvalidoError, LimitePerfilesError } from '../../../../src/modules/iam/domain/errors/errores-iam';
import { PinInvalidoError } from '../../../../src/modules/iam/domain/errors/pin-invalido-error';
import { EVENTOS_IAM } from '../../../../src/modules/iam/domain/events/eventos-iam';
import { ProhibidoError } from '../../../../src/modules/shared-kernel/public-api';
import { consentimientoParental, crearEntorno, cuentaActiva, Entorno } from '../dobles';

/**
 * Nivel 1 — crear-perfil-estudiante.use-case.ts (RN-01, RN-02, RF-071): sin consentimiento no hay perfil; solo datos
 * mínimos; hasta 6 por familia; PIN seguro. Ramas: casa (familiar) y aula (docente con consentimiento institucional).
 */
const base = { alias: 'Lucía', anioNacimiento: 2018, mesNacimiento: 5, avatar: 'zorro', pin: '2580' };

function crear(e: Entorno) {
  return new CrearPerfilEstudianteUseCase(e.cuentas, e.perfiles, e.consentimientos, e.hash, e.bus, e.generarId, e.reloj.ahora);
}

async function familiaConConsentimiento() {
  const e = crearEntorno();
  const familia = await cuentaActiva(e, { rol: 'FAMILIAR' });
  await consentimientoParental(e, familia.id);
  return { e, familia, caso: crear(e) };
}

describe('[IAM][Core][Fast] CrearPerfilEstudiante (RN-01, RN-02)', () => {
  it('con consentimiento crea el perfil con el PIN cifrado y avisa', async () => {
    const { e, familia, caso } = await familiaConConsentimiento();
    const vista = await caso.ejecutar({ ...base, cuentaResponsableId: familia.id });
    expect(vista).toMatchObject({ alias: 'Lucía', avatar: 'zorro', anioNacimiento: 2018, mesNacimiento: 5, rangoEdad: 'R2', activo: true });
    expect((await e.perfiles.buscarPorId(vista.id))!.hashPin).toBe('hash:2580');
    expect(e.bus.publicados[0]).toMatchObject({ nombreEvento: EVENTOS_IAM.PERFIL_CREADO, datos: { aulaId: null, rangoEdad: 'R2' } });
  });

  it('sin consentimiento parental no se crea nada (RN-01)', async () => {
    const e = crearEntorno();
    const familia = await cuentaActiva(e, { rol: 'FAMILIAR' });
    await expect(crear(e).ejecutar({ ...base, cuentaResponsableId: familia.id })).rejects.toBeInstanceOf(ConsentimientoRequeridoError);
    expect(e.perfiles.filas.size).toBe(0);
  });

  it('máximo 6 perfiles por familia: el 7.º se rechaza', async () => {
    const { familia, caso } = await familiaConConsentimiento();
    expect(MAX_PERFILES_FAMILIA).toBe(6);
    for (const avatar of ['zorro', 'panda', 'leon', 'rana', 'pulpo', 'buho']) {
      await caso.ejecutar({ ...base, avatar, cuentaResponsableId: familia.id });
    }
    await expect(caso.ejecutar({ ...base, avatar: 'koala', cuentaResponsableId: familia.id })).rejects.toBeInstanceOf(LimitePerfilesError);
  });

  it('no repite el mismo alias con el mismo avatar (sin importar mayúsculas), pero sí con otro avatar', async () => {
    const { familia, caso } = await familiaConConsentimiento();
    await caso.ejecutar({ ...base, cuentaResponsableId: familia.id });
    await expect(caso.ejecutar({ ...base, alias: ' LUCÍA ', cuentaResponsableId: familia.id })).rejects.toBeInstanceOf(AliasRepetidoError);
    await expect(caso.ejecutar({ ...base, avatar: 'panda', cuentaResponsableId: familia.id })).resolves.toBeTruthy();
  });

  it('valida la edad y el PIN (no el año de nacimiento)', async () => {
    const { familia, caso } = await familiaConConsentimiento();
    await expect(caso.ejecutar({ ...base, anioNacimiento: 2024, cuentaResponsableId: familia.id })).rejects.toBeInstanceOf(DatoInvalidoError);
    await expect(caso.ejecutar({ ...base, pin: '2018', cuentaResponsableId: familia.id })).rejects.toBeInstanceOf(PinInvalidoError);
  });

  it('una docente no crea perfiles "de casa"; un familiar sin verificar tampoco', async () => {
    const e = crearEntorno();
    const docente = await cuentaActiva(e, { rol: 'DOCENTE' });
    const pendiente = await cuentaActiva(e, { rol: 'FAMILIAR', verificada: false });
    await expect(crear(e).ejecutar({ ...base, cuentaResponsableId: docente.id })).rejects.toThrow('cuenta familiar');
    await expect(crear(e).ejecutar({ ...base, cuentaResponsableId: pendiente.id })).rejects.toBeInstanceOf(ProhibidoError);
  });

  it('en un aula usa el consentimiento institucional de esa aula', async () => {
    const e = crearEntorno();
    const docente = await cuentaActiva(e, { rol: 'DOCENTE' });
    await expect(crear(e).ejecutar({ ...base, aulaId: 'a-1', cuentaResponsableId: docente.id })).rejects.toBeInstanceOf(ConsentimientoRequeridoError);
    await e.consentimientos.guardar(
      Consentimiento.otorgar({ id: 'ki', cuentaResponsableId: docente.id, tipo: 'INSTITUCIONAL', aulaId: 'a-1', versionPolitica: '2026-09', otorganteNombre: 'Dir. Ruiz', medio: 'FISICO', ahora: e.reloj.ahora() }),
    );
    const vista = await crear(e).ejecutar({ ...base, aulaId: 'a-1', cuentaResponsableId: docente.id });
    expect((await e.perfiles.buscarPorId(vista.id))!.propsSnapshot.consentimientoId).toBe('ki');
  });
});
