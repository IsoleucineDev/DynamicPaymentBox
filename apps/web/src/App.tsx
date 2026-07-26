import { useState } from 'react';
import { PowerSyncContext } from '@powersync/react';
import { useSesion } from './roles/SesionContexto';
import { PantallaLogin } from './roles/PantallaLogin';
import { EncabezadoApp, type Vista } from './componentes/EncabezadoApp';
import { PantallaApartados } from './modulos/apartados/PantallaApartados';
import { PantallaPedidos } from './modulos/pedidos-proveedor/PantallaPedidos';
import { PantallaPos } from './modulos/pos/PantallaPos';
import { powersync } from './sync/powersync';

function App() {
  const { sesion, cargando } = useSesion();
  const [vista, setVista] = useState<Vista>('pos');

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
      <div className="flex h-screen flex-col bg-slate-50 dark:bg-slate-900">
        <EncabezadoApp vista={vista} onCambiarVista={setVista} />
        {vista === 'pos' && <PantallaPos />}
        {vista === 'apartados' && <PantallaApartados />}
        {vista === 'pedidos' && <PantallaPedidos />}
      </div>
    </PowerSyncContext.Provider>
  );
}

export default App;
