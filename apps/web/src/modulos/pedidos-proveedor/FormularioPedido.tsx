import { useState } from 'react';
import { usePowerSync, useStatus } from '@powersync/react';
import { useSesion } from '../../roles/SesionContexto';
import { ErrorMaquinaEstados, crearPedido } from '../../dominio';
import { crearProveedorLocal, escribirPedidoLocal } from '../../sync/escrituraLocal';
import { useProductosConSaldo } from '../pos/useProductosConSaldo';
import { useProveedores } from './useProveedores';

interface Props {
  onCancelar: () => void;
  onCreado: () => void;
}

export function FormularioPedido({ onCancelar, onCreado }: Props) {
  const { sesion } = useSesion();
  const db = usePowerSync();
  const status = useStatus();
  const { productos } = useProductosConSaldo();
  const { proveedores } = useProveedores();

  const [buscarProducto, setBuscarProducto] = useState('');
  const [sku, setSku] = useState<string | null>(null);
  const [buscarProveedor, setBuscarProveedor] = useState('');
  const [proveedorId, setProveedorId] = useState<string | null>(null);
  const [creandoProveedor, setCreandoProveedor] = useState(false);
  const [contactoNuevoProveedor, setContactoNuevoProveedor] = useState('');
  const [cantidadEsperada, setCantidadEsperada] = useState(1);
  const [fechaEstimadaLlegada, setFechaEstimadaLlegada] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [procesando, setProcesando] = useState(false);

  const productoSeleccionado = productos.find((p) => p.producto.sku === sku) ?? null;
  const proveedorSeleccionado = proveedores.find((p) => p.id === proveedorId) ?? null;

  const productosFiltrados = buscarProducto.trim()
    ? productos.filter(({ producto }) =>
        producto.nombre.toLowerCase().includes(buscarProducto.trim().toLowerCase()),
      )
    : [];

  const proveedoresFiltrados = buscarProveedor.trim()
    ? proveedores.filter((p) => p.nombre.toLowerCase().includes(buscarProveedor.trim().toLowerCase()))
    : [];

  async function guardarProveedorNuevo() {
    const nombre = buscarProveedor.trim();
    if (!nombre) return;
    const nuevoId = crypto.randomUUID();
    await crearProveedorLocal(db, { id: nuevoId, nombre, contacto: contactoNuevoProveedor.trim() || null });
    setProveedorId(nuevoId);
    setCreandoProveedor(false);
  }

  async function confirmar() {
    if (!sesion || !sku || !proveedorId) return;
    setProcesando(true);
    setError(null);
    try {
      const [movimiento, pedido] = crearPedido({
        sku,
        proveedorId,
        cantidadEsperada,
        usuarioId: sesion.user.id,
        origen: status.connected ? 'cloud' : 'local',
        fechaEstimadaLlegada: fechaEstimadaLlegada || null,
      });

      await escribirPedidoLocal(db, pedido, movimiento);
      onCreado();
    } catch (excepcion) {
      if (excepcion instanceof ErrorMaquinaEstados) {
        setError(excepcion.message);
      } else {
        console.error(excepcion);
        setError('No se pudo crear el pedido. Intenta de nuevo.');
      }
    } finally {
      setProcesando(false);
    }
  }

  return (
    <div className="mb-4 rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800">
      <h3 className="mb-3 font-semibold text-slate-900 dark:text-slate-50">Nuevo pedido</h3>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">Producto</label>
          {productoSeleccionado ? (
            <div className="flex items-center justify-between rounded-md border border-slate-300 px-3 py-2 dark:border-slate-600">
              <span className="text-sm text-slate-900 dark:text-slate-50">
                {productoSeleccionado.producto.nombre}
              </span>
              <button type="button" className="text-xs text-marca" onClick={() => setSku(null)}>
                cambiar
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
          <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">Proveedor</label>
          {proveedorSeleccionado ? (
            <div className="flex items-center justify-between rounded-md border border-slate-300 px-3 py-2 dark:border-slate-600">
              <span className="text-sm text-slate-900 dark:text-slate-50">{proveedorSeleccionado.nombre}</span>
              <button type="button" className="text-xs text-marca" onClick={() => setProveedorId(null)}>
                cambiar
              </button>
            </div>
          ) : creandoProveedor ? (
            <div className="space-y-2 rounded-md border border-slate-300 p-2 dark:border-slate-600">
              <p className="text-sm text-slate-700 dark:text-slate-300">
                Proveedor nuevo: "{buscarProveedor.trim()}"
              </p>
              <input
                type="text"
                value={contactoNuevoProveedor}
                onChange={(e) => setContactoNuevoProveedor(e.target.value)}
                placeholder="Contacto (opcional)"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-700 dark:text-slate-50"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => void guardarProveedorNuevo()}
                  className="rounded-md bg-marca px-3 py-1.5 text-sm text-white"
                >
                  Guardar proveedor
                </button>
                <button type="button" onClick={() => setCreandoProveedor(false)} className="text-sm text-slate-500">
                  Cancelar
                </button>
              </div>
            </div>
          ) : (
            <>
              <input
                type="search"
                value={buscarProveedor}
                onChange={(e) => setBuscarProveedor(e.target.value)}
                placeholder="Buscar o crear proveedor…"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-slate-900 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-50"
              />
              {buscarProveedor.trim() && (
                <ul className="mt-1 max-h-40 overflow-y-auto rounded-md border border-slate-200 dark:border-slate-600">
                  {proveedoresFiltrados.map((p) => (
                    <li key={p.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setProveedorId(p.id);
                          setBuscarProveedor('');
                        }}
                        className="w-full px-3 py-2 text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-700"
                      >
                        {p.nombre}
                      </button>
                    </li>
                  ))}
                  <li>
                    <button
                      type="button"
                      onClick={() => setCreandoProveedor(true)}
                      className="w-full px-3 py-2 text-left text-sm text-marca hover:bg-slate-100 dark:hover:bg-slate-700"
                    >
                      + Crear proveedor "{buscarProveedor.trim()}"
                    </button>
                  </li>
                </ul>
              )}
            </>
          )}
        </div>

        <div>
          <label
            htmlFor="pedido-cantidad-esperada"
            className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300"
          >
            Cantidad esperada
          </label>
          <input
            id="pedido-cantidad-esperada"
            type="number"
            min={1}
            value={cantidadEsperada}
            onChange={(e) => setCantidadEsperada(Math.max(1, Number(e.target.value)))}
            className="w-full rounded-md border border-slate-300 px-3 py-2 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-50"
          />
        </div>

        <div>
          <label
            htmlFor="pedido-fecha-estimada"
            className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300"
          >
            Fecha estimada de llegada (opcional)
          </label>
          <input
            id="pedido-fecha-estimada"
            type="date"
            value={fechaEstimadaLlegada}
            onChange={(e) => setFechaEstimadaLlegada(e.target.value)}
            className="w-full rounded-md border border-slate-300 px-3 py-2 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-50"
          />
        </div>
      </div>

      {error && <p className="mt-3 text-sm text-red-600 dark:text-red-400">{error}</p>}

      <div className="mt-4 flex gap-2">
        <button
          type="button"
          disabled={!sku || !proveedorId || procesando}
          onClick={() => void confirmar()}
          className="rounded-md bg-confirmar px-4 py-2 font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
        >
          {procesando ? 'Creando…' : 'Crear pedido'}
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
