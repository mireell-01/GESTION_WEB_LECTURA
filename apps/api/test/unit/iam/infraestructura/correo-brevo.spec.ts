import { describe, expect, it, vi } from 'vitest';

import { BrevoApiCorreoService, partesRemitente } from '../../../../src/modules/iam/infrastructure/correo/correo.services';

/**
 * Nivel 1 — correo.services.ts, adaptador de la API HTTPS de Brevo: donde el SMTP está bloqueado (Railway gratuito), los
 * correos de verificación (RF-002) y de recuperar contraseña (RF-004) salen por aquí. Doble: un fetch espía; no se
 * conecta a Brevo.
 */
const CLAVE = 'clave-de-prueba-que-no-debe-aparecer';

function servicio(estado = 201) {
  const http = vi.fn(async (_url: string | URL | Request, _opciones?: RequestInit) => new Response('{}', { status: estado }));
  return { http, correo: new BrevoApiCorreoService(CLAVE, 'LectoAventura <hola@ejemplo.pe>', http as unknown as typeof fetch) };
}
const cuerpoDe = (http: ReturnType<typeof servicio>['http']) => JSON.parse(String(http.mock.calls[0]![1]!.body)) as Record<string, unknown>;

describe('[IAM][Core][Fast] Correo por la API de Brevo (RF-002, RF-004)', () => {
  it('envía a Brevo con su clave, el remitente, el destinatario y el texto con su enlace', async () => {
    const { http, correo } = servicio();
    await correo.enviar({ para: 'ana@colegio.pe', asunto: 'Verifica tu correo', texto: 'Hola, Ana.', enlace: 'https://lectoaventura.pe/verificar?t=1' });
    const [url, opciones] = http.mock.calls[0]!;
    expect(url).toBe('https://api.brevo.com/v3/smtp/email');
    expect(opciones).toMatchObject({ method: 'POST', headers: { 'api-key': CLAVE, 'Content-Type': 'application/json' } });
    expect(cuerpoDe(http)).toEqual({
      sender: { name: 'LectoAventura', email: 'hola@ejemplo.pe' },
      to: [{ email: 'ana@colegio.pe' }],
      subject: 'Verifica tu correo',
      textContent: 'Hola, Ana.\n\nhttps://lectoaventura.pe/verificar?t=1\n\n— Equipo LectoAventura',
    });
  });

  it('con enlace de baja, agrega la baja con un clic (RF-070, RFC 8058)', async () => {
    const { http, correo } = servicio();
    await correo.enviar({ para: 'familia@correo.pe', asunto: 'Resumen', texto: 'Esta semana…', bajaUrl: 'https://lectoaventura.pe/baja/x' });
    expect(cuerpoDe(http)['headers']).toEqual({ 'List-Unsubscribe': '<https://lectoaventura.pe/baja/x>', 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' });
    expect(cuerpoDe(http)['textContent']).toBe('Esta semana…\n\n— Equipo LectoAventura');
  });

  it('si Brevo no acepta el correo, falla sin mostrar la clave ni el destinatario', async () => {
    const { correo } = servicio(401);
    const error = await correo.enviar({ para: 'ana@colegio.pe', asunto: 'x', texto: 'y' }).catch((e: Error) => e);
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toBe('Brevo no aceptó el correo (HTTP 401)');
  });
});

describe('[IAM][Menor][Fast] Remitente del correo', () => {
  it.each([
    ['LectoAventura <hola@ejemplo.pe>', { name: 'LectoAventura', email: 'hola@ejemplo.pe' }],
    ['"Equipo LectoAventura" <no-responder@ejemplo.pe>', { name: 'Equipo LectoAventura', email: 'no-responder@ejemplo.pe' }],
    ['<hola@ejemplo.pe>', { email: 'hola@ejemplo.pe' }],
    ['  hola@ejemplo.pe  ', { email: 'hola@ejemplo.pe' }],
  ])('%s', (remitente, esperado) => {
    expect(partesRemitente(remitente)).toEqual(esperado);
  });
});
