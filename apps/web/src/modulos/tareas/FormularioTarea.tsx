import { useState } from 'react';
import { usePowerSync } from '@powersync/react';
import { useSesion } from '../../roles/SesionContexto';
import type { TipoTarea } from '../../dominio/entidades';
import { crearTareaLocal } from '../../sync/escrituraLocal';
import { useProductosConSaldo } from '../pos/useProductosConSaldo';
import { useUsuarios } from './useUsuarios';

const TIPOS: { valor: TipoTarea; etiqueta: string }[] = [
  { valor: 'operativa', etiqueta: 'Operativa' },
  { valor: 'inventario', etiqueta: 'Inventario' },
];

interface Props {
  onCancelar: () => void;
  onCreada: () => void;
}

function hoyIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function FormularioTarea({ onCancelar, onCreada }: Props) {
  const { sesion } = useSesion();
  const db = usePowerSync();
  const { usuarios } = useUsuarios();
  const { productos } = useProductosConSaldo();

  const [tipo, setTipo] = useState<TipoTarea>('operativa');
  const [descripcion, setDescripcion] = useState('');
  const [asignadoA, setAsignadoA] = useState('');
  const [buscarProducto, setBuscarProducto] = useState('');
  const [sku, setSku] = useState<string | null>(null);
  const [fecha, setFecha] = useState(hoyIso());
  const [procesando, setProcesando] = useState(false);

  const productoSeleccionado = productos.find((p) => p.producto.sku === sku) ?? null;
  const productosFiltrados = buscarProducto.trim()
    ? productos.filter(({ producto }) =>
        producto.nombre.toLowerCase().includes(buscarProducto.trim().toLowerCase()),
      )
    : [];

  async function confirmar() {
    if (!sesion || !descripcion.trim() || !asignadoA) return;
    setProcesando(true);
    try {
      await crearTareaLocal(db, {
        id: crypto.randomUUID(),
        tipo,
        descripcion: descripcion.trim(),
        sku,
        pedidoId: null,
        asignadoA,
        asignadoPor: sesion.user.id,
        fecha,
        completada: false,
        completadaEn: null,
      });
      onCreada();
    } finally {
      setProcesando(false);
    }
  }

  return (
    <div className="mb-4 rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800">
      <h3 className="mb-3 font-semibold text-slate-900 dark:text-slate-50">Nueva tarea</h3>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">Tipo</label>
          <div className="flex gap-1.5">
            {TIPOS.map(({ valor, etiqueta }) => (
              <button
                key={valor}
                type="button"
                onClick={() => setTipo(valor)}
                className={`rounded-md border px-3 py-1.5 text-sm font-medium transition ${
                  tipo === valor
                    ? 'border-marca bg-marca text-white'
                    : 'border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-700'
                }`}
              >
                {etiqueta}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label
            htmlFor="tarea-asignado-a"
            className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300"
          >
            Asignado a
          </label>
          <select
            id="tarea-asignado-a"
            value={asignadoA}
            onChange={(e) => setAsignadoA(e.target.value)}
            className="w-full rounded-md border border-slate-300 px-3 py-2 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-50"
          >
            <option value="">Elegir…</option>
            {usuarios.map((usuario) => (
              <option key={usuario.id} value={usuario.id}>
                {usuario.nombre}
              </option>
            ))}
          </select>
        </div>

        <div className="sm:col-span-2">
          <label
            htmlFor="tarea-descripcion"
            className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300"
          >
            Descripción
          </label>
          <textarea
            id="tarea-descripcion"
            rows={2}
            value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)}
            className="w-full rounded-md border border-slate-300 px-3 py-2 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-50"
          />
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
            Producto relacionado (opcional)
          </label>
          {productoSeleccionado ? (
            <div className="flex items-center justify-between rounded-md border border-slate-300 px-3 py-2 dark:border-slate-600">
              <span className="text-sm text-slate-900 dark:text-slate-50">
                {productoSeleccionado.producto.nombre}
              </span>
              <button type="button" className="text-xs text-marca" onClick={() => setSku(null)}>
                quitar
              </button>
            </div>
          ) : (
            <>
              <input
                type="search"
                value={buscarProducto}
                onChange={(e) => setBuscarProducto(e.target.value)}
                placeholder="Buscar producto…"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-slate-900 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-50"
              />
              {productosFiltrados.length > 0 && (
                <ul className="mt-1 max-h-40 overflow-y-auto rounded-md border border-slate-200 dark:border-slate-600">
                  {productosFiltrados.map(({ producto }) => (
                    <li key={producto.sku}>
                      <button
                        type="button"
                        onClick={() => {
                          setSku(producto.sku);
                          setBuscarProducto('');
                        }}
                        className="w-full px-3 py-2 text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-700"
                      >
                        {producto.nombre}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>

        <div>
          <label
            htmlFor="tarea-fecha"
            className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300"
          >
            Fecha
          </label>
          <input
            id="tarea-fecha"
            type="date"
            value={fecha}
            onChange={(e) => setFecha(e.target.value)}
            className="w-full rounded-md border border-slate-300 px-3 py-2 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-50"
          />
        </div>
      </div>

      <div className="mt-4 flex gap-2">
        <button
          type="button"
          disabled={!descripcion.trim() || !asignadoA || procesando}
          onClick={() => void confirmar()}
          className="rounded-md bg-confirmar px-4 py-2 font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
        >
          {procesando ? 'Creando…' : 'Crear tarea'}
        </button>
        <button
          type="button"
          onClick={onCancelar}
          className="rounded-md border border-slate-300 px-4 py-2 text-slate-600 dark:border-slate-600 dark:text-slate-300"
        >
          Cancelar
        </button>
      </div>
    </div>
  );
}
