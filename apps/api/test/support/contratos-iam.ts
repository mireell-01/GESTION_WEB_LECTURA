/**
 * Pruebas de CONTRATO de los puertos de persistencia de IAM: lo que toda implementación debe cumplir.
 * Cada contrato se corre contra el doble en memoria (Nivel 1) y contra el adaptador Prisma con PostgreSQL real
 * (Nivel 2). Así los dobles que usan las pruebas de casos de uso guardan, buscan y ordenan igual que la base.
 */
import { beforeEach, expect, it } from 'vitest';

import type { AlmacenExportaciones } from '../../src/modules/iam/application/ports/exportaciones';
import type { ConsentimientoRepository } from '../../src/modules/iam/application/ports/consentimiento.repository';
import type { CuentaRepository } from '../../src/modules/iam/application/ports/cuenta.repository';
import type { DispositivoRepository } from '../../src/modules/iam/application/ports/dispositivo.repository';
import type { PerfilEstudianteRepository } from '../../src/modules/iam/application/ports/perfil-estudiante.repository';
import type { SesionRepository } from '../../src/modules/iam/application/ports/sesion.repository';
import type { VerificacionRepository } from '../../src/modules/iam/application/ports/verificacion.repository';
import type { VinculoRepository } from '../../src/modules/iam/application/ports/vinculo.repository';
import { Consentimiento } from '../../src/modules/iam/domain/entities/consentimiento';
import { Cuenta } from '../../src/modules/iam/domain/entities/cuenta';
import { DispositivoIngreso } from '../../src/modules/iam/domain/entities/dispositivo-ingreso';
import { Exportacion } from '../../src/modules/iam/domain/entities/exportacion';
import { PerfilEstudiante } from '../../src/modules/iam/domain/entities/perfil-estudiante';
import { Sesion } from '../../src/modules/iam/domain/entities/sesion';
import { VerificacionCorreo } from '../../src/modules/iam/domain/entities/verificacion-correo';
import { AnioMesNacimiento } from '../../src/modules/iam/domain/value-objects/anio-mes-nacimiento';
import { Contrasena } from '../../src/modules/iam/domain/value-objects/contrasena';
import { Email } from '../../src/modules/iam/domain/value-objects/email';
import { Rol, RolValor } from '../../src/modules/iam/domain/value-objects/rol';
import { PrismaCuentaRepository } from '../../src/modules/iam/infrastructure/persistence/prisma-cuenta-repository';
import { PrismaPerfilEstudianteRepository } from '../../src/modules/iam/infrastructure/persistence/prisma-perfil-estudiante-repository';
import { PrismaService, uuidV7 } from '../../src/modules/shared-kernel/public-api';

export const AHORA_IAM = new Date('2026-10-15T15:00:00Z');
const id = () => uuidV7();
const minutos = (n: number) => new Date(AHORA_IAM.getTime() + n * 60_000);

export function cuentaNueva(datos: { nombre?: string; email?: string; rol?: RolValor; ahora?: Date } = {}): Cuenta {
  return Cuenta.registrar({
    id: id(),
    nombre: datos.nombre ?? 'Ana Ríos',
    email: Email.de(datos.email ?? `ana.${id().slice(-12)}@lectoaventura.test`),
    contrasena: Contrasena.de('Lectura-Segura-2026'),
    rol: Rol.de(datos.rol ?? 'FAMILIAR'),
    hashContrasena: '$argon2id$v=19$m=19456,t=2,p=1$falso$falso',
    ahora: datos.ahora ?? AHORA_IAM,
  });
}

export function perfilNuevo(cuentaId: string, datos: { alias?: string; ahora?: Date } = {}): PerfilEstudiante {
  return PerfilEstudiante.crear({
    id: id(),
    cuentaResponsableId: cuentaId,
    consentimientoId: id(),
    alias: datos.alias ?? 'Lucía',
    anioMesNacimiento: AnioMesNacimiento.de(2018, 5, AHORA_IAM),
    avatar: 'zorro',
    hashPin: '$argon2id$pin-falso',
    ahora: datos.ahora ?? AHORA_IAM,
  });
}

