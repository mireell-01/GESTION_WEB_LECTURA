import { afterEach, describe, expect, it, vi } from 'vitest';

import { guardarTokenDispositivo, leerNombreDispositivo, leerTokenDispositivo, olvidarDispositivo } from '@/shared/auth/dispositivo';

/**
 * Nivel 1 — dispositivo.ts (RN-04, CR-01): la tablet activada por un adulto recuerda su token en el almacenamiento
 * local. Doble: un localStorage en memoria (Fake) y otro que falla como en la navegación privada (Stub).
 */
function almacenEnMemoria() {
  const datos = new Map<string, string>();
  const almacen = {
    getItem: (k: string) => datos.get(k) ?? null,
    setItem: (k: string, v: string) => void datos.set(k, v),
    removeItem: (k: string) => void datos.delete(k),
  };
  vi.stubGlobal('localStorage', almacen);
  return datos;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('[IAM][Core][Fast] La tablet activada por un adulto (RN-04, CR-01)', () => {
  it('sin activar: no hay token ni nombre', () => {
    almacenEnMemoria();
    expect(leerTokenDispositivo()).toBeNull();
    expect(leerNombreDispositivo()).toBeNull();
  });

  it('al activarla guarda el token y para quién quedó', () => {
    const datos = almacenEnMemoria();
    guardarTokenDispositivo('tok-aula', '4.º A · I.E. de prueba');
    expect(leerTokenDispositivo()).toBe('tok-aula');
    expect(leerNombreDispositivo()).toBe('4.º A · I.E. de prueba');
    expect([...datos.keys()]).toEqual(['lectoaventura.dispositivo', 'lectoaventura.dispositivo.nombre']);
  });

  it('activarla de nuevo sin nombre borra el nombre anterior (no muestra un grupo que ya no es)', () => {
    almacenEnMemoria();
    guardarTokenDispositivo('tok-aula', '4.º A');
    guardarTokenDispositivo('tok-familia');
    expect(leerTokenDispositivo()).toBe('tok-familia');
    expect(leerNombreDispositivo()).toBeNull();
  });

  it('olvidarla borra el token y el nombre', () => {
    const datos = almacenEnMemoria();
    guardarTokenDispositivo('tok-aula', '4.º A');
    olvidarDispositivo();
    expect(datos.size).toBe(0);
    expect(leerTokenDispositivo()).toBeNull();
  });

  it('en navegación privada (sin almacenamiento) no se rompe: la tablet simplemente no queda activada', () => {
    const falla = () => {
      throw new DOMException('bloqueado', 'SecurityError');
    };
    vi.stubGlobal('localStorage', { getItem: falla, setItem: falla, removeItem: falla });
    expect(() => guardarTokenDispositivo('tok', 'x')).not.toThrow();
    expect(() => olvidarDispositivo()).not.toThrow();
    expect(leerTokenDispositivo()).toBeNull();
    expect(leerNombreDispositivo()).toBeNull();
  });
});
