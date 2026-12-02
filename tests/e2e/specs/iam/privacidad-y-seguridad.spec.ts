import { expect, Page, test as base } from '@playwright/test';

import { abrirAula, docenteConAula, PIN_PRUEBA, tabletDelAulaActivada } from '../../support/escuela';
import { escribirPin, esperarAreaEstudiante, ipSimulada } from '../../support/iam';

/** Cada prueba es un dispositivo distinto (IP simulada): así el límite de ingresos por IP (RNF-019) no las mezcla. */
const test = base.extend({
  extraHTTPHeaders: async ({}, use) => {
    await use({ 'X-Forwarded-For': ipSimulada() });
  },
});

/** Anota todo lo que la política de contenido de la web bloquee en el navegador. */
function vigilarBloqueos(page: Page): string[] {
  const bloqueos: string[] = [];
  page.on('console', (mensaje) => {
    if (/Content Security Policy|Refused to/i.test(mensaje.text())) bloqueos.push(mensaje.text());
  });
  return bloqueos;
}

async function irA(page: Page, seccion: string, ruta: RegExp) {
  await page.getByRole('navigation', { name: 'Secciones' }).getByRole('link', { name: seccion }).click();
  await page.waitForURL(ruta);
  await page.waitForLoadState('networkidle');
}

/**
 * Nivel 3 — Lo necesario para salir a internet: la política de privacidad (Ley N.º 29733) al alcance de las familias,
 * las cabeceras de seguridad en cada página, el pulso de la API y que la política de contenido no rompa nada.
 */
test.describe('[IAM][Core][Slow] Privacidad y seguridad de la web', () => {
  test.setTimeout(120_000);

  test('la política de privacidad se abre desde el registro en otra pestaña, sin perder lo escrito', async ({ page, context }) => {
    await page.goto('/registro');
    await page.getByLabel('Nombre y apellido').fill('Rosa Prueba');
    const [politica] = await Promise.all([context.waitForEvent('page'), page.getByRole('link', { name: 'política de privacidad' }).click()]);
    await expect(politica.getByRole('heading', { level: 1, name: 'Política de privacidad' })).toBeVisible();
    await expect(politica.getByRole('heading', { name: /Tus derechos/ })).toBeVisible();
    await expect(politica.getByText('Nunca pedimos apellidos, documento de identidad, fotos, correo ni dirección.', { exact: false })).toBeVisible();
    await expect(page.getByLabel('Nombre y apellido')).toHaveValue('Rosa Prueba');
  });

  test('cada página llega con sus cabeceras de seguridad y el pulso de la API responde', async ({ request }) => {
    for (const ruta of ['/', '/privacidad', '/ingresar/estudiante']) {
      const r = await request.get(ruta);
      const cabeceras = r.headers();
      expect(cabeceras['content-security-policy'], ruta).toContain("frame-ancestors 'none'");
      expect(cabeceras['x-frame-options'], ruta).toBe('DENY');
      expect(cabeceras['x-content-type-options'], ruta).toBe('nosniff');
      expect(cabeceras['x-powered-by'], ruta).toBeUndefined();
    }
    const salud = await request.get('/api/v1/salud');
    expect(salud.status()).toBe(200);
    expect(await salud.json()).toEqual({ estado: 'ok', baseDeDatos: 'ok' });
  });

  test('el niño entra con su PIN y recorre su área sin que la política de contenido bloquee nada', async ({ page, request }) => {
    const bloqueos = vigilarBloqueos(page);
    const aula = await docenteConAula(request, [{ alias: 'Mateo', avatar: 'leon' }]);
    await tabletDelAulaActivada(page, request, aula);
    await page.goto('/');
    await page.getByRole('button', { name: 'Mateo' }).click();
    await escribirPin(page, PIN_PRUEBA);
    await esperarAreaEstudiante(page, 'Mateo');
    await page.waitForLoadState('networkidle');
    await irA(page, 'Biblioteca', /\/estudiante\/biblioteca/);
    await irA(page, 'Mundos', /\/estudiante\/mundos/);
    await irA(page, 'Progreso', /\/estudiante\/progreso/);
    await irA(page, 'Pasaporte', /\/estudiante\/pasaporte/);
    expect(bloqueos).toEqual([]);
  });

  test('la docente abre su aula sin que la política de contenido bloquee nada', async ({ page, request }) => {
    const bloqueos = vigilarBloqueos(page);
    const aula = await docenteConAula(request, [{ alias: 'Lucía', avatar: 'koala' }]);
    await abrirAula(page, aula);
    await page.waitForLoadState('networkidle');
    expect(bloqueos).toEqual([]);
  });
});
