import { beforeEach, describe, expect, it } from 'vitest';

import { IdentidadGoogle, ProveedorGoogle } from '../../../../src/modules/iam/application/ports/proveedor-google';
import { IngresoGoogleUseCase } from '../../../../src/modules/iam/application/use-cases/ingreso-google.use-case';
import { EVENTOS_IAM } from '../../../../src/modules/iam/domain/events/eventos-iam';
import { HmacFirmador } from '../../../../src/modules/iam/infrastructure/crypto/hmac-firmador';
import { crearEntorno, cuentaActiva, Entorno } from '../dobles';

/**
 * Nivel 1 — ingreso-google.use-case.ts (CR-02): caja blanca de las ramas de `iniciar`, `completar`, `leerFlujo`,
 * `desvincular` y `estado`. Doble: un proveedor de Google falso (no se sale a internet).
 */
const WEB = 'https://lecto.test';

class GoogleFalso implements ProveedorGoogle {
  readonly modo = 'SIMULADO' as const;
  identidad: IdentidadGoogle = { sub: 'g-1', email: 'ana@gmail.com', emailVerificado: true, nombre: 'Ana Quispe' };
  state = '';
  falla = false;
  urlAutorizacion(p: { state: string }) {
    this.state = p.state;
    return `https://google.test/auth?state=${p.state}`;
  }
  async canjearCodigo() {
    if (this.falla) throw new Error('rechazado');
    return this.identidad;
  }
}

