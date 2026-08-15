import { useStatus } from '@powersync/react';
import { useSesion } from '../roles/SesionContexto';
import { useRolActual } from '../roles/useRolActual';

const ETIQUETA_ROL: Record<string, string> = { cajero: 'Cajero', jefa: 'Jefa' };

export type Vista = 'pos' | 'apartados' | 'pedidos' | 'tareas' | 'reportes';

const PESTANAS_BASE: { valor: Vista; etiqueta: string }[] = [
  { valor: 'pos', etiqueta: 'Vender' },
  { valor: 'apartados', etiqueta: 'Apartados' },
  { valor: 'pedidos', etiqueta: 'Pedidos' },
  { valor: 'tareas', etiqueta: 'Tareas' },
];

interface Props {
  vista: Vista;
  onCambiarVista: (vista: Vista) => void;
}

export function EncabezadoApp({ vista, onCambiarVista }: Props) {
  const { sesion, cerrarSesion } = useSesion();
  const status = useStatus();
  const { usuario: usuarioActual } = useRolActual(sesion?.user.id ?? '');

  const pestanas =
    usuarioActual?.rol === 'jefa'
      ? [...PESTANAS_BASE, { valor: 'reportes' as const, etiqueta: 'Reportes' }]
      : PESTANAS_BASE;

  return (
    <header className="flex flex-col gap-3 border-b border-slate-200 bg-white px-3 py-3 sm:px-4 dark:border-slate-700 dark:bg-slate-800">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h1 className="font-semibold text-slate-900 dark:text-slate-50">Sistema de Cobro</h1>
          <span
            className={`h-2 w-2 rounded-full ${status.connected ? 'bg-emerald-500' : 'bg-slate-400'}`}
            title={status.connected ? 'Conectado' : 'Sin conexión — se sincroniza al reconectar'}
          />
        </div>
      </div>
      <nav className="flex gap-1 overflow-x-auto pb-1">
        {pestanas.map(({ valor, etiqueta }) => (
          <button
            key={valor}
            type="button"
            onClick={() => onCambiarVista(valor)}
            className={`whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium transition ${
              vista === valor
                ? 'bg-marca text-white'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700'
            }`}
          >
            {etiqueta}
          </button>
        ))}
      </nav>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-600 dark:text-slate-300">
        <span className="truncate">
          {sesion?.user.email}
          {usuarioActual && ` · ${ETIQUETA_ROL[usuarioActual.rol] ?? usuarioActual.rol}`}
        </span>
        <button
          type="button"
          onClick={() => void cerrarSesion()}
          className="rounded-md border border-slate-300 px-3 py-1.5 hover:bg-slate-100 dark:border-slate-600 dark:hover:bg-slate-700"
        >
          Cerrar sesión
        </button>
      </div>
    </header>
  );
}