/**
 * Crea las filas de las que dependen otras (la base exige que la cuenta y el perfil existan: claves foráneas).
 * En memoria basta con inventar el id.
 */
export interface Duenos {
  cuenta(): Promise<string>;
  perfil(cuentaId: string): Promise<string>;
}

export const duenosEnMemoria = (): Duenos => ({
  cuenta: async () => id(),
  perfil: async () => id(),
});

export function duenosEnBase(prisma: PrismaService): Duenos {
  const cuentas = new PrismaCuentaRepository(prisma);
  const perfiles = new PrismaPerfilEstudianteRepository(prisma);
  return {
    async cuenta() {
      const c = cuentaNueva();
      await cuentas.guardar(c);
      return c.id;
    },
    async perfil(cuentaId) {
      const p = perfilNuevo(cuentaId);
      await perfiles.guardar(p);
      return p.id;
    },
  };
}

type Preparar<R> = () => Promise<{ repo: R; duenos: Duenos }>;

// ─── Cuentas ────────────────────────────────────────────────────────────────────────────────────────────────────

export function contratoCuentaRepository(preparar: Preparar<CuentaRepository>): void {
  let repo: CuentaRepository;
  beforeEach(async () => {
    ({ repo } = await preparar());
  });

  it('guarda y reconstruye la cuenta igual: datos, rol, estado y segundo factor', async () => {
    const c = cuentaNueva({ rol: 'DOCENTE' });
    c.verificar();
    c.iniciarMfa('SECRETO-TOTP');
    c.confirmarMfa();
    await repo.guardar(c);
    expect((await repo.buscarPorId(c.id))?.propsSnapshot).toEqual(c.propsSnapshot);
  });

  it('guardar otra vez actualiza la misma cuenta, no la duplica', async () => {
    const c = cuentaNueva();
    c.verificar();
    await repo.guardar(c);
    c.suspender();
    await repo.guardar(c);
    expect((await repo.buscarPorId(c.id))?.estado.value).toBe('SUSPENDIDA');
    expect((await repo.listar({})).map((x) => x.id)).toEqual([c.id]);
  });

  it('busca por correo y por cuenta de Google; lo que no existe da null', async () => {
    const c = cuentaNueva({ email: 'rosa@ie70001.test' });
    c.vincularGoogle('google-sub-123');
    await repo.guardar(c);
    expect((await repo.buscarPorEmail('rosa@ie70001.test'))?.id).toBe(c.id);
    expect(await repo.existeEmail('rosa@ie70001.test')).toBe(true);
    expect((await repo.buscarPorGoogleSub('google-sub-123'))?.id).toBe(c.id);
    expect(await repo.buscarPorEmail('nadie@ie70001.test')).toBeNull();
    expect(await repo.existeEmail('nadie@ie70001.test')).toBe(false);
    expect(await repo.buscarPorGoogleSub('otro-sub')).toBeNull();
  });

  it('un id que no es UUID no encuentra nada (y no rompe la consulta)', async () => {
    expect(await repo.buscarPorId('no-es-uuid')).toBeNull();
    expect(await repo.buscarPorId(id())).toBeNull();
  });

  it('listar filtra por rol y por texto (nombre o correo, sin distinguir mayúsculas), de la más nueva a la más antigua', async () => {
    const rosa = cuentaNueva({ nombre: 'Rosa Quispe', email: 'rquispe@ie70001.test', rol: 'DOCENTE', ahora: minutos(0) });
    const luis = cuentaNueva({ nombre: 'Luis Huamán', email: 'lhuaman@ie70001.test', rol: 'DOCENTE', ahora: minutos(1) });
    const marta = cuentaNueva({ nombre: 'Marta Rosas', email: 'marta@casa.test', rol: 'FAMILIAR', ahora: minutos(2) });
    for (const c of [luis, marta, rosa]) await repo.guardar(c);
    const ids = async (filtro: { rol?: string; texto?: string }) => (await repo.listar(filtro)).map((c) => c.id);

    expect(await ids({})).toEqual([marta.id, luis.id, rosa.id]);
    expect(await ids({ rol: 'DOCENTE' })).toEqual([luis.id, rosa.id]);
    expect(await ids({ texto: 'ROSA' })).toEqual([marta.id, rosa.id]);
    expect(await ids({ texto: 'IE70001.TEST' })).toEqual([luis.id, rosa.id]);
    expect(await ids({ rol: 'DOCENTE', texto: 'rosa' })).toEqual([rosa.id]);
    expect(await ids({ rol: 'EDITOR' })).toEqual([]);
  });
}

