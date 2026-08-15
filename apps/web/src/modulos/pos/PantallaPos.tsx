import { useState } from 'react';
import { usePowerSync, useStatus } from '@powersync/react';
import { useSesion } from '../../roles/SesionContexto';
import { ErrorMaquinaEstados, crearTicketVenta } from '../../dominio';
import type { MetodoPago, MovimientoInventario, Producto, SaldoInventario, Venta } from '../../dominio/entidades';
import { escribirVentaLocal } from '../../sync/escrituraLocal';
import { filaAMovimiento, type FilaMovimiento } from '../../sync/mapeo';
import { Carrito } from './Carrito';
import { ReciboVenta } from './ReciboVenta';
import type { ArticuloCarrito } from './tipos';
import { useProductosConSaldo } from './useProductosConSaldo';

function insigniaSaldo(saldo: SaldoInventario, stockMinimo: number): { texto: string; clase: string } {
  if (saldo.stockDisponible <= 0) {
    return { texto: 'Sin stock', clase: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300' };
  }
  if (saldo.stockDisponible <= stockMinimo) {
    return {
      texto: `${saldo.stockDisponible} disponibles`,
      clase: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
    };
  }
  return {
    texto: `${saldo.stockDisponible} disponibles`,
    clase: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
  };
}

export function PantallaPos() {
  const { sesion } = useSesion();
  const db = usePowerSync();
  const status = useStatus();
  const { productos, cargando } = useProductosConSaldo();

  const [busqueda, setBusqueda] = useState('');
  const [carrito, setCarrito] = useState<ArticuloCarrito[]>([]);
  const [metodoPago, setMetodoPago] = useState<MetodoPago>('efectivo');
  const [montoRecibido, setMontoRecibido] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reciboPendiente, setReciboPendiente] = useState<{ venta: Venta; items: ArticuloCarrito[] } | null>(
    null,
  );
  const [procesando, setProcesando] = useState(false);

  function cambiarMetodoPago(metodo: MetodoPago) {
    setMetodoPago(metodo);
    setMontoRecibido(null);
  }

  const texto = busqueda.trim().toLowerCase();
  const productosFiltrados = texto
    ? productos.filter(
        ({ producto }) =>
          producto.nombre.toLowerCase().includes(texto) || producto.sku.toLowerCase().includes(texto),
      )
    : productos;

  const total = carrito.reduce((suma, item) => suma + item.precio * item.cantidad, 0);

  function agregarAlCarrito(producto: Producto, saldo: SaldoInventario) {
    const yaEnCarrito = carrito.find((item) => item.sku === producto.sku);
    const nuevaCantidad = (yaEnCarrito?.cantidad ?? 0) + 1;
    if (nuevaCantidad > saldo.stockDisponible) {
      setError(`No hay suficiente stock de "${producto.nombre}" (disponible: ${saldo.stockDisponible}).`);
      return;
    }
    setError(null);
    setCarrito((actual) =>
      yaEnCarrito
        ? actual.map((item) => (item.sku === producto.sku ? { ...item, cantidad: nuevaCantidad } : item))
        : [...actual, { sku: producto.sku, nombre: producto.nombre, precio: producto.precio, cantidad: 1 }],
    );
  }

  function cambiarCantidad(sku: string, cantidad: number) {
    if (cantidad <= 0) {
      setCarrito((actual) => actual.filter((item) => item.sku !== sku));
      return;
    }
    const item = productos.find((p) => p.producto.sku === sku);
    if (item && cantidad > item.saldo.stockDisponible) {
      setError(`No hay suficiente stock de "${item.producto.nombre}" (disponible: ${item.saldo.stockDisponible}).`);
      return;
    }
    setError(null);
    setCarrito((actual) => actual.map((i) => (i.sku === sku ? { ...i, cantidad } : i)));
  }

  function quitarDelCarrito(sku: string) {
    setCarrito((actual) => actual.filter((item) => item.sku !== sku));
  }

  async function confirmarVenta() {
    if (!sesion) return;
    setProcesando(true);
    setError(null);
    try {
      const skus = [...new Set(carrito.map((item) => item.sku))];
      const marcadores = skus.map(() => '?').join(', ');
      const filas = skus.length
        ? await db.getAll<FilaMovimiento>(
            `SELECT * FROM movimientos_inventario WHERE sku IN (${marcadores})`,
            skus,
          )
        : [];

      const movimientosPorSku: Record<string, MovimientoInventario[]> = Object.fromEntries(
        skus.map((sku) => [sku, []]),
      );
      for (const fila of filas) {
        movimientosPorSku[fila.sku]?.push(filaAMovimiento(fila));
      }

      const [venta, movimientos] = crearTicketVenta(movimientosPorSku, {
        items: carrito.map((item) => ({
          sku: item.sku,
          cantidad: item.cantidad,
          precioUnitario: item.precio,
        })),
        metodoPago,
        usuarioId: sesion.user.id,
        origen: status.connected ? 'cloud' : 'local',
      });

      await escribirVentaLocal(db, venta, movimientos);
      setReciboPendiente({ venta, items: carrito });
      setCarrito([]);
      setMetodoPago('efectivo');
      setMontoRecibido(null);
    } catch (excepcion) {
      if (excepcion instanceof ErrorMaquinaEstados) {
        setError(excepcion.message);
      } else {
        console.error(excepcion);
        setError('No se pudo registrar la venta. Intenta de nuevo.');
      }
    } finally {
      setProcesando(false);
    }
  }

  return (
    <>
      {reciboPendiente && (
        <ReciboVenta
          venta={reciboPendiente.venta}
          items={reciboPendiente.items}
          onCerrar={() => setReciboPendiente(null)}
        />
      )}

      <div className="flex flex-1 flex-col gap-4 overflow-hidden p-3 sm:p-4 md:flex-row">
        <div className="flex flex-1 flex-col gap-3 overflow-hidden">
          <input
            type="search"
            value={busqueda}
            onChange={(evento) => setBusqueda(evento.target.value)}
            placeholder="Buscar por nombre o SKU…"
            className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:border-marca focus:outline-none dark:border-slate-600 dark:bg-slate-800 dark:text-slate-50"
          />

          <div className="flex-1 overflow-y-auto rounded-lg">
            {cargando ? (
              <p className="p-4 text-sm text-slate-500 dark:text-slate-400">Cargando catálogo…</p>
            ) : productosFiltrados.length === 0 ? (
              <p className="p-4 text-sm text-slate-500 dark:text-slate-400">
                {texto ? 'No se encontró ningún producto.' : 'No hay productos en el catálogo todavía.'}
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-4">
                {productosFiltrados.map(({ producto, saldo }) => {
                  const insignia = insigniaSaldo(saldo, producto.stockMinimo);
                  const agotado = saldo.stockDisponible <= 0;
                  return (
                    <button
                      key={producto.sku}
                      type="button"
                      disabled={agotado}
                      onClick={() => agregarAlCarrito(producto, saldo)}
                      className="flex flex-col items-start gap-2 rounded-lg border border-slate-200 bg-white p-3 text-left shadow-sm transition hover:border-marca hover:shadow disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:hover:border-marca"
                    >
                      <span className="line-clamp-2 text-sm font-medium text-slate-900 dark:text-slate-50">
                        {producto.nombre}
                      </span>
                      <span className="text-xs text-slate-400 dark:text-slate-500">{producto.sku}</span>
                      <span className="font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                        ${producto.precio.toFixed(2)}
                      </span>
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${insignia.clase}`}>
                        {insignia.texto}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <Carrito
          items={carrito}
          metodoPago={metodoPago}
          total={total}
          montoRecibido={montoRecibido}
          error={error}
          procesando={procesando}
          onCambiarMetodoPago={cambiarMetodoPago}
          onCambiarMontoRecibido={setMontoRecibido}
          onCambiarCantidad={cambiarCantidad}
          onQuitar={quitarDelCarrito}
          onConfirmar={() => void confirmarVenta()}
        />
      </div>
    </>
  );
}
