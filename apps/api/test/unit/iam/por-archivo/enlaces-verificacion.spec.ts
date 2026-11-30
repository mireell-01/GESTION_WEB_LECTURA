import { describe, expect, it } from 'vitest';

import {
  enviarEnlaceVerificacion,
  ESPERA_REENVIO_SEG,
  MAX_ENLACES_POR_HORA,
} from '../../../../src/modules/iam/application/services/enlaces-verificacion';
import { crearEntorno } from '../dobles';

/**
 * Nivel 1 — enlaces-verificacion.ts (RF-002): genera un enlace de un solo uso, guarda solo su huella y envía el correo.
 */
describe('[IAM][Core][Fast] Enlace de verificación de correo (RF-002)', () => {
  it('límites anti-abuso: 60 s entre reenvíos y 5 enlaces por hora', () => {
    expect([ESPERA_REENVIO_SEG, MAX_ENLACES_POR_HORA]).toEqual([60, 5]);
  });

  it('guarda la huella del código y envía el enlace con el código real', async () => {
    const e = crearEntorno();
    await enviarEnlaceVerificacion(
      { verificaciones: e.verificaciones, tokens: e.tokens, correo: e.correo, urlWeb: 'https://lecto.test', generarId: e.generarId },
      { id: 'c-1', nombre: 'Rosa', email: 'rosa@lectoaventura.test' },
      e.reloj.ahora(),
    );
    const [verificacion] = [...e.verificaciones.filas.values()];
    const [correo] = e.correo.enviados;
    const codigo = new URL(correo!.enlace as string).searchParams.get('codigo');

    expect(verificacion!.tipo).toBe('CORREO');
    expect(verificacion!.cuentaId).toBe('c-1');
    expect(verificacion!.codigo.value).toBe(`huella(${codigo})`);
    expect(correo).toMatchObject({ para: 'rosa@lectoaventura.test', asunto: 'Confirma tu correo en LectoAventura' });
    expect(correo!.enlace).toMatch(/^https:\/\/lecto\.test\/verificar\?codigo=/);
    expect(correo!.texto).toMatch(/Hola, Rosa\..*24 horas.*una vez/);
  });
});
