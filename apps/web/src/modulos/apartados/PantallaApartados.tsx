import { useState } from 'react';
import { usePowerSync } from '@powersync/react';
import { actualizarEstadoApartadoLocal } from '../../sync/escrituraLocal';
import { useProductosConSaldo } from '../pos/useProductosConSaldo';
import { FormularioApartado } from './FormularioApartado';
import { useApartados } from './useApartados';
import { useClientes } from './useClientes';

const ETIQUETA_ESTADO: Record<string, string> = {
  activo: 'Activo',
  liquidado: 'Liquidado',
  cancelado: 'Cancelado',
  vencido: 'Vencido',
};

export function PantallaApartados() {
  const db = usePowerSync();
  const { apartados, cargando } = useApartados();
  const { productos } = useProductosConSaldo();
  const { clientes } = useClientes();
  const [mostrarFormulario, setMostrarFormulario] = useState(false);
  const [verTodos, setVerTodos] = useState(false);

  const visibles = verTodos ? apartados : apartados.filter((a) => a.estado === 'activo');

  function nombreProducto(sku: string) {
    return productos.find((p) => p.producto.sku === sku)?.producto.nombre ?? sku;
  }
  function nombreCliente(clienteId: string) {
    return clientes.find((c) => c.id === clienteId)?.nombre ?? 'Cliente';
  }

  async function liquidar(id: string) {
    await actualizarEstadoApartadoLocal(db, id, 'liquidado');
  }
  async function cancelar(id: string) {
    await actualizarEstadoApartadoLocal(db, id, 'cancelado');
  }

  return (
    <div className="flex-1 overflow-y-auto p-3 sm:p-4">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold text-slate-900 dark:text-slate-50">Apartados</h2>
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-300">
            <input type="checkbox" checked={verTodos} onChange={(e) => setVerTodos(e.target.checked)} />
            Ver todos
          </label>
          {!mostrarFormulario && (
            <button
              type="button"
              onClick={() => setMostrarFormulario(true)}
              className="rounded-md bg-marca px-3 py-1.5 text-sm font-medium text-white"
            >
              + Nuevo apartado
            </button>
          )}
        </div>
      </div>

      {mostrarFormulario && (
        <FormularioApartado
          onCancelar={() => setMostrarFormulario(false)}
          onCreado={() => setMostrarFormulario(false)}
        />
      )}

      {cargando ? (
        <p className="text-sm text-slate-500 dark:text-slate-400">Cargando…</p>
      ) : visibles.length === 0 ? (
        <p className="text-sm text-slate-500 dark:text-slate-400">No hay apartados para mostrar.</p>
      ) : (
        <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white dark:divide-slate-700 dark:border-slate-700 dark:bg-slate-800">
          {visibles.map((apartado) => (
            <li key={apartado.id} className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-slate-50">
                  {nombreProducto(apartado.sku)} × {apartado.cantidad}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {nombreCliente(apartado.clienteId)} · vence {apartado.fechaLimite} ·{' '}
                  {ETIQUETA_ESTADO[apartado.estado] ?? apartado.estado}
                </p>
              </div>
              {apartado.estado === 'activo' && (
                <div className="flex w-full shrink-0 gap-2 sm:w-auto">
                  <button
                    type="button"
                    onClick={() => void liquidar(apartado.id)}
                    className="flex-1 rounded-md bg-confirmar px-3 py-1.5 text-sm text-white sm:flex-none"
                  >
                    Liquidar
                  </button>
                  <button
                    type="button"
                    onClick={() => void cancelar(apartado.id)}
                    className="flex-1 rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-600 dark:border-slate-600 dark:text-slate-300 sm:flex-none"
                  >
                    Cancelar
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
