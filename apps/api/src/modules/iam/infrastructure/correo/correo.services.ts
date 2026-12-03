import { Logger } from '@nestjs/common';
import nodemailer from 'nodemailer';

import { CorreoService } from '../../application/ports/correo.service';

type Mensaje = Parameters<CorreoService['enviar']>[0];

/** ana.rios@colegio.pe → a***@colegio.pe */
function enmascarar(email: string): string {
  const [local = '', dominio = ''] = email.split('@');
  return `${local.charAt(0)}***@${dominio}`;
}

function textoPlano(m: Mensaje): string {
  return m.enlace ? `${m.texto}\n\n${m.enlace}\n\n— Equipo LectoAventura` : `${m.texto}\n\n— Equipo LectoAventura`;
}

/** Adaptador: SMTP real con nodemailer (se activa con SMTP_HOST). */
export class SmtpCorreoService implements CorreoService {
  private readonly transporte;

  constructor(
    config: { host: string; puerto: number; usuario?: string; contrasena?: string },
    private readonly remitente: string,
  ) {
    this.transporte = nodemailer.createTransport({
      host: config.host,
      port: config.puerto,
      secure: config.puerto === 465,
      auth: config.usuario ? { user: config.usuario, pass: config.contrasena } : undefined,
    });
  }

  async enviar(mensaje: Mensaje): Promise<void> {
    await this.transporte.sendMail({
      from: this.remitente,
      to: mensaje.para,
      subject: mensaje.asunto,
      text: textoPlano(mensaje),
      // RF-070 / RFC 8058: el botón "Cancelar suscripción" del programa de correo da de baja con un POST.
      headers: mensaje.bajaUrl ? { 'List-Unsubscribe': `<${mensaje.bajaUrl}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } : undefined,
    });
  }
}

/** "LectoAventura <hola@ejemplo.pe>" → nombre y correo del remitente; "hola@ejemplo.pe" → solo el correo. */
export function partesRemitente(remitente: string): { name?: string; email: string } {
  const m = /^\s*"?([^"<]*?)"?\s*<([^<>\s]+@[^<>\s]+)>\s*$/.exec(remitente);
  if (!m) return { email: remitente.trim() };
  const [, nombre = '', email = ''] = m;
  return nombre ? { name: nombre, email } : { email };
}

/**
 * Adaptador: la API HTTPS de Brevo (se activa con BREVO_API_KEY). Para plataformas que bloquean el correo por SMTP,
 * como Railway en sus planes gratuito y de prueba. Envía el mismo mensaje que por SMTP, con la baja con un clic.
 */
export class BrevoApiCorreoService implements CorreoService {
  static readonly URL = 'https://api.brevo.com/v3/smtp/email';

  constructor(
    private readonly clave: string,
    private readonly remitente: string,
    private readonly http: typeof fetch = fetch,
  ) {}

  async enviar(mensaje: Mensaje): Promise<void> {
    const respuesta = await this.http(BrevoApiCorreoService.URL, {
      method: 'POST',
      headers: { 'api-key': this.clave, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        sender: partesRemitente(this.remitente),
        to: [{ email: mensaje.para }],
        subject: mensaje.asunto,
        textContent: textoPlano(mensaje),
        headers: mensaje.bajaUrl ? { 'List-Unsubscribe': `<${mensaje.bajaUrl}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } : undefined,
      }),
      signal: AbortSignal.timeout(15_000),
    });
    // RNF-031: el error no lleva la clave ni el destinatario.
    if (!respuesta.ok) throw new Error(`Brevo no aceptó el correo (HTTP ${respuesta.status})`);
  }
}

export interface CorreoDesarrollo extends Mensaje {
  enviadoEn: string;
}

/**
 * Adaptador de desarrollo: no envía nada; registra el correo en consola y lo guarda en una
 * bandeja en memoria que la web muestra en /dev/correos. Nunca se usa en producción.
 */
export class ConsolaCorreoService implements CorreoService {
  private readonly logger = new Logger('Correo (desarrollo)');
  private readonly bandeja: CorreoDesarrollo[] = [];

  async enviar(mensaje: Mensaje): Promise<void> {
    this.bandeja.unshift({ ...mensaje, enviadoEn: new Date().toISOString() });
    this.bandeja.splice(50);
    // RNF-031: el enlace lleva un token de un solo uso; nunca se escribe en el log.
    this.logger.log(`Correo retenido en la bandeja de desarrollo: «${mensaje.asunto}» para ${enmascarar(mensaje.para)}`);
  }

  correos(): CorreoDesarrollo[] {
    return [...this.bandeja];
  }
}
