import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';

// sync/powersync.ts instancia un PowerSyncDatabase real al importarse (abre
// un worker con SQLite compilado a WASM) — cualquier cadena de imports que
// llegue ahí (ej. un componente que usa SesionContexto, aunque el test lo
// mockee a él y no a esto) revienta en jsdom porque no existe `Worker`. Se
// mockea acá una sola vez para que ningún test tenga que acordarse de esto.
vi.mock('./sync/powersync', () => ({
  powersync: {},
  conectarSync: vi.fn(),
}));

// Sin `test.globals` en vite.config.ts, la limpieza automática de RTL entre
// tests no se activa sola — sin esto, el DOM de un test queda montado para
// el siguiente y las consultas de la librería de testing empiezan a
// encontrar elementos duplicados.
afterEach(() => {
  cleanup();
});