// ─── Sesiones ───────────────────────────────────────────────────────────────────────────────────────────────────

const sesionNueva = (sujetoId: string, hash: string, ahora = AHORA_IAM) =>
  Sesion.abrir({ id: id(), sujetoId, rol: 'FAMILIAR', mfa: false, hashRefreshToken: hash, ahora });

export function contratoSesionRepository(preparar: Preparar<SesionRepository>): void {
  let repo: SesionRepository;
  beforeEach(async () => {
    ({ repo } = await preparar());
  });

  it('guarda y reconstruye la sesión; la busca por id y por la huella de su refresh token', async () => {
    const s = sesionNueva(id(), 'huella-1');
    s.marcarMfaVerificado();
    await repo.guardar(s);
    expect((await repo.buscarPorId(s.id))?.propsSnapshot).toEqual(s.propsSnapshot);
    expect((await repo.buscarPorHashRefreshToken('huella-1'))?.id).toBe(s.id);
    expect(await repo.buscarPorId('no-es-uuid')).toBeNull();
    expect(await repo.buscarPorHashRefreshToken('huella-desconocida')).toBeNull();
  });

  it('al rotar el refresh token, la huella vieja ya no encuentra la sesión', async () => {
    const s = sesionNueva(id(), 'huella-vieja');
    await repo.guardar(s);
    s.rotarRefreshToken('huella-nueva', minutos(5));
    await repo.guardar(s);
    expect(await repo.buscarPorHashRefreshToken('huella-vieja')).toBeNull();
    expect((await repo.buscarPorHashRefreshToken('huella-nueva'))?.id).toBe(s.id);
  });

  it('revocarTodasDe cierra solo las sesiones vivas de esa persona y no cambia la fecha de las ya cerradas', async () => {
    const ana = id();
    const viva = sesionNueva(ana, 'h-viva');
    const cerrada = sesionNueva(ana, 'h-cerrada');
    cerrada.revocar(minutos(1));
    const deOtra = sesionNueva(id(), 'h-otra');
    for (const s of [viva, cerrada, deOtra]) await repo.guardar(s);

    await repo.revocarTodasDe(ana, minutos(10));

    expect((await repo.buscarPorId(viva.id))?.propsSnapshot.revocadaEn).toEqual(minutos(10));
    expect((await repo.buscarPorId(cerrada.id))?.propsSnapshot.revocadaEn).toEqual(minutos(1));
    expect((await repo.buscarPorId(deOtra.id))?.propsSnapshot.revocadaEn).toBeNull();
  });

  it('recuerda a qué sesión pertenecía un refresh token ya usado (el primer registro manda)', async () => {
    const primera = id();
    await repo.registrarRefreshUsado('huella-usada', primera, minutos(1));
    await repo.registrarRefreshUsado('huella-usada', id(), minutos(2));
    expect(await repo.sesionDeRefreshUsado('huella-usada')).toBe(primera);
    expect(await repo.sesionDeRefreshUsado('nunca-usada')).toBeNull();
  });
}

// ─── Enlaces de verificación y recuperación ─────────────────────────────────────────────────────────────────────

