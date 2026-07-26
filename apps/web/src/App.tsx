import { PowerSyncContext } from '@powersync/react';
import { useSesion } from './roles/SesionContexto';
import { PantallaLogin } from './roles/PantallaLogin';
import { PantallaPos } from './modulos/pos/PantallaPos';
import { powersync } from './sync/powersync';

function App() {
  const { sesion, cargando } = useSesion();

  if (cargando) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-900">
        <p className="text-sm text-slate-500 dark:text-slate-400">Cargando…</p>
      </main>
    );
  }

  if (!sesion) {
    return <PantallaLogin />;
  }

  return (
    <PowerSyncContext.Provider value={powersync}>
      <PantallaPos />
    </PowerSyncContext.Provider>
  );
}

export default App;
