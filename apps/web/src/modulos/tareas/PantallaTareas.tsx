import { useState } from 'react';
import { usePowerSync } from '@powersync/react';
import { useSesion } from '../../roles/SesionContexto';
import { useRolActual } from '../../roles/useRolActual';
import { completarTareaLocal } from '../../sync/escrituraLocal';
import { useProductosConSaldo } from '../pos/useProductosConSaldo';
import { FormularioTarea } from './FormularioTarea';
import { useTareas } from './useTareas';
import { useUsuarios } from './useUsuarios';

const ETIQUETA_TIPO: Record<string, string> = { operativa: 'Operativa', inventario: 'Inventario' };

export function PantallaTareas() {
  const db = usePowerSync();
  const { sesion } = useSesion();
  const { usuario: usuarioActual } = useRolActual(sesion?.user.id ?? '');
  const { tareas, cargando } = useTareas();
  const { usuarios } = useUsuarios();
  const { productos } = useProductosConSaldo();
  const [mostrarFormulario, setMostrarFormulario] = useState(false);
  const [verEquipo, setVerEquipo] = useState(false);

  const esJefa = usuarioActual?.rol === 'jefa';
  const propias = tareas.filter((tarea) => tarea.asignadoA === sesion?.user.id);
  const visibles = esJefa && verEquipo ? tareas : propias;

  function nombreUsuario(id: string) {
    return usuarios.find((u) => u.id === id)?.nombre ?? 'Alguien';
  }
  function nombreProducto(sku: string | null) {
    if (!sku) return null;
    return productos.find((p) => p.producto.sku === sku)?.producto.nombre ?? sku;
  }

  async function completar(id: string) {
    await completarTareaLocal(db, id);
  }

  return (
    <div className="flex-1 overflow-y-auto p-3 sm:p-4">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold text-slate-900 dark:text-slate-50">Tareas</h2>
        <div className="flex flex-wrap items-center gap-3">
          {esJefa && (
            <label className="flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-300">
              <input
                type="checkbox"
                checked={verEquipo}
                onChange={(e) => setVerEquipo(e.target.checked)}
              />
              Ver de todo el equipo
            </label>
          )}
          {esJefa && !mostrarFormulario && (
            <button
              type="button"
              onClick={() => setMostrarFormulario(true)}
              className="rounded-md bg-marca px-3 py-1.5 text-sm font-medium text-white"
            >
              + Nueva tarea
            </button>
          )}
        </div>
      </div>

      {mostrarFormulario && (
        <FormularioTarea
          onCancelar={() => setMostrarFormulario(false)}
          onCreada={() => setMostrarFormulario(false)}
        />
      )}

      {cargando ? (
        <p className="text-sm text-slate-500 dark:text-slate-400">Cargando…</p>
      ) : visibles.length === 0 ? (
        <p className="text-sm text-slate-500 dark:text-slate-400">No hay tareas para mostrar.</p>
      ) : (
        <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white dark:divide-slate-700 dark:border-slate-700 dark:bg-slate-800">
          {visibles.map((tarea) => (
            <li key={tarea.id} className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <p
                  className={`text-sm font-medium ${
                    tarea.completada
                      ? 'text-slate-400 line-through dark:text-slate-500'
                      : 'text-slate-900 dark:text-slate-50'
                  }`}
                >
                  {tarea.descripcion}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {ETIQUETA_TIPO[tarea.tipo] ?? tarea.tipo} · vence {tarea.fecha}
                  {nombreProducto(tarea.sku) ? ` · ${nombreProducto(tarea.sku)}` : ''}
                  {esJefa && verEquipo ? ` · ${nombreUsuario(tarea.asignadoA)}` : ''}
                </p>
              </div>
              {!tarea.completada && (
                <button
                  type="button"
                  onClick={() => void completar(tarea.id)}
                  className="w-full shrink-0 rounded-md bg-confirmar px-3 py-1.5 text-sm text-white sm:w-auto"
                >
                  Completar
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
