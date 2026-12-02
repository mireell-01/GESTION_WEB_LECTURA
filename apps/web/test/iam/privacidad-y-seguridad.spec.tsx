import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { PoliticaPrivacidad, VERSION_POLITICA } from '@/features/iam/PoliticaPrivacidad';

import configuracion from '../../next.config.mjs';

/** El HTML como texto corrido (sin etiquetas ni los separadores <!-- --> de React). */
function texto(html: string): string {
  return html
    .replace(/<!-- -->/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ');
}

describe('Política de privacidad (Ley N.º 29733)', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('tiene la misma versión que el consentimiento que guarda la API', () => {
    const consentimiento = readFileSync(
      fileURLToPath(new URL('../../../api/src/modules/iam/domain/entities/consentimiento.ts', import.meta.url)),
      'utf8',
    );
    expect(consentimiento).toContain(`VERSION_POLITICA_VIGENTE = '${VERSION_POLITICA}'`);
  });

  it('explica en palabras sencillas qué se guarda, para qué, quién lo ve, los derechos y las cookies', () => {
    const html = renderToStaticMarkup(<PoliticaPrivacidad />);
    const t = texto(html);
    expect(html).toContain('<h1');
    for (const titulo of ['¿Quién cuida los datos?', '¿Qué datos guardamos?', '¿Para qué los usamos?', '¿Quién puede verlos?', 'Tus derechos', 'Tu autorización', '¿Cómo los protegemos?', 'Cookies y memoria del dispositivo']) {
      expect(t).toContain(titulo);
    }
    // Lo mínimo de los niños, y lo que nunca se pide.
    expect(t).toContain('un alias (un apodo, sin apellidos), mes y año de nacimiento');
    expect(t).toContain('Nunca pedimos apellidos, documento de identidad, fotos, correo ni dirección');
    // Plazos reales: el asistente 30 días y la auditoría 2 años.
    expect(t).toContain('se guardan 30 días');
    expect(t).toContain('Se guarda 2 años');
    // Derechos ARCO con los botones que existen en el panel de la familia.
    expect(t).toContain('Ley N.º 29733');
    for (const boton of ['«Descargar datos»', '«Editar»', '«Eliminar»']) expect(t).toContain(boton);
    expect(t).toContain('Autoridad Nacional de Protección de Datos Personales');
    // Sinceros con el dictado: la voz la procesa el navegador.
    expect(t).toContain('LectoAventura no recibe ni guarda la voz');
    expect(t).toContain('No usamos cookies de publicidad ni de seguimiento');
    expect(t).not.toMatch(/undefined|null/);
  });

  it('sin configurar, no muestra huecos; con el responsable y el correo configurados, los muestra', async () => {
    expect(texto(renderToStaticMarkup(<PoliticaPrivacidad />))).toContain('El equipo de LectoAventura es responsable');

    vi.stubEnv('NEXT_PUBLIC_RESPONSABLE_DATOS', 'I.E. N.º 38001 de Huamanga');
    vi.stubEnv('NEXT_PUBLIC_CORREO_PRIVACIDAD', 'privacidad@ejemplo.pe');
    vi.resetModules();
    const { PoliticaPrivacidad: Configurada } = await import('@/features/iam/PoliticaPrivacidad');
    const html = renderToStaticMarkup(<Configurada />);
    expect(texto(html)).toContain('I.E. N.º 38001 de Huamanga es responsable');
    expect(html).toContain('href="mailto:privacidad@ejemplo.pe"');
  });
});

describe('Cabeceras de seguridad de la web (next.config.mjs)', () => {
  async function cabeceras() {
    const reglas = (await configuracion.headers?.()) ?? [];
    expect(reglas).toHaveLength(1);
    const regla = reglas[0];
    if (!regla) throw new Error('next.config.mjs no define cabeceras');
    return { fuente: regla.source, valores: Object.fromEntries(regla.headers.map((h) => [h.key, h.value])) };
  }

  it('se aplican a todas las páginas, pero no a /api (la API trae las suyas)', async () => {
    const { fuente } = await cabeceras();
    const coincide = (ruta: string) => new RegExp(`^/${fuente.slice(1)}$`).test(ruta);
    expect(coincide('/')).toBe(true);
    expect(coincide('/estudiante/lectura/123')).toBe(true);
    expect(coincide('/privacidad')).toBe(true);
    expect(coincide('/api/v1/salud')).toBe(false);
  });

  it('solo carga lo propio, no se deja meter en marcos y solo la app puede usar el micrófono', async () => {
    const { valores } = await cabeceras();
    const csp = valores['Content-Security-Policy'];
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("connect-src 'self'");
    expect(csp).not.toMatch(/https?:\/\//);
    expect(valores['X-Frame-Options']).toBe('DENY');
    expect(valores['X-Content-Type-Options']).toBe('nosniff');
    expect(valores['Permissions-Policy']).toContain('microphone=(self)');
    expect(valores['Permissions-Policy']).toContain('camera=()');
    expect(configuracion.poweredByHeader).toBe(false);
  });
});
