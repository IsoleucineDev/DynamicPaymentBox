import { useProductosConSaldo } from '../pos/useProductosConSaldo';
import { ETIQUETA_METODO_PAGO, useVentasDelDia } from './useVentasDelDia';

function formatoHora(timestampIso: string): string {
  return new Date(timestampIso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function PantallaReportes() {
  const { ventas, total, porMetodoPago, cargando: cargandoVentas } = useVentasDelDia();
  const { productos, cargando: cargandoProductos } = useProductosConSaldo();

  const bajoMinimo = productos
    .filter(({ producto, saldo }) => saldo.stockDisponible <= producto.stockMinimo)
    .sort((a, b) => a.saldo.stockDisponible - b.saldo.stockDisponible);

  return (
    <div className="flex-1 overflow-y-auto p-3 sm:p-4">
      <section className="mb-6">
        <h2 className="mb-3 font-semibold text-slate-900 dark:text-slate-50">Ventas de hoy</h2>

        {cargandoVentas ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">Cargando…</p>
        ) : (
          <>
            <div className="mb-3 rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800">
              <p className="text-2xl font-semibold tabular-nums text-slate-900 sm:text-3xl dark:text-slate-50">
                ${total.toFixed(2)}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {Object.entries(porMetodoPago).map(([metodo, monto]) => (
                  <span
                    key={metodo}
                    className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600 dark:bg-slate-700 dark:text-slate-300"
                  >
                    {ETIQUETA_METODO_PAGO[metodo as keyof typeof ETIQUETA_METODO_PAGO] ?? metodo}: $
                    {monto.toFixed(2)}
                  </span>
                ))}
              </div>
            </div>

            {ventas.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">Todavía no hay ventas hoy.</p>
            ) : (
              <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white dark:divide-slate-700 dark:border-slate-700 dark:bg-slate-800">
                {ventas.map((venta) => (
                  <li key={venta.id} className="grid grid-cols-3 items-center gap-2 px-4 py-2 text-sm">
                    <span className="text-slate-500 dark:text-slate-400">{formatoHora(venta.timestamp)}</span>
                    <span className="text-slate-600 dark:text-slate-300">
                      {ETIQUETA_METODO_PAGO[venta.metodoPago]}
                    </span>
                    <span className="font-medium tabular-nums text-slate-900 dark:text-slate-50">
                      ${venta.montoTotal.toFixed(2)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </section>

      <section>
        <h2 className="mb-3 font-semibold text-slate-900 dark:text-slate-50">Inventario bajo mínimo</h2>

        {cargandoProductos ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">Cargando…</p>
        ) : bajoMinimo.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">Todo el catálogo está por encima de su mínimo.</p>
        ) : (
          <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white dark:divide-slate-700 dark:border-slate-700 dark:bg-slate-800">
            {bajoMinimo.map(({ producto, saldo }) => (
              <li key={producto.sku} className="flex items-center justify-between px-4 py-2 text-sm">
                <div>
                  <p className="font-medium text-slate-900 dark:text-slate-50">{producto.nombre}</p>
                  <p className="text-xs text-slate-400 dark:text-slate-500">{producto.sku}</p>
                </div>
                <span
                  className={`shrink-0 tabular-nums ${saldo.stockDisponible <= 0 ? 'text-red-600 dark:text-red-400' : 'text-amber-600 dark:text-amber-400'}`}
                >
                  {saldo.stockDisponible} / {producto.stockMinimo} mín.
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
