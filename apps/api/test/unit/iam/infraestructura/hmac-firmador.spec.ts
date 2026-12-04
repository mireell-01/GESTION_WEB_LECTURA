import { describe, expect, it } from 'vitest';

import { HmacFirmador } from '../../../../src/modules/iam/infrastructure/crypto/hmac-firmador';

/** Nivel 1 — hmac-firmador.ts: firma HMAC-SHA256 de los enlaces de descarga (RF-012), con clave por propósito. */
const SECRETO = 'secreto-de-pruebas-unitarias-con-mas-de-32-caracteres';

describe('[IAM][Core][Fast] HmacFirmador (RF-012, enlaces firmados)', () => {
  const firmador = new HmacFirmador(SECRETO, 'exportaciones');

  it('verifica su propia firma y rechaza cualquier cambio en el texto o la firma', () => {
    const firma = firmador.firmar('exp-1.pdf.1760000000000');
    expect(firmador.verificar('exp-1.pdf.1760000000000', firma)).toBe(true);
    expect(firmador.verificar('exp-1.json.1760000000000', firma)).toBe(false);
    expect(firmador.verificar('exp-1.pdf.1760000000000', `${firma}x`)).toBe(false);
    expect(firmador.verificar('exp-1.pdf.1760000000000', '')).toBe(false);
  });

  it('la clave depende del propósito: una firma de exportación no sirve para otro uso', () => {
    const otro = new HmacFirmador(SECRETO, 'otro-proposito');
    expect(otro.verificar('exp-1.pdf.1', firmador.firmar('exp-1.pdf.1'))).toBe(false);
  });
});