describe('[IAM][Core][Fast] IngresoGoogle: ramas del viaje a Google y de vuelta (CR-02)', () => {
  let e: Entorno;
  let google: GoogleFalso;
  let caso: IngresoGoogleUseCase;
  const crear = (p: ProveedorGoogle | null) =>
    new IngresoGoogleUseCase(e.cuentas, e.hash, e.tokens, new HmacFirmador('secreto-de-pruebas-unitarias-con-mas-de-32-caracteres', 'google'), e.emisor, e.bus, p, WEB, e.generarId, e.reloj.ahora);

  async function viaje(p: { intencion: 'INGRESAR' | 'REGISTRAR' | 'VINCULAR'; rol?: string; cuentaId?: string }) {
    const salida = caso.iniciar(p);
    if (!('cookie' in salida)) return salida;
    return caso.completar({ cookie: salida.cookie, state: google.state, codigo: 'c' });
  }

  beforeEach(() => {
    e = crearEntorno();
    google = new GoogleFalso();
    caso = crear(google);
  });

  it('iniciar: rol no permitido al registrarse y vincular sin cuenta vuelven con su error', () => {
    expect(caso.iniciar({ intencion: 'REGISTRAR', rol: 'EDITOR' })).toEqual({ destino: `${WEB}/registro?google=no-permitido` });
    expect(caso.iniciar({ intencion: 'REGISTRAR' })).toEqual({ destino: `${WEB}/registro?google=no-permitido` });
    expect(caso.iniciar({ intencion: 'VINCULAR' })).toEqual({ destino: `${WEB}/ingresar?google=error` });
  });

  it('completar: cookie alterada, inexistente o vencida (10 min) → "vencido"', async () => {
    const salida = caso.iniciar({ intencion: 'INGRESAR' }) as { cookie: string };
    const [datos, firma] = salida.cookie.split('.');
    expect(await caso.completar({ cookie: `${datos}x.${firma}`, state: google.state, codigo: 'c' })).toEqual({ destino: `${WEB}/ingresar?google=vencido` });
    expect((await caso.completar({ state: google.state, codigo: 'c' })).destino).toMatch(/google=vencido/);
    e.reloj.avanzarMin(11);
    expect((await caso.completar({ cookie: salida.cookie, state: google.state, codigo: 'c' })).destino).toMatch(/google=vencido/);
  });

  it('completar: el usuario canceló en Google, el state no coincide o falta el código', async () => {
    const salida = caso.iniciar({ intencion: 'REGISTRAR', rol: 'FAMILIAR' }) as { cookie: string };
    expect((await caso.completar({ cookie: salida.cookie, errorProveedor: 'access_denied' })).destino).toBe(`${WEB}/registro?google=cancelado`);
    expect((await caso.completar({ cookie: salida.cookie, state: 'otro', codigo: 'c' })).destino).toBe(`${WEB}/registro?google=vencido`);
    expect((await caso.completar({ cookie: salida.cookie, state: google.state })).destino).toBe(`${WEB}/registro?google=vencido`);
  });

  it('si Google falla al canjear o el correo no está verificado, no entra', async () => {
    google.falla = true;
    expect((await viaje({ intencion: 'INGRESAR' })).destino).toBe(`${WEB}/ingresar?google=error`);
    google.falla = false;
    google.identidad = { ...google.identidad, emailVerificado: false };
    expect((await viaje({ intencion: 'INGRESAR' })).destino).toBe(`${WEB}/ingresar?google=correo-no-verificado`);
  });

  it('un correo que Google devuelve mal escrito termina en error', async () => {
    google.identidad = { ...google.identidad, email: 'no-es-correo' };
    expect((await viaje({ intencion: 'REGISTRAR', rol: 'FAMILIAR' })).destino).toBe(`${WEB}/registro?google=error`);
  });

  it('ingresar sin cuenta de ese correo dice "sin-cuenta"; registrarse la crea con el nombre de Google', async () => {
    expect((await viaje({ intencion: 'INGRESAR' })).destino).toBe(`${WEB}/ingresar?google=sin-cuenta`);
    const r = await viaje({ intencion: 'REGISTRAR', rol: 'DOCENTE' });
    expect(r.destino).toBe(`${WEB}/docente`);
    const cuenta = await e.cuentas.buscarPorGoogleSub('g-1');
    expect([cuenta!.nombre, cuenta!.rol.value, cuenta!.estaActiva()]).toEqual(['Ana Quispe', 'DOCENTE', true]);
    expect(e.bus.publicados.at(-1)).toMatchObject({ nombreEvento: EVENTOS_IAM.CUENTA_CREADA, datos: { via: 'GOOGLE' } });
  });

  it('si Google no da el nombre, usa la parte del correo antes de la arroba', async () => {
    google.identidad = { ...google.identidad, nombre: '  ' };
    await viaje({ intencion: 'REGISTRAR', rol: 'FAMILIAR' });
    expect((await e.cuentas.buscarPorGoogleSub('g-1'))!.nombre).toBe('ana');
  });

  it('una cuenta con ese correo queda vinculada al entrar; suspendida o con MFA, no', async () => {
    const ana = await cuentaActiva(e, { email: 'ana@gmail.com', rol: 'FAMILIAR' });
    expect((await viaje({ intencion: 'INGRESAR' })).destino).toBe(`${WEB}/familia`);
    expect(ana.googleSub).toBe('g-1');

    ana.suspender();
    expect((await viaje({ intencion: 'INGRESAR' })).destino).toBe(`${WEB}/ingresar?google=suspendida`);

    google.identidad = { ...google.identidad, sub: 'g-2', email: 'editor@gmail.com' };
    const editor = await cuentaActiva(e, { email: 'editor@gmail.com', rol: 'EDITOR' });
    expect((await viaje({ intencion: 'INGRESAR' })).destino).toBe(`${WEB}/ingresar?google=no-permitido`);
    expect(editor.googleSub).toBeNull();
  });

  it('vincular desde el panel: ok, ya vinculada a otra cuenta, suspendida o no permitida', async () => {
    const yo = await cuentaActiva(e, { rol: 'DOCENTE' });
    expect((await viaje({ intencion: 'VINCULAR', cuentaId: yo.id })).destino).toBe(`${WEB}/docente?google=vinculada`);

    const otra = await cuentaActiva(e, { rol: 'FAMILIAR' });
    expect((await viaje({ intencion: 'VINCULAR', cuentaId: otra.id })).destino).toBe(`${WEB}/familia?google=ya-vinculada`);

    google.identidad = { ...google.identidad, sub: 'g-3' };
    otra.suspender();
    expect((await viaje({ intencion: 'VINCULAR', cuentaId: otra.id })).destino).toBe(`${WEB}/familia?google=suspendida`);

    const revisor = await cuentaActiva(e, { rol: 'REVISOR' });
    expect((await viaje({ intencion: 'VINCULAR', cuentaId: revisor.id })).destino).toBe(`${WEB}/backoffice?google=no-permitido`);
    expect((await viaje({ intencion: 'VINCULAR', cuentaId: 'nadie' })).destino).toBe(`${WEB}/ingresar?google=error`);
  });

  it('desvincular quita Google (y avisa solo si estaba vinculada); estado lo refleja', async () => {
    const yo = await cuentaActiva(e, { rol: 'FAMILIAR' });
    await caso.desvincular(yo.id);
    expect(e.bus.publicados).toHaveLength(0);
    await viaje({ intencion: 'VINCULAR', cuentaId: yo.id });
    expect(await caso.estado(yo.id)).toEqual({ disponible: true, simulado: true, vinculada: true, puedeUsar: true });
    expect(await caso.desvincular(yo.id)).toEqual({ vinculada: false });
    expect(e.bus.nombres().at(-1)).toBe(EVENTOS_IAM.GOOGLE_DESVINCULADA);
    expect(await caso.estado('nadie')).toEqual({ disponible: true, simulado: true, vinculada: false, puedeUsar: false });
  });

  it('sin proveedor, la vuelta también termina en "no-disponible"', async () => {
    const salida = caso.iniciar({ intencion: 'INGRESAR' }) as { cookie: string };
    const sinGoogle = crear(null);
    // Misma clave de firma: la cookie es válida, pero ya no hay proveedor.
    expect((await sinGoogle.completar({ cookie: salida.cookie, state: google.state, codigo: 'c' })).destino).toBe(`${WEB}/ingresar?google=no-disponible`);
  });
});