export function contratoVerificacionRepository(preparar: Preparar<VerificacionRepository>): void {
  let repo: VerificacionRepository;
  let duenos: Duenos;
  beforeEach(async () => {
    ({ repo, duenos } = await preparar());
  });

  const correo = (cuentaId: string, codigo: string, ahora = AHORA_IAM) =>
    VerificacionCorreo.paraVerificacionCorreo({ id: id(), cuentaId, codigo, ahora });
  const recuperacion = (cuentaId: string, codigo: string, ahora = AHORA_IAM) =>
    VerificacionCorreo.paraRecuperacionContrasena({ id: id(), cuentaId, codigo, ahora });

  it('busca el enlace por su huella solo dentro de su tipo', async () => {
    const cuenta = await duenos.cuenta();
    const v = correo(cuenta, 'huella-correo');
    await repo.guardar(v);
    const leida = await repo.buscarPorCodigo('huella-correo', 'CORREO');
    expect(leida?.id).toBe(v.id);
    expect(leida?.codigo.expira).toEqual(v.codigo.expira);
    expect(await repo.buscarPorCodigo('huella-correo', 'RECUPERACION_CONTRASENA')).toBeNull();
    expect(await repo.buscarPorCodigo('otra-huella', 'CORREO')).toBeNull();
  });

  it('un enlace canjeado queda canjeado al volver a leerlo', async () => {
    const v = correo(await duenos.cuenta(), 'huella-canje');
    await repo.guardar(v);
    expect(v.canjear(minutos(5))).toBe(true);
    await repo.guardar(v);
    expect((await repo.buscarPorCodigo('huella-canje', 'CORREO'))?.codigo.yaCanjeado).toBe(true);
  });

  it('listarRecientes da los de esa cuenta y tipo desde una fecha, del más nuevo al más antiguo', async () => {
    const ana = await duenos.cuenta();
    const otra = await duenos.cuenta();
    const v1 = correo(ana, 'h1', minutos(0));
    const v2 = correo(ana, 'h2', minutos(10));
    for (const v of [v1, v2, recuperacion(ana, 'h3', minutos(5)), correo(otra, 'h4', minutos(10))]) await repo.guardar(v);

    expect((await repo.listarRecientes(ana, 'CORREO', minutos(0))).map((v) => v.id)).toEqual([v2.id, v1.id]);
    expect((await repo.listarRecientes(ana, 'CORREO', minutos(5))).map((v) => v.id)).toEqual([v2.id]);
  });

  it('reemplazarVigentes anula solo los enlaces sin usar ni reemplazar de ese tipo y cuenta cuántos', async () => {
    const ana = await duenos.cuenta();
    const vigente = correo(ana, 'h-vigente');
    const usado = correo(ana, 'h-usado');
    usado.canjear(minutos(1));
    const yaReemplazado = correo(ana, 'h-reemplazado');
    yaReemplazado.reemplazar(minutos(2));
    const deRecuperacion = recuperacion(ana, 'h-recuperacion');
    for (const v of [vigente, usado, yaReemplazado, deRecuperacion]) await repo.guardar(v);

    expect(await repo.reemplazarVigentes(ana, 'CORREO', minutos(10))).toBe(1);
    expect((await repo.buscarPorCodigo('h-vigente', 'CORREO'))?.reemplazadoEn).toEqual(minutos(10));
    expect((await repo.buscarPorCodigo('h-usado', 'CORREO'))?.reemplazadoEn).toBeNull();
    expect((await repo.buscarPorCodigo('h-reemplazado', 'CORREO'))?.reemplazadoEn).toEqual(minutos(2));
    expect((await repo.buscarPorCodigo('h-recuperacion', 'RECUPERACION_CONTRASENA'))?.reemplazadoEn).toBeNull();
  });
}

// ─── Perfiles de estudiante ─────────────────────────────────────────────────────────────────────────────────────

