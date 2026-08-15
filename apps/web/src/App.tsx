import { useEffect, useState } from 'react';
import { PowerSyncContext } from '@powersync/react';
import { useSesion } from './roles/SesionContexto';
import { PantallaLogin } from './roles/PantallaLogin';
import { EncabezadoApp, type Vista } from './componentes/EncabezadoApp';
import { PantallaApartados } from './modulos/apartados/PantallaApartados';
import { PantallaPedidos } from './modulos/pedidos-proveedor/PantallaPedidos';
import { PantallaPos } from './modulos/pos/PantallaPos';
import { PantallaReportes } from './modulos/reportes/PantallaReportes';
import { PantallaTareas } from './modulos/tareas/PantallaTareas';
import { powersync } from './sync/powersync';

function App() {
  const { sesion, cargando } = useSesion();
  const [vista, setVista] = useState<Vista>('pos');

  // Si el dispositivo se comparte entre cajeros durante el turno (no se
  // borra la SQLite local al cerrar sesión, ver SesionContexto.tsx), sin
  // esto la siguiente persona que loguea hereda la pantalla en la que se
  // quedó la anterior — incluida "Reportes", que es solo de la jefa.
  useEffect(() => {
    setVista('pos');
  }, [sesion?.user.id]);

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
      <div className="flex min-h-dvh flex-col bg-slate-50 dark:bg-slate-900">
        <EncabezadoApp vista={vista} onCambiarVista={setVista} />
        {vista === 'pos' && <PantallaPos />}
        {vista === 'apartados' && <PantallaApartados />}
        {vista === 'pedidos' && <PantallaPedidos />}
        {vista === 'tareas' && <PantallaTareas />}
        {vista === 'reportes' && <PantallaReportes />}
      </div>
    </PowerSyncContext.Provider>
  );
}

export default App;
