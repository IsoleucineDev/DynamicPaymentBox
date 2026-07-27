import { useState } from 'react';
import { usePowerSync, useStatus } from '@powersync/react';
import { useSesion } from '../../roles/SesionContexto';
import { ErrorMaquinaEstados, crearApartado, PORCENTAJE_ANTICIPO_MINIMO, DIAS_VIGENCIA_APARTADO_DEFAULT } from '../../dominio';
import type { MovimientoInventario } from '../../dominio/entidades';
import { crearClienteLocal, escribirApartadoLocal } from '../../sync/escrituraLocal';
import { filaAMovimiento, type FilaMovimiento } from '../../sync/mapeo';
import { useProductosConSaldo } from '../pos/useProductosConSaldo';
import { useClientes } from './useClientes';

interface Props {
  onCancelar: () => void;
  onCreado: () => void;
}

export function FormularioApartado({ onCancelar, onCreado }: Props) {
  const { sesion } = useSesion();
  const db = usePowerSync();
  const status = useStatus();
  const { productos } = useProductosConSaldo();
  const { clientes } = useClientes();

  const [buscarProducto, setBuscarProducto] = useState('');
  const [sku, setSku] = useState<string | null>(null);
  const [buscarCliente, setBuscarCliente] = useState('');
  const [clienteId, setClienteId] = useState<string | null>(null);
  const [creandoCliente, setCreandoCliente] = useState(false);
  const [telefonoNuevoCliente, setTelefonoNuevoCliente] = useState('');
  const [cantidad, setCantidad] = useState(1);
  const [anticipoPagado, setAnticipoPagado] = useState(0);
  const [fechaLimite, setFechaLimite] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [procesando, setProcesando] = useState(false);

  const productoSeleccionado = productos.find((p) => p.producto.sku === sku) ?? null;
  const clienteSeleccionado = clientes.find((c) => c.id === clienteId) ?? null;
  const montoTotal = productoSeleccionado ? productoSeleccionado.producto.precio * cantidad : 0;
  const anticipoMinimo = montoTotal * PORCENTAJE_ANTICIPO_MINIMO;

  const productosFiltrados = buscarProducto.trim()
    ? productos.filter(({ producto }) =>
        producto.nombre.toLowerCase().includes(buscarProducto.trim().toLowerCase()),
      )
    : [];

  const clientesFiltrados = buscarCliente.trim()
    ? clientes.filter((c) => c.nombre.toLowerCase().includes(buscarCliente.trim().toLowerCase()))
    : [];

  async function guardarClienteNuevo() {
    const nombre = buscarCliente.trim();
    if (!nombre) return;
    const nuevoId = crypto.randomUUID();
    await crearClienteLocal(db, { id: nuevoId, nombre, telefono: telefonoNuevoCliente.trim() || null });
    setClienteId(nuevoId);
    setCreandoCliente(false);
  }

  async function confirmar() {
    if (!sesion || !sku || !clienteId) return;
    setProcesando(true);
    setError(null);
    try {
      const filas = await db.getAll<FilaMovimiento>(
        'SELECT * FROM movimientos_inventario WHERE sku = ?',
        [sku],
      );
      const movimientos: MovimientoInventario[] = filas.map(filaAMovimiento);

      const [movimiento, apartado] = crearApartado(movimientos, {
        sku,
        clienteId,
        cantidad,
        anticipoPagado,
        montoTotal,
        usuarioId: sesion.user.id,
        origen: status.connected ? 'cloud' : 'local',
        fechaLimite: fechaLimite || null,
      });

      await escribirApartadoLocal(db, apartado, movimiento);
      onCreado();
    } catch (excepcion) {
      if (excepcion instanceof ErrorMaquinaEstados) {
        setError(excepcion.message);
      } else {
        console.error(excepcion);
        setError('No se pudo crear el apartado. Intenta de nuevo.');
      }
    } finally {
      setProcesando(false);
    }
  }

  return (
    <div className="mb-4 rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800">
      <h3 className="mb-3 font-semibold text-slate-900 dark:text-slate-50">Nuevo apartado</h3>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">Producto</label>
          {productoSeleccionado ? (
            <div className="flex items-center justify-between rounded-md border border-slate-300 px-3 py-2 dark:border-slate-600">
              <span className="text-sm text-slate-900 dark:text-slate-50">
                {productoSeleccionado.producto.nombre} — ${productoSeleccionado.producto.precio.toFixed(2)}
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
                  {productosFiltrados.map(({ producto, saldo }) => (
                    <li key={producto.sku}>
                      <button
                        type="button"
                        disabled={saldo.stockDisponible <= 0}
                        onClick={() => {
                          setSku(producto.sku);
                          setBuscarProducto('');
                        }}
                        className="w-full px-3 py-2 text-left text-sm hover:bg-slate-100 disabled:opacity-40 dark:hover:bg-slate-700"
                      >
                        {producto.nombre} — ${producto.precio.toFixed(2)} ({saldo.stockDisponible} disp.)
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">Cliente</label>
          {clienteSeleccionado ? (
            <div className="flex items-center justify-between rounded-md border border-slate-300 px-3 py-2 dark:border-slate-600">
              <span className="text-sm text-slate-900 dark:text-slate-50">{clienteSeleccionado.nombre}</span>
              <button type="button" className="text-xs text-marca" onClick={() => setClienteId(null)}>
                cambiar
              </button>
            </div>
          ) : creandoCliente ? (
            <div className="space-y-2 rounded-md border border-slate-300 p-2 dark:border-slate-600">
              <p className="text-sm text-slate-700 dark:text-slate-300">Cliente nuevo: "{buscarCliente.trim()}"</p>
              <input
                type="tel"
                value={telefonoNuevoCliente}
                onChange={(e) => setTelefonoNuevoCliente(e.target.value)}
                placeholder="Teléfono (opcional)"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-700 dark:text-slate-50"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => void guardarClienteNuevo()}
                  className="rounded-md bg-marca px-3 py-1.5 text-sm text-white"
                >
                  Guardar cliente
                </button>
                <button type="button" onClick={() => setCreandoCliente(false)} className="text-sm text-slate-500">
                  Cancelar
                </button>
              </div>
            </div>
          ) : (
            <>
              <input
                type="search"
                value={buscarCliente}
                onChange={(e) => setBuscarCliente(e.target.value)}
                placeholder="Buscar o crear cliente…"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-slate-900 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-50"
              />
              {buscarCliente.trim() && (
                <ul className="mt-1 max-h-40 overflow-y-auto rounded-md border border-slate-200 dark:border-slate-600">
                  {clientesFiltrados.map((c) => (
                    <li key={c.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setClienteId(c.id);
                          setBuscarCliente('');
                        }}
                        className="w-full px-3 py-2 text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-700"
                      >
                        {c.nombre}
                      </button>
                    </li>
                  ))}
                  <li>
                    <button
                      type="button"
                      onClick={() => setCreandoCliente(true)}
                      className="w-full px-3 py-2 text-left text-sm text-marca hover:bg-slate-100 dark:hover:bg-slate-700"
                    >
                      + Crear cliente "{buscarCliente.trim()}"
                    </button>
                  </li>
                </ul>
              )}
            </>
          )}
        </div>

        <div>
          <label
            htmlFor="apartado-cantidad"
            className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300"
          >
            Cantidad
          </label>
          <input
            id="apartado-cantidad"
            type="number"
            min={1}
            value={cantidad}
            onChange={(e) => setCantidad(Math.max(1, Number(e.target.value)))}
            className="w-full rounded-md border border-slate-300 px-3 py-2 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-50"
          />
        </div>

        <div>
          <label
            htmlFor="apartado-anticipo"
            className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300"
          >
            Anticipo pagado
          </label>
          <input
            id="apartado-anticipo"
            type="number"
            min={0}
            step="0.01"
            value={anticipoPagado}
            onChange={(e) => setAnticipoPagado(Number(e.target.value))}
            className="w-full rounded-md border border-slate-300 px-3 py-2 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-50"
          />
          <p
            className={`mt-1 text-xs ${anticipoPagado < anticipoMinimo ? 'text-red-600 dark:text-red-400' : 'text-slate-400'}`}
          >
            Mínimo ${anticipoMinimo.toFixed(2)} ({PORCENTAJE_ANTICIPO_MINIMO * 100}% de ${montoTotal.toFixed(2)})
          </p>
        </div>

        <div>
          <label
            htmlFor="apartado-fecha-limite"
            className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300"
          >
            Fecha límite (opcional)
          </label>
          <input
            id="apartado-fecha-limite"
            type="date"
            value={fechaLimite}
            onChange={(e) => setFechaLimite(e.target.value)}
            className="w-full rounded-md border border-slate-300 px-3 py-2 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-50"
          />
          <p className="mt-1 text-xs text-slate-400">
            Si se deja vacío, vence en {DIAS_VIGENCIA_APARTADO_DEFAULT} días.
          </p>
        </div>
      </div>

      {error && <p className="mt-3 text-sm text-red-600 dark:text-red-400">{error}</p>}

      <div className="mt-4 flex gap-2">
        <button
          type="button"
          disabled={!sku || !clienteId || procesando}
          onClick={() => void confirmar()}
          className="rounded-md bg-confirmar px-4 py-2 font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
        >
          {procesando ? 'Creando…' : `Crear apartado — $${montoTotal.toFixed(2)}`}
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