export function contratoPerfilEstudianteRepository(preparar: Preparar<PerfilEstudianteRepository>): void {
  let repo: PerfilEstudianteRepository;
  let duenos: Duenos;
  beforeEach(async () => {
    ({ repo, duenos } = await preparar());
  });

  it('guarda y reconstruye el perfil con sus intentos de PIN y su estado', async () => {
    const p = perfilNuevo(await duenos.cuenta());
    p.registrarIntentoFallido(minutos(1));
    p.actualizar({ alias: 'Lucía R.', avatar: 'panda' });
    await repo.guardar(p);
    expect((await repo.buscarPorId(p.id))?.propsSnapshot).toEqual(p.propsSnapshot);
    expect(await repo.buscarPorId('no-es-uuid')).toBeNull();
  });

  it('buscarPorIds devuelve solo los que existen (ignora ids desconocidos o mal formados)', async () => {
    const cuenta = await duenos.cuenta();
    const a = perfilNuevo(cuenta, { alias: 'Ana' });
    const b = perfilNuevo(cuenta, { alias: 'Beto' });
    for (const p of [a, b]) await repo.guardar(p);
    const ids = (await repo.buscarPorIds([b.id, id(), 'no-es-uuid', a.id])).map((p) => p.id).sort();
    expect(ids).toEqual([a.id, b.id].sort());
    expect(await repo.buscarPorIds([])).toEqual([]);
  });

  it('listarPorResponsable da los perfiles de esa familia en orden de creación, sin los eliminados', async () => {
    const familia = await duenos.cuenta();
    const primero = perfilNuevo(familia, { alias: 'Ana', ahora: minutos(0) });
    const segundo = perfilNuevo(familia, { alias: 'Beto', ahora: minutos(5) });
    const eliminado = perfilNuevo(familia, { alias: 'Ciro', ahora: minutos(2) });
    eliminado.anonimizar(minutos(9));
    const deOtra = perfilNuevo(await duenos.cuenta(), { alias: 'Dina' });
    for (const p of [segundo, eliminado, deOtra, primero]) await repo.guardar(p);

    expect((await repo.listarPorResponsable(familia)).map((p) => p.id)).toEqual([primero.id, segundo.id]);
  });
}

// ─── Consentimientos ────────────────────────────────────────────────────────────────────────────────────────────

export function contratoConsentimientoRepository(preparar: Preparar<ConsentimientoRepository>): void {
  let repo: ConsentimientoRepository;
  let duenos: Duenos;
  beforeEach(async () => {
    ({ repo, duenos } = await preparar());
  });

  const otorgar = (cuentaId: string, ahora: Date, aulaId?: string) =>
    Consentimiento.otorgar({
      id: id(),
      cuentaResponsableId: cuentaId,
      tipo: aulaId ? 'INSTITUCIONAL' : 'PARENTAL',
      aulaId,
      versionPolitica: '2026-09',
      otorganteNombre: 'Ana Ríos',
      medio: 'DIGITAL',
      ahora,
    });

  it('el consentimiento parental vigente es el más reciente; uno revocado ya no cuenta', async () => {
    const familia = await duenos.cuenta();
    const antiguo = otorgar(familia, minutos(0));
    const reciente = otorgar(familia, minutos(5));
    for (const c of [antiguo, reciente]) await repo.guardar(c);

    expect((await repo.buscarParentalVigente(familia))?.id).toBe(reciente.id);
    reciente.revocar();
    await repo.guardar(reciente);
    expect((await repo.buscarParentalVigente(familia))?.id).toBe(antiguo.id);
    antiguo.revocar();
    await repo.guardar(antiguo);
    expect(await repo.buscarParentalVigente(familia)).toBeNull();
  });

  it('el institucional se busca por aula y no se confunde con el parental', async () => {
    const familia = await duenos.cuenta();
    const aula = id();
    const institucional = otorgar(familia, minutos(0), aula);
    for (const c of [institucional, otorgar(familia, minutos(1)), otorgar(familia, minutos(2), id())]) await repo.guardar(c);

    expect((await repo.buscarInstitucionalVigente(familia, aula))?.propsSnapshot).toEqual(institucional.propsSnapshot);
    expect(await repo.buscarInstitucionalVigente(familia, id())).toBeNull();
    expect((await repo.buscarParentalVigente(familia))?.tipo).toBe('PARENTAL');
  });

  it('listarPorIds devuelve solo los que existen', async () => {
    const c = otorgar(await duenos.cuenta(), minutos(0));
    await repo.guardar(c);
    expect((await repo.listarPorIds([c.id, id(), 'no-es-uuid'])).map((x) => x.id)).toEqual([c.id]);
  });
}

