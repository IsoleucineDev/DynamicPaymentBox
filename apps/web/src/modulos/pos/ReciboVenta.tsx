import type { Venta } from '../../dominio/entidades';
import type { ArticuloCarrito } from './tipos';

const ETIQUETA_METODO: Record<string, string> = {
  efectivo: 'Efectivo',
  tarjeta: 'Tarjeta',
  transferencia: 'Transferencia',
};

interface Props {
  venta: Venta;
  items: ArticuloCarrito[];
  onCerrar: () => void;
}

export function ReciboVenta({ venta, items, onCerrar }: Props) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="recibo-imprimible w-full max-w-sm rounded-lg bg-white p-6 shadow-xl dark:bg-slate-800">
        <h2 className="mb-1 text-center font-semibold text-slate-900 dark:text-slate-50">Sistema de Cobro</h2>
        <p className="mb-4 text-center text-xs text-slate-500 dark:text-slate-400">
          {new Date(venta.timestamp).toLocaleString()}
        </p>

        <ul className="mb-3 divide-y divide-dashed divide-slate-200 dark:divide-slate-700">
          {items.map((item) => (
            <li
              key={item.sku}
              className="flex justify-between py-1.5 text-sm text-slate-700 dark:text-slate-200"
            >
              <span>
                {item.nombre} × {item.cantidad}
              </span>
              <span className="tabular-nums">${(item.precio * item.cantidad).toFixed(2)}</span>
            </li>
          ))}
        </ul>

        <div className="mb-1 flex justify-between border-t border-dashed border-slate-300 pt-2 text-base font-semibold text-slate-900 dark:border-slate-600 dark:text-slate-50">
          <span>Total</span>
          <span className="tabular-nums">${venta.montoTotal.toFixed(2)}</span>
        </div>
        <p className="mb-4 text-sm text-slate-500 dark:text-slate-400">
          Método: {ETIQUETA_METODO[venta.metodoPago] ?? venta.metodoPago}
        </p>

        <div className="flex gap-2 print:hidden">
          <button
            type="button"
            onClick={() => window.print()}
            className="flex-1 rounded-md bg-marca px-4 py-2 font-medium text-white"
          >
            Imprimir
          </button>
          <button
            type="button"
            onClick={onCerrar}
            className="flex-1 rounded-md border border-slate-300 px-4 py-2 text-slate-600 dark:border-slate-600 dark:text-slate-300"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}
