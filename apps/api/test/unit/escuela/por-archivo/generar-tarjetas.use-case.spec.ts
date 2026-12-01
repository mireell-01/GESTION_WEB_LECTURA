import { describe, expect, it } from 'vitest';

import { GenerarTarjetasUseCase } from '../../../../src/modules/escuela/application/use-cases/generar-tarjetas.use-case';
import { AulaArchivadaError } from '../../../../src/modules/escuela/domain/errors/errores-escuela';
import { EVENTOS_ESCUELA } from '../../../../src/modules/escuela/domain/events/eventos-escuela';
import { aulaDe, crearEntornoEscuela, estudianteEn } from '../dobles';

/**
 * Nivel 1 — generar-tarjetas.use-case.ts (RF-016): cada descarga crea un PIN nuevo por niño (el anterior deja de
 * servir) y arma el PDF. Doble espía del generador de PDF.
 */
async function preparar(nombreAula = '3.° B «Mágicos»') {
  const e = crearEntornoEscuela();
  const aula = await aulaDe(e, 'doc', { nombre: nombreAula });
  const zoe = await estudianteEn(e, aula, 'Zoe', 'panda');
  const ana = await estudianteEn(e, aula, 'Ana', 'zorro');
  const caso = new GenerarTarjetasUseCase(e.aulas, e.matriculas, e.identidad, e.tarjetas, e.bus, e.aleatorio, e.reloj.ahora);
  return { e, aula, zoe, ana, caso };
}

describe('[Escuela][Core][Fast] GenerarTarjetas (RF-016)', () => {
  it('cambia el PIN de cada niño elegido y arma las tarjetas en orden alfabético', async () => {
    const { e, aula, zoe, ana, caso } = await preparar();
    const r = await caso.ejecutar({ docenteId: 'doc', aulaId: aula.id, estudianteIds: [zoe, ana, zoe] });
    expect(r.cantidad).toBe(2);
    const [hoja] = e.tarjetas.hojas;
    expect(hoja!.tarjetas.map((t) => t.alias)).toEqual(['Ana', 'Zoe']);
    for (const t of hoja!.tarjetas) {
      expect(t.pin).toMatch(/^\d{4}$/);
      expect(e.identidad.perfiles.get(t.estudianteId)!.pin).toBe(t.pin);
    }
    expect(e.bus.publicados[0]).toMatchObject({ nombreEvento: EVENTOS_ESCUELA.TARJETAS_GENERADAS, datos: { cantidad: 2 } });
  });

  it('el archivo se llama como el aula, sin tildes ni símbolos', async () => {
    const { aula, ana, caso } = await preparar();
    expect((await caso.ejecutar({ docenteId: 'doc', aulaId: aula.id, estudianteIds: [ana] })).nombreArchivo).toBe('tarjetas-3-b-magicos.pdf');
  });

  it('si el nombre queda vacío tras limpiarlo, se llama "tarjetas-aula.pdf"', async () => {
    const { aula, ana, caso } = await preparar('¡¡!!');
    expect((await caso.ejecutar({ docenteId: 'doc', aulaId: aula.id, estudianteIds: [ana] })).nombreArchivo).toBe('tarjetas-aula.pdf');
  });

  it('ignora a quien no está matriculado; sin nadie válido, pide elegir', async () => {
    const { aula, caso } = await preparar();
    await expect(caso.ejecutar({ docenteId: 'doc', aulaId: aula.id, estudianteIds: ['intruso'] })).rejects.toThrow('Elige al menos un estudiante del aula');
    await expect(caso.ejecutar({ docenteId: 'doc', aulaId: aula.id, estudianteIds: [] })).rejects.toThrow('Elige al menos un estudiante');
  });

  it('en un aula archivada no se generan tarjetas', async () => {
    const { e, aula, ana, caso } = await preparar();
    aula.archivar(e.reloj.ahora());
    await expect(caso.ejecutar({ docenteId: 'doc', aulaId: aula.id, estudianteIds: [ana] })).rejects.toBeInstanceOf(AulaArchivadaError);
  });
});