// ─── Vínculos de familiares adicionales ─────────────────────────────────────────────────────────────────────────

export function contratoVinculoRepository(preparar: Preparar<VinculoRepository>): void {
  let repo: VinculoRepository;
  let duenos: Duenos;
  beforeEach(async () => {
    ({ repo, duenos } = await preparar());
  });

  it('los vínculos de un perfil y los perfiles de una cuenta salen en orden de vinculación', async () => {
    const familia = await duenos.cuenta();
    const lucia = await duenos.perfil(familia);
    const mateo = await duenos.perfil(familia);
    const tia = await duenos.cuenta();
    const abuelo = await duenos.cuenta();
    await repo.agregar({ id: id(), perfilId: lucia, cuentaId: tia, origen: 'INVITACION_FAMILIAR', vinculadoEn: minutos(5) });
    await repo.agregar({ id: id(), perfilId: lucia, cuentaId: abuelo, origen: 'INVITACION_DOCENTE', vinculadoEn: minutos(0) });
    await repo.agregar({ id: id(), perfilId: mateo, cuentaId: tia, origen: 'INVITACION_FAMILIAR', vinculadoEn: minutos(1) });

    expect(await repo.vigentesDePerfil(lucia)).toEqual([
      { perfilId: lucia, cuentaId: abuelo, origen: 'INVITACION_DOCENTE', vinculadoEn: minutos(0) },
      { perfilId: lucia, cuentaId: tia, origen: 'INVITACION_FAMILIAR', vinculadoEn: minutos(5) },
    ]);
    expect(await repo.perfilesVinculadosA(tia)).toEqual([mateo, lucia]);
    expect(await repo.contarVigentesPorPerfiles([lucia, mateo, id(), 'no-es-uuid'])).toEqual({ [lucia]: 2, [mateo]: 1 });
  });

  it('vincular otra vez a la misma persona actualiza el vínculo, no lo duplica', async () => {
    const familia = await duenos.cuenta();
    const lucia = await duenos.perfil(familia);
    const tia = await duenos.cuenta();
    await repo.agregar({ id: id(), perfilId: lucia, cuentaId: tia, origen: 'INVITACION_DOCENTE', vinculadoEn: minutos(0) });
    await repo.agregar({ id: id(), perfilId: lucia, cuentaId: tia, origen: 'INVITACION_FAMILIAR', vinculadoEn: minutos(9) });

    expect(await repo.vigentesDePerfil(lucia)).toEqual([
      { perfilId: lucia, cuentaId: tia, origen: 'INVITACION_FAMILIAR', vinculadoEn: minutos(9) },
    ]);
  });

  it('ids mal formados o sin vínculos dan listas vacías', async () => {
    expect(await repo.vigentesDePerfil('no-es-uuid')).toEqual([]);
    expect(await repo.perfilesVinculadosA('no-es-uuid')).toEqual([]);
    expect(await repo.vigentesDePerfil(id())).toEqual([]);
    expect(await repo.contarVigentesPorPerfiles([])).toEqual({});
  });
}

// ─── Dispositivos de ingreso ────────────────────────────────────────────────────────────────────────────────────

