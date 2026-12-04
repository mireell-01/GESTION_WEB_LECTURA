import { afterEach, describe, expect, it, vi } from 'vitest';

import { alTerminarSesion, api, apiArchivo, apiFlujo, ErrorApi, fijarAccessToken, mensajeDeError } from '@/shared/api/client';

/**
 * Nivel 1 — client.ts: el cliente único entre la web y la API (RF-003, RNF de seguridad). Doble: `fetch` es un stub
 * que responde según la ruta, así que no sale ninguna petición real. El token vive solo en memoria: cada prueba lo
 * vuelve a dejar vacío.
 */
const SESION = { accessToken: 'nuevo', expiraEnMin: 30, rol: 'DOCENTE', rutaInicial: '/docente', requiereConfigurarMfa: false };

type Respuesta = Response | (() => Response);
/** Stub de fetch: cada ruta devuelve, en orden, las respuestas indicadas (la última se repite). */
function fetchPorRuta(rutas: Record<string, Respuesta[]>) {
  const usadas: Record<string, number> = {};
  const espia = vi.fn(async (url: string, _init?: RequestInit) => {
    const lista = rutas[url];
    if (!lista) throw new TypeError(`ruta inesperada ${url}`);
    const i = Math.min(usadas[url] ?? 0, lista.length - 1);
    usadas[url] = (usadas[url] ?? 0) + 1;
    const r = lista[i]!;
    return typeof r === 'function' ? r() : r.clone();
  });
  vi.stubGlobal('fetch', espia);
  return espia;
}
const cabeceras = (espia: ReturnType<typeof fetchPorRuta>, llamada: number) => espia.mock.calls[llamada]![1]!.headers as Record<string, string>;

afterEach(() => {
  fijarAccessToken(null);
  vi.unstubAllGlobals();
});

describe('[Compartido][Core][Fast] Peticiones a la API: cabeceras, cuerpo y respuesta', () => {
  it('GET sin sesión: misma ruta /api/v1, sin token ni cuerpo, y devuelve el JSON', async () => {
    const espia = fetchPorRuta({ '/api/v1/aulas': [Response.json([{ id: 'a1' }])] });
    expect(await api('/aulas')).toEqual([{ id: 'a1' }]);
    expect(espia).toHaveBeenCalledWith('/api/v1/aulas', { method: 'GET', credentials: 'same-origin', headers: {}, body: undefined });
  });

  it('POST con sesión: envía el cuerpo en JSON y el token Bearer', async () => {
    fijarAccessToken('t1');
    const espia = fetchPorRuta({ '/api/v1/aulas': [Response.json({ id: 'a2' }, { status: 201 })] });
    expect(await api('/aulas', { metodo: 'POST', cuerpo: { nombre: '4.º A' } })).toEqual({ id: 'a2' });
    expect(espia.mock.calls[0]![1]).toMatchObject({ method: 'POST', body: '{"nombre":"4.º A"}' });
    expect(cabeceras(espia, 0)).toEqual({ 'Content-Type': 'application/json', Authorization: 'Bearer t1' });
  });

  it('un archivo binario va tal cual, como application/octet-stream, con las cabeceras extra', async () => {
    const imagen = new Blob(['webp'], { type: 'image/webp' });
    const espia = fetchPorRuta({ '/api/v1/subidas/x': [new Response(null, { status: 204 })] });
    await api('/subidas/x', { metodo: 'PUT', binario: imagen, cabeceras: { 'X-Tipo': 'portada' } });
    expect(espia.mock.calls[0]![1]!.body).toBe(imagen);
    expect(cabeceras(espia, 0)).toEqual({ 'Content-Type': 'application/octet-stream', 'X-Tipo': 'portada' });
  });

  it('204 o cuerpo vacío: devuelve undefined', async () => {
    fetchPorRuta({ '/api/v1/a': [new Response(null, { status: 204 })], '/api/v1/b': [new Response('', { status: 200 })] });
    expect(await api('/a')).toBeUndefined();
    expect(await api('/b')).toBeUndefined();
  });
});

