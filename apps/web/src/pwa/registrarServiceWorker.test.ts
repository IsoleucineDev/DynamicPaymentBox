import { describe, expect, it, vi } from 'vitest';
import { registrarServiceWorkerEnProduccion } from './registrarServiceWorker';

describe('registrarServiceWorkerEnProduccion', () => {
  it('no registra el service worker fuera de producción', () => {
    const registrar = vi.fn();

    const registrado = registrarServiceWorkerEnProduccion(false, registrar);

    expect(registrado).toBe(false);
    expect(registrar).not.toHaveBeenCalled();
  });

  it('registra el service worker en producción', () => {
    const registrar = vi.fn();

    const registrado = registrarServiceWorkerEnProduccion(true, registrar);

    expect(registrado).toBe(true);
    expect(registrar).toHaveBeenCalledWith({ immediate: true });
  });
});
