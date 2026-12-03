import { beforeEach, describe, expect, it } from 'vitest';

import { NoEncontradoError } from '../../../../src/modules/shared-kernel/public-api';
import { crearEntornoProgreso, EntornoProgreso } from '../dobles';

/**
 * Nivel 1 — recomendaciones.use-case.ts con dobles (RF-055, RN-20): entre 1 y 3 lecturas para seguir (lo asignado
 * primero, la misión en curso y la habilidad más débil), guardadas como vigentes solo cuando cambian.
 */
const NINO = 'nino-9';
const TRES = { LIT: 3, INF: 3, VOC: 3, CRI: 3, ARG: 3 };

describe('[Progreso][Core][Fast] RecomendacionesUseCase: qué leer después', () => {
  let e: EntornoProgreso;

  beforeEach(() => {
    e = crearEntornoProgreso();
    e.identidad.rangos.set(NINO, 'R2');
  });
  describe('Recomendaciones (RF-055, RN-20)', () => {
    beforeEach(async () => {
      await e.perfil.alDiagnostico({ estudianteId: NINO, diagnosticoId: 'd-1', maestrias: { LIT: 70, INF: 30, VOC: 60, CRI: 50, ARG: 50 }, items: TRES });
      e.fichas.publicar('inf-2', { habilidades: ['INF'], nivelDificultad: 2 });
      e.fichas.publicar('inf-5', { habilidades: ['INF'], nivelDificultad: 5 });
      e.fichas.publicar('lit-2', { habilidades: ['LIT'], nivelDificultad: 2 });
      e.fichas.publicar('de-mision', { habilidades: ['LIT'], nivelDificultad: 2 });
      e.fichas.publicar('r3', { rangoEdad: 'R3', habilidades: ['ARG'], nivelDificultad: 3 });
    });

    it('asignación, misión en curso y habilidad más débil, con sus títulos; se guardan como vigentes', async () => {
      e.asignaciones.lista.push({ estudianteId: NINO, asignacionId: 'a-1', tipo: 'LECTURA', contenidoId: 'r3', titulo: 'Lectura r3' });
      e.mision.porEstudiante.set(NINO, { misionId: 'm-1', mision: 'Pistas del bosque', lecturaId: 'de-mision', enCurso: true });
      e.avance.marcar(NINO, 'de-mision', 'EN_CURSO');
      const r = await e.recomendaciones.recomendaciones(NINO);
      expect(r).toEqual([
        { tipo: 'ASIGNACION_DOCENTE', prioridad: 1, lectura: { id: 'r3', titulo: 'Lectura r3', nivelDificultad: 3 }, habilidad: null, mision: null, asignacionId: 'a-1', enCurso: false },
        { tipo: 'LECTURA_MISION', prioridad: 2, lectura: { id: 'de-mision', titulo: 'Lectura de-mision', nivelDificultad: 2 }, habilidad: null, mision: { id: 'm-1', titulo: 'Pistas del bosque' }, asignacionId: null, enCurso: true },
        { tipo: 'LECTURA_HABILIDAD_DEBIL', prioridad: 3, lectura: { id: 'inf-2', titulo: 'Lectura inf-2', nivelDificultad: 2 }, habilidad: 'INF', mision: null, asignacionId: null, enCurso: false },
      ]);
      expect(await e.recomendacionesRepo.vigentes(NINO)).toHaveLength(3);
      await e.recomendaciones.recomendaciones(NINO);
      expect(e.recomendacionesRepo.reemplazos).toBe(1); // iguales: no se reescriben
    });

    it('al terminar la recomendada, la siguiente vez cambia (y se reemplazan las vigentes)', async () => {
      expect((await e.recomendaciones.recomendaciones(NINO)).map((x) => x.lectura?.id)).toEqual(['inf-2']);
      e.avance.marcar(NINO, 'inf-2', 'FINALIZADA');
      expect((await e.recomendaciones.recomendaciones(NINO)).map((x) => x.lectura?.id)).toEqual(['inf-5']);
      expect(e.recomendacionesRepo.reemplazos).toBe(2);
      expect(e.recomendacionesRepo.guardadas.filter((g) => g.vigente)).toHaveLength(1);
    });

    it('sin nada pendiente de su habilidad débil, refuerzo; sin lecturas de su edad, ninguna; estudiante inexistente, 404', async () => {
      for (const id of ['inf-2', 'inf-5']) e.avance.marcar(NINO, id, 'FINALIZADA');
      expect(await e.recomendaciones.recomendaciones(NINO)).toEqual([expect.objectContaining({ tipo: 'REFUERZO', lectura: expect.objectContaining({ id: 'lit-2' }) })]);
      e.fichas.lista.length = 0;
      expect(await e.recomendaciones.recomendaciones(NINO)).toEqual([]);
      await expect(e.recomendaciones.recomendaciones('nadie')).rejects.toBeInstanceOf(NoEncontradoError);
    });

    it('una asignación cuya lectura ya no está publicada no se muestra', async () => {
      e.asignaciones.lista.push({ estudianteId: NINO, asignacionId: 'a-1', tipo: 'LECTURA', contenidoId: 'archivada', titulo: 'Archivada' });
      expect((await e.recomendaciones.recomendaciones(NINO)).map((x) => x.tipo)).toEqual(['LECTURA_HABILIDAD_DEBIL']);
    });
  });
});