describe('[Compartido][Core][Fast] Sesión vencida: renovar una vez y repetir (RF-003)', () => {
  it('401 con sesión: renueva, repite la petición con el token nuevo y devuelve su respuesta', async () => {
    fijarAccessToken('viejo');
    const espia = fetchPorRuta({
      '/api/v1/perfil': [Response.json({ detail: 'Token vencido' }, { status: 401 }), Response.json({ nombre: 'Ana' })],
      '/api/v1/auth/refresh': [Response.json(SESION)],
    });
    expect(await api('/perfil')).toEqual({ nombre: 'Ana' });
    expect(espia.mock.calls.map((c) => c[0])).toEqual(['/api/v1/perfil', '/api/v1/auth/refresh', '/api/v1/perfil']);
    expect(cabeceras(espia, 0)['Authorization']).toBe('Bearer viejo');
    expect(cabeceras(espia, 2)['Authorization']).toBe('Bearer nuevo');
  });

  it('si no se puede renovar: borra el token, avisa a la página una sola vez y lanza el 401', async () => {
    fijarAccessToken('viejo');
    const avisos = vi.fn();
    const dejar = alTerminarSesion(avisos);
    const espia = fetchPorRuta({
      '/api/v1/perfil': [Response.json({ detail: 'Inicia sesión otra vez.' }, { status: 401 })],
      '/api/v1/auth/refresh': [new Response(null, { status: 204 })],
    });
    const error = await api('/perfil').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ErrorApi);
    expect(error).toMatchObject({ estado: 401, message: 'Inicia sesión otra vez.' });
    expect(avisos).toHaveBeenCalledTimes(1);
    // La siguiente petición ya no lleva el token borrado.
    await api('/perfil').catch(() => undefined);
    expect(cabeceras(espia, 2)['Authorization']).toBeUndefined();
    dejar();
  });

  it('401 sin sesión (por ejemplo, contraseña equivocada): no intenta renovar ni avisa', async () => {
    const avisos = vi.fn();
    const dejar = alTerminarSesion(avisos);
    const espia = fetchPorRuta({ '/api/v1/auth/login': [Response.json({ detail: 'Correo o contraseña incorrectos.' }, { status: 401 })] });
    await expect(api('/auth/login', { metodo: 'POST', cuerpo: {} })).rejects.toMatchObject({ estado: 401, message: 'Correo o contraseña incorrectos.' });
    expect(espia).toHaveBeenCalledTimes(1);
    expect(avisos).not.toHaveBeenCalled();
    dejar();
  });

  it('quien deja de escuchar ya no recibe el aviso', async () => {
    fijarAccessToken('viejo');
    const avisos = vi.fn();
    alTerminarSesion(avisos)();
    fetchPorRuta({ '/api/v1/perfil': [new Response(null, { status: 401 })], '/api/v1/auth/refresh': [new Response(null, { status: 401 })] });
    await api('/perfil').catch(() => undefined);
    expect(avisos).not.toHaveBeenCalled();
  });
});

describe('[Compartido][Core][Fast] Errores de la API en español (RFC 9457)', () => {
  it('usa el detail del Problem Details y conserva sus extensiones', async () => {
    fetchPorRuta({ '/api/v1/aulas': [Response.json({ detail: 'El nombre es obligatorio.', errors: { nombre: ['vacío'] } }, { status: 400 })] });
    const error = (await api('/aulas', { metodo: 'POST', cuerpo: {} }).catch((e: unknown) => e)) as ErrorApi;
    expect(error).toMatchObject({ estado: 400, message: 'El nombre es obligatorio.' });
    expect(error.detalle).toEqual({ detail: 'El nombre es obligatorio.', errors: { nombre: ['vacío'] } });
  });

  it('sin cuerpo legible (por ejemplo, un 502 del proxy): mensaje general', async () => {
    fetchPorRuta({ '/api/v1/aulas': [new Response('<html>Bad gateway</html>', { status: 502 })] });
    await expect(api('/aulas')).rejects.toMatchObject({ estado: 502, message: 'No pudimos completar la acción. Inténtalo de nuevo.' });
  });

  it('mensajeDeError: el de la API si lo hay; si no, el de falta de conexión', () => {
    expect(mensajeDeError(new ErrorApi(403, 'No tienes permiso.'))).toBe('No tienes permiso.');
    expect(mensajeDeError(new TypeError('Failed to fetch'))).toBe('No hay conexión con el servidor. Revisa tu internet e inténtalo de nuevo.');
  });
});

describe('[Compartido][Menor][Fast] Descargas y respuestas en flujo', () => {
  it('apiArchivo toma el nombre de Content-Disposition; sin él, «archivo»', async () => {
    fetchPorRuta({
      '/api/v1/tarjetas': [new Response('%PDF', { headers: { 'Content-Disposition': 'attachment; filename="tarjetas-4A.pdf"' } })],
      '/api/v1/otro': [new Response('x')],
    });
    const con = await apiArchivo('/tarjetas');
    expect(con.nombre).toBe('tarjetas-4A.pdf');
    expect(await con.archivo.text()).toBe('%PDF');
    expect((await apiArchivo('/otro')).nombre).toBe('archivo');
  });

  it('apiFlujo entrega cada evento SSE apenas llega, aunque venga partido en trozos', async () => {
    const trozos = ['data: {"tipo":"texto","t":"Ho', 'la"}\n\nevent: x\ndata: {"tipo":"fin"}\n\n', ': latido\n\n'];
    const cuerpo = new ReadableStream<Uint8Array>({
      start(c) {
        for (const t of trozos) c.enqueue(new TextEncoder().encode(t));
        c.close();
      },
    });
    fetchPorRuta({ '/api/v1/asistente/mensajes': [() => new Response(cuerpo)] });
    const eventos: unknown[] = [];
    await apiFlujo('/asistente/mensajes', { metodo: 'POST', cuerpo: { texto: 'hola' } }, (e) => eventos.push(e));
    expect(eventos).toEqual([{ tipo: 'texto', t: 'Hola' }, { tipo: 'fin' }]);
  });

  it('apiFlujo sin cuerpo termina sin eventos', async () => {
    fetchPorRuta({ '/api/v1/asistente/mensajes': [new Response(null, { status: 200 })] });
    const alEvento = vi.fn();
    await apiFlujo('/asistente/mensajes', {}, alEvento);
    expect(alEvento).not.toHaveBeenCalled();
  });
});