export function contratoDispositivoRepository(preparar: Preparar<DispositivoRepository>): void {
  let repo: DispositivoRepository;
  let duenos: Duenos;
  beforeEach(async () => {
    ({ repo, duenos } = await preparar());
  });

  const activar = (cuentaId: string, hashToken: string, aulaId?: string) =>
    DispositivoIngreso.activar({
      id: id(),
      cuentaId,
      contexto: aulaId ? { tipo: 'AULA', aulaId } : { tipo: 'FAMILIA' },
      nombre: 'Tablet',
      hashToken,
      ahora: AHORA_IAM,
    });

  it('busca el dispositivo por la huella de su token, con su contexto (familia o aula)', async () => {
    const cuenta = await duenos.cuenta();
    const aula = id();
    const familiar = activar(cuenta, 'h-familia');
    const delAula = activar(cuenta, 'h-aula', aula);
    for (const d of [familiar, delAula]) await repo.guardar(d);

    expect((await repo.buscarPorHashToken('h-familia'))?.propsSnapshot).toEqual(familiar.propsSnapshot);
    expect((await repo.buscarPorHashToken('h-aula'))?.contexto).toEqual({ tipo: 'AULA', aulaId: aula });
    expect(await repo.buscarPorHashToken('h-desconocida')).toBeNull();
  });

  it('revocar y guardar deja el dispositivo sin vigencia', async () => {
    const d = activar(await duenos.cuenta(), 'h-revocar');
    await repo.guardar(d);
    d.revocar(minutos(3));
    await repo.guardar(d);
    const leido = await repo.buscarPorHashToken('h-revocar');
    expect(leido?.propsSnapshot.revocadoEn).toEqual(minutos(3));
    expect(leido?.estaVigente(minutos(4))).toBe(false);
  });
}

// ─── Exportaciones de datos (derecho de acceso) ─────────────────────────────────────────────────────────────────

export function contratoAlmacenExportaciones(preparar: Preparar<AlmacenExportaciones>): void {
  let repo: AlmacenExportaciones;
  beforeEach(async () => {
    ({ repo } = await preparar());
  });

  const solicitar = (ahora = AHORA_IAM) => Exportacion.solicitar({ id: id(), perfilId: id(), solicitadaPor: id(), ahora });
  const archivos = (texto: string) => ({ json: Buffer.from(`{"alias":"${texto}"}`), pdf: Buffer.from(`%PDF-${texto}`) });

  it('guarda la exportación con sus dos archivos y los devuelve byte a byte', async () => {
    const e = solicitar();
    await repo.guardar(e, archivos('Lucía'));
    expect((await repo.buscar(e.id))?.propsSnapshot).toEqual(e.propsSnapshot);
    expect((await repo.archivo(e.id, 'json'))?.toString()).toBe('{"alias":"Lucía"}');
    expect((await repo.archivo(e.id, 'pdf'))?.toString()).toBe('%PDF-Lucía');
  });

  it('lo que no existe, o un id mal formado, da null', async () => {
    expect(await repo.buscar(id())).toBeNull();
    expect(await repo.buscar('no-es-uuid')).toBeNull();
    expect(await repo.archivo(id(), 'pdf')).toBeNull();
    expect(await repo.archivo('no-es-uuid', 'json')).toBeNull();
  });

  it('eliminarVencidas borra solo las que ya pasaron su hora de vencimiento (en el instante exacto aún vale)', async () => {
    const vieja = solicitar(minutos(0));
    const nueva = solicitar(minutos(60));
    await repo.guardar(vieja, archivos('vieja'));
    await repo.guardar(nueva, archivos('nueva'));

    expect(await repo.eliminarVencidas(vieja.expiraEn)).toBe(0);
    expect(await repo.eliminarVencidas(new Date(vieja.expiraEn.getTime() + 1))).toBe(1);
    expect(await repo.buscar(vieja.id)).toBeNull();
    expect(await repo.buscar(nueva.id)).not.toBeNull();
  });
}
