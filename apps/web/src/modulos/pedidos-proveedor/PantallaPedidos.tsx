import { useState } from 'react';
import { usePowerSync } from '@powersync/react';
import type { PedidoProveedor } from '../../dominio/entidades';
import { confirmarLlegadaPedidoLocal } from '../../sync/escrituraLocal';
import { useProductosConSaldo } from '../pos/useProductosConSaldo';
import { FormularioPedido } from './FormularioPedido';
import { usePedidos } from './usePedidos';
import { useProveedores } from './useProveedores';

const ETIQUETA_ESTADO: Record<string, string> = {
  pendiente: 'Pendiente',
  en_transito: 'En tránsito',
  recibido: 'Recibido',
  cancelado: 'Cancelado',
};

export function PantallaPedidos() {
  const db = usePowerSync();
  const { pedidos, cargando } = usePedidos();
  const { productos } = useProductosConSaldo();
  const { proveedores } = useProveedores();
  const [mostrarFormulario, setMostrarFormulario] = useState(false);
  const [verTodos, setVerTodos] = useState(false);
  const [cantidadesRecibidas, setCantidadesRecibidas] = useState<Record<string, number>>({});

  const visibles = verTodos
    ? pedidos
    : pedidos.filter((p) => p.estado === 'pendiente' || p.estado === 'en_transito');

  function nombreProducto(sku: string) {
    return productos.find((p) => p.producto.sku === sku)?.producto.nombre ?? sku;
  }
  function nombreProveedor(proveedorId: string) {
    return proveedores.find((p) => p.id === proveedorId)?.nombre ?? 'Proveedor';
  }

  function cantidadRecibidaPara(pedido: PedidoProveedor): number {
    return cantidadesRecibidas[pedido.id] ?? pedido.cantidadEsperada;
  }

  async function confirmarLlegada(pedido: PedidoProveedor) {
    await confirmarLlegadaPedidoLocal(db, pedido.id, cantidadRecibidaPara(pedido));
  }

  return (
    <div className="flex-1 overflow-y-auto p-3 sm:p-4">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold text-slate-900 dark:text-slate-50">Pedidos a proveedor</h2>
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
              + Nuevo pedido
            </button>
          )}
        </div>
      </div>

      {mostrarFormulario && (
        <FormularioPedido
          onCancelar={() => setMostrarFormulario(false)}
          onCreado={() => setMostrarFormulario(false)}
        />
      )}

      {cargando ? (
        <p className="text-sm text-slate-500 dark:text-slate-400">Cargando…</p>
      ) : visibles.length === 0 ? (
        <p className="text-sm text-slate-500 dark:text-slate-400">No hay pedidos para mostrar.</p>
      ) : (
        <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white dark:divide-slate-700 dark:border-slate-700 dark:bg-slate-800">
          {visibles.map((pedido) => (
            <li key={pedido.id} className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-slate-50">
                  {nombreProducto(pedido.sku)} × {pedido.cantidadEsperada}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {nombreProveedor(pedido.proveedorId)}
                  {pedido.fechaEstimadaLlegada ? ` · llega ${pedido.fechaEstimadaLlegada}` : ''} ·{' '}
                  {ETIQUETA_ESTADO[pedido.estado] ?? pedido.estado}
                </p>
              </div>
              {(pedido.estado === 'pendiente' || pedido.estado === 'en_transito') && (
                <div className="flex shrink-0 flex-col gap-1 sm:items-end">
                  <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:flex-nowrap">
                    <label htmlFor={`recibido-${pedido.id}`} className="sr-only">
                      Cantidad recibida
                    </label>
                    <input
                      id={`recibido-${pedido.id}`}
                      type="number"
                      min={1}
                      value={cantidadRecibidaPara(pedido)}
                      onChange={(e) =>
                        setCantidadesRecibidas((actual) => ({
                          ...actual,
                          [pedido.id]: Number(e.target.value),
                        }))
                      }
                      className="w-20 rounded-md border border-slate-300 px-2 py-1 text-sm dark:border-slate-600 dark:bg-slate-700 dark:text-slate-50 sm:w-16"
                    />
                    <button
                      type="button"
                      onClick={() => void confirmarLlegada(pedido)}
                      className="flex-1 rounded-md bg-confirmar px-3 py-1.5 text-sm text-white sm:flex-none"
                    >
                      Confirmar llegada
                    </button>
                  </div>
                  {cantidadRecibidaPara(pedido) < pedido.cantidadEsperada && (
                    <p className="max-w-56 text-right text-xs text-amber-600 dark:text-amber-400">
                      El pedido se cerrará como recibido aunque falte mercancía — el resto no queda
                      pendiente.
                    </p>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
