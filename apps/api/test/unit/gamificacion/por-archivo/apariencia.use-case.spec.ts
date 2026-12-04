import { describe, expect, it } from 'vitest';

import { puestasDe } from '../../../../src/modules/gamificacion/application/use-cases/apariencia.use-case';
import { RecompensaNoEsTuyaError } from '../../../../src/modules/gamificacion/domain/errors/errores-gamificacion';
import { NoEncontradoError } from '../../../../src/modules/shared-kernel/public-api';
import { crearEntornoGamificacion, RECOMPENSAS } from '../dobles';

/** Nivel 1 — apariencia.use-case.ts (RF-062): ver, ponerse y quitarse lo canjeado; el avatar con su accesorio. */
const NINO = 'nino-1';

function preparar() {
  const e = crearEntornoGamificacion();
  e.identidad.perfiles.set(NINO, { alias: 'Puma', avatar: 'panda', rangoEdad: 'R2' });
  e.repo.canjes.push({ estudianteId: NINO, recompensaId: 'r-lupa', monedas: 5 });
  return e;
}

describe('[Gamificacion][Menor][Fast] Apariencia del niño (RF-062)', () => {
  it('los códigos de lo puesto; una recompensa retirada del catálogo ya no se muestra', () => {
    expect(puestasDe({ accesorioId: 'r-lupa', personajeId: 'r-llama' }, RECOMPENSAS)).toEqual({ accesorio: 'LUPA', personaje: 'LLAMA' });
    expect(puestasDe({ accesorioId: 'r-retirada', personajeId: null }, RECOMPENSAS)).toEqual({ accesorio: null, personaje: null });
  });

  it('ver: su avatar sin nada puesto; un niño que no existe o está inactivo, 404', async () => {
    const e = preparar();
    expect(await e.apariencia.ver(NINO)).toEqual({ avatar: 'panda', accesorio: null, personaje: null });
    await expect(e.apariencia.ver('otro')).rejects.toBeInstanceOf(NoEncontradoError);
  });

  it('se pone lo canjeado y lo luce; lo que no canjeó, no; una recompensa inexistente, 404', async () => {
    const e = preparar();
    expect(await e.apariencia.ponerse(NINO, 'r-lupa')).toEqual({ avatar: 'panda', accesorio: 'LUPA', personaje: null });
    await expect(e.apariencia.ponerse(NINO, 'r-llama')).rejects.toBeInstanceOf(RecompensaNoEsTuyaError);
    await expect(e.apariencia.ponerse(NINO, 'r-no-existe')).rejects.toBeInstanceOf(NoEncontradoError);
    expect(await e.repo.apariencia(NINO)).toEqual({ accesorioId: 'r-lupa', personajeId: null });
  });

  it('quitarse deja de lucirlo; quitarse algo que no tenía puesto no cambia nada', async () => {
    const e = preparar();
    await e.apariencia.ponerse(NINO, 'r-lupa');
    expect(await e.apariencia.quitarse(NINO, 'r-llama')).toEqual({ avatar: 'panda', accesorio: 'LUPA', personaje: null });
    expect(await e.apariencia.quitarse(NINO, 'r-lupa')).toEqual({ avatar: 'panda', accesorio: null, personaje: null });
  });
});
