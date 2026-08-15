import type { MetodoPago } from '../../dominio/entidades';
import type { ArticuloCarrito } from './tipos';

const METODOS: { valor: MetodoPago; etiqueta: string }[] = [
  { valor: 'efectivo', etiqueta: 'Efectivo' },
  { valor: 'tarjeta', etiqueta: 'Tarjeta' },
  { valor: 'transferencia', etiqueta: 'Transferencia' },
];

interface Props {
  items: ArticuloCarrito[];
  metodoPago: MetodoPago;
  total: number;
  montoRecibido: number | null;
  error: string | null;
  procesando: boolean;
  onCambiarMetodoPago: (metodo: MetodoPago) => void;
  onCambiarMontoRecibido: (monto: number | null) => void;
  onCambiarCantidad: (sku: string, cantidad: number) => void;
  onQuitar: (sku: string) => void;
  onConfirmar: () => void;
}

export function Carrito({
  items,
  metodoPago,
  total,
  montoRecibido,
  error,
  procesando,
  onCambiarMetodoPago,
  onCambiarMontoRecibido,
  onCambiarCantidad,
  onQuitar,
  onConfirmar,
}: Props) {
  const faltaEfectivo = metodoPago === 'efectivo' && (montoRecibido ?? 0) < total;
  const cambio = (montoRecibido ?? 0) - total;
  return (
    <aside className="flex h-full w-full flex-col rounded-lg border border-slate-200 bg-white shadow-sm md:w-96 dark:border-slate-700 dark:bg-slate-800">
      <div className="flex items-center justify-between border-b border-dashed border-slate-300 px-4 py-3 dark:border-slate-600">
        <h2 className="font-semibold text-slate-900 dark:text-slate-50">Ticket</h2>
        <span className="text-xs text-slate-500 dark:text-slate-400">
          {items.length} artículo{items.length === 1 ? '' : 's'}
        </span>
      </div>

      <ul className="flex-1 divide-y divide-dashed divide-slate-200 overflow-y-auto dark:divide-slate-700">
        {items.length === 0 && (
          <li className="px-4 py-10 text-center text-sm text-slate-400 dark:text-slate-500">
            Agrega productos para empezar la venta.
          </li>
        )}
        {items.map((item) => (
          <li key={item.sku} className="grid grid-cols-[1fr_auto] gap-2 px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-50">{item.nombre}</p>
              <p className="text-xs tabular-nums text-slate-500 dark:text-slate-400">
                ${item.precio.toFixed(2)} c/u
              </p>
            </div>
            <div className="col-span-2 flex items-center gap-1.5 sm:col-span-1 sm:justify-self-end">
              <button
                type="button"
                onClick={() => onCambiarCantidad(item.sku, item.cantidad - 1)}
                aria-label={`Quitar una unidad de ${item.nombre}`}
                className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-700"
              >
                −
              </button>
              <span className="w-7 text-center text-sm tabular-nums text-slate-900 dark:text-slate-50">
                {item.cantidad}
              </span>
              <button
                type="button"
                onClick={() => onCambiarCantidad(item.sku, item.cantidad + 1)}
                aria-label={`Agregar una unidad de ${item.nombre}`}
                className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-700"
              >
                +
              </button>
            </div>
            <p className="w-20 shrink-0 text-right text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-50">
              ${(item.precio * item.cantidad).toFixed(2)}
            </p>
            <button
              type="button"
              onClick={() => onQuitar(item.sku)}
              aria-label={`Quitar ${item.nombre} del ticket`}
              className="shrink-0 text-lg leading-none text-slate-400 hover:text-red-600 dark:hover:text-red-400"
            >
              ×
            </button>
          </li>
        ))}
      </ul>

      <div className="border-t border-dashed border-slate-300 px-4 py-3 dark:border-slate-600">
        <div className="mb-3 flex items-center justify-between text-base font-semibold text-slate-900 dark:text-slate-50">
          <span>Total</span>
          <span className="tabular-nums">${total.toFixed(2)}</span>
        </div>

        <div className="mb-3 grid grid-cols-3 gap-1.5">
          {METODOS.map(({ valor, etiqueta }) => (
            <button
              key={valor}
              type="button"
              onClick={() => onCambiarMetodoPago(valor)}
              className={`rounded-md border px-2 py-1.5 text-xs font-medium transition ${
                metodoPago === valor
                  ? 'border-marca bg-marca text-white'
                  : 'border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-700'
              }`}
            >
              {etiqueta}
            </button>
          ))}
        </div>

        {metodoPago === 'efectivo' && (
          <div className="mb-3">
            <label
              htmlFor="monto-recibido"
              className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300"
            >
              Recibí $
            </label>
            <input
              id="monto-recibido"
              type="number"
              min={0}
              step="0.01"
              value={montoRecibido ?? ''}
              onChange={(evento) =>
                onCambiarMontoRecibido(evento.target.value === '' ? null : Number(evento.target.value))
              }
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-slate-900 focus:border-marca focus:outline-none dark:border-slate-600 dark:bg-slate-700 dark:text-slate-50"
            />
            {montoRecibido !== null && (
              <p
                className={`mt-1 text-sm font-medium tabular-nums ${
                  faltaEfectivo ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {faltaEfectivo ? `Falta $${Math.abs(cambio).toFixed(2)}` : `Cambio: $${cambio.toFixed(2)}`}
              </p>
            )}
          </div>
        )}

        {error && <p className="mb-2 text-sm text-red-600 dark:text-red-400">{error}</p>}

        <button
          type="button"
          onClick={onConfirmar}
          disabled={items.length === 0 || procesando || faltaEfectivo}
          className="w-full rounded-md bg-confirmar px-4 py-3 font-semibold text-white transition hover:bg-confirmar-hover disabled:cursor-not-allowed disabled:opacity-50"
        >
          {procesando ? 'Cobrando…' : `Cobrar $${total.toFixed(2)}`}
        </button>
      </div>
    </aside>
  );
}
