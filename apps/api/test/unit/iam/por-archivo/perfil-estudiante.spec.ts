import { describe, expect, it } from 'vitest';

import {
  AVATARES,
  DURACION_BLOQUEO_MIN,
  MAX_INTENTOS_PIN,
  PerfilEstudiante,
} from '../../../../src/modules/iam/domain/entities/perfil-estudiante';
import { DatoInvalidoError } from '../../../../src/modules/iam/domain/errors/errores-iam';
import { PerfilBloqueadoError } from '../../../../src/modules/iam/domain/errors/perfil-bloqueado-error';
import { AnioMesNacimiento } from '../../../../src/modules/iam/domain/value-objects/anio-mes-nacimiento';

/**
 * Nivel 1 — perfil-estudiante.ts: identidad mínima del niño (RN-02), bloqueo por PIN (RN-03),
 * edición, desactivación y anonimización (RF-013, RF-071).
 */
const AHORA = new Date('2026-10-15T15:00:00Z');
const minutos = (n: number) => new Date(AHORA.getTime() + n * 60_000);

function perfil(cambios: { alias?: string; avatar?: string } = {}) {
  return PerfilEstudiante.crear({
    id: 'p-1',
    cuentaResponsableId: 'c-1',
    consentimientoId: 'k-1',
    alias: cambios.alias ?? 'Lucía',
    anioMesNacimiento: AnioMesNacimiento.de(2018, 5, AHORA),
    avatar: cambios.avatar ?? 'zorro',
    hashPin: 'hash:2580',
    ahora: AHORA,
  });
}

describe('[IAM][Core][Fast] PerfilEstudiante: alias y avatar mínimos (RN-02)', () => {
  it.each([
    ['1 letra (mínimo − 1)', 'A', false],
    ['2 letras (mínimo)', 'Al', true],
    ['20 letras (máximo)', 'a'.repeat(20), true],
    ['21 letras (máximo + 1)', 'a'.repeat(21), false],
    ['con correo', 'luci@x.pe', false],
    ['con 4 números seguidos', 'Luis1234', true],
    ['con 5 números seguidos', 'Luis12345', false],
  ])('alias %s', (_caso, alias, valido) => {
    if (valido) expect(perfil({ alias }).alias).toBe(alias);
    else expect(() => perfil({ alias })).toThrow(DatoInvalidoError);
  });

  it('limpia espacios de más en el alias', () => {
    expect(perfil({ alias: '  Ana   María ' }).alias).toBe('Ana María');
  });

  it('solo acepta avatares ilustrados de la lista (nunca una foto)', () => {
    expect(AVATARES).toHaveLength(12);
    for (const avatar of AVATARES) expect(perfil({ avatar }).avatar).toBe(avatar);
    expect(() => perfil({ avatar: 'foto.jpg' })).toThrow('Elige uno de los avatares disponibles');
  });

  it('nace activo, sin intentos fallidos y ligado a su responsable', () => {
    const p = perfil();
    expect(p.activo).toBe(true);
    expect(p.intentosFallidos).toBe(0);
    expect(p.perteneceA('c-1')).toBe(true);
    expect(p.perteneceA('otra')).toBe(false);
    expect(p.rangoEdad(AHORA)).toBe('R2');
  });
});

describe('[IAM][Core][Fast] PerfilEstudiante: bloqueo tras 5 PIN incorrectos (RN-03)', () => {
  it('son 5 intentos y 15 minutos', () => {
    expect([MAX_INTENTOS_PIN, DURACION_BLOQUEO_MIN]).toEqual([5, 15]);
  });

  it('con 4 fallos sigue abierto; el 5.º lo bloquea 15 minutos y reinicia la cuenta de fallos', () => {
    const p = perfil();
    for (let i = 0; i < 4; i++) p.registrarIntentoFallido(AHORA);
    expect(p.intentosFallidos).toBe(4);
    expect(p.estaBloqueado(AHORA)).toBe(false);

    p.registrarIntentoFallido(AHORA);
    expect(p.intentosFallidos).toBe(0);
    expect(p.bloqueadoHasta).toEqual(minutos(15));
    expect(p.estaBloqueado(minutos(14))).toBe(true);
    expect(p.estaBloqueado(minutos(15))).toBe(false);
  });

  it('bloqueado, asegurarNoBloqueado lanza el error con la hora de desbloqueo', () => {
    const p = perfil();
    for (let i = 0; i < 5; i++) p.registrarIntentoFallido(AHORA);
    expect(() => p.asegurarNoBloqueado(minutos(1))).toThrow(PerfilBloqueadoError);
    expect(() => p.asegurarNoBloqueado(minutos(16))).not.toThrow();
  });

  it('un PIN correcto borra los fallos acumulados', () => {
    const p = perfil();
    p.registrarIntentoFallido(AHORA);
    p.registrarIntentoFallido(AHORA);
    p.registrarIntentoCorrecto();
    expect(p.intentosFallidos).toBe(0);
    expect(p.bloqueadoHasta).toBeNull();
  });

  it('restablecer el PIN cambia la huella y desbloquea', () => {
    const p = perfil();
    for (let i = 0; i < 5; i++) p.registrarIntentoFallido(AHORA);
    p.restablecerPin('hash:3691');
    expect(p.hashPin).toBe('hash:3691');
    expect(p.estaBloqueado(AHORA)).toBe(false);
  });
});

describe('[IAM][Core][Fast] PerfilEstudiante: edición, desactivación y eliminación (RF-013, RF-071)', () => {
  it('edita solo lo que se envía y vuelve a validar', () => {
    const p = perfil();
    p.actualizar({ avatar: 'panda' });
    expect([p.alias, p.avatar]).toEqual(['Lucía', 'panda']);
    p.actualizar({ alias: 'Lu' });
    expect(p.alias).toBe('Lu');
    expect(() => p.actualizar({ alias: 'x' })).toThrow(DatoInvalidoError);
    expect(() => p.actualizar({ avatar: 'dragon' })).toThrow(DatoInvalidoError);
  });

  it('se desactiva y se reactiva', () => {
    const p = perfil();
    p.desactivar();
    expect(p.activo).toBe(false);
    p.reactivar();
    expect(p.activo).toBe(true);
  });

  it('anonimizar borra alias, avatar y PIN y ya no se puede reactivar', () => {
    const p = perfil();
    p.anonimizar(AHORA);
    expect([p.alias, p.avatar, p.hashPin]).toEqual(['Perfil eliminado', 'eliminado', '']);
    expect(p.propsSnapshot.eliminadoEn).toEqual(AHORA);
    p.reactivar();
    expect(p.activo).toBe(false);
  });
});
