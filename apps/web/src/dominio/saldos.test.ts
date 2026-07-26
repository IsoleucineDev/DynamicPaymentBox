import { describe, expect, it } from 'vitest';
import { nuevoMovimiento } from './entidades';
import { calcularSaldos, saldoDe } from './saldos';

const USUARIO = 'usuario-1';
const ORIGEN = 'local' as const;

function mov(
  sku: string,
  tipoMovimiento: Parameters<typeof nuevoMovimiento>[0]['tipoMovimiento'],
  cantidad: number,
  referenciaId: string | null = null,
) {
  return nuevoMovimiento({ sku, tipoMovimiento, cantidad, usuarioId: USUARIO, origen: ORIGEN, referenciaId });
}

describe('saldoDe', () => {
  it('sku sin movimientos tiene saldo cero', () => {
    const saldo = saldoDe([], 'DEMO-001');
    expect(saldo).toEqual({ sku: 'DEMO-001', stockDisponible: 0, enPedido: 0, apartado: 0 });
  });

  it('ajuste positivo incrementa stock', () => {
    const saldo = saldoDe([mov('DEMO-001', 'AJUSTE', 10)], 'DEMO-001');
    expect(saldo.stockDisponible).toBe(10);
  });

  it('ajuste negativo decrementa stock', () => {
    const movimientos = [mov('DEMO-001', 'AJUSTE', 10), mov('DEMO-001', 'AJUSTE', -3)];
    expect(saldoDe(movimientos, 'DEMO-001').stockDisponible).toBe(7);
  });

  it('compra y llegada mueven de pedido a stock', () => {
    const movimientos = [mov('DEMO-001', 'COMPRA', 20)];
    let saldo = saldoDe(movimientos, 'DEMO-001');
    expect(saldo.enPedido).toBe(20);
    expect(saldo.stockDisponible).toBe(0);

    movimientos.push(mov('DEMO-001', 'LLEGADA_PEDIDO', 20));
    saldo = saldoDe(movimientos, 'DEMO-001');
    expect(saldo.enPedido).toBe(0);
    expect(saldo.stockDisponible).toBe(20);
  });

  it('reserva de apartado mueve de stock a apartado', () => {
    const movimientos = [mov('DEMO-001', 'AJUSTE', 10), mov('DEMO-001', 'RESERVA_APARTADO', 3)];
    const saldo = saldoDe(movimientos, 'DEMO-001');
    expect(saldo.stockDisponible).toBe(7);
    expect(saldo.apartado).toBe(3);
  });

  it('venta sin referencia descuenta stock directo', () => {
    const movimientos = [mov('DEMO-001', 'AJUSTE', 10), mov('DEMO-001', 'VENTA', 4)];
    const saldo = saldoDe(movimientos, 'DEMO-001');
    expect(saldo.stockDisponible).toBe(6);
    expect(saldo.apartado).toBe(0);
  });

  it('venta con referencia liquida apartado sin tocar stock', () => {
    const apartadoId = 'apartado-1';
    const movimientos = [
      mov('DEMO-001', 'AJUSTE', 10),
      mov('DEMO-001', 'RESERVA_APARTADO', 3, apartadoId),
      mov('DEMO-001', 'VENTA', 3, apartadoId),
    ];
    const saldo = saldoDe(movimientos, 'DEMO-001');
    expect(saldo.stockDisponible).toBe(7);
    expect(saldo.apartado).toBe(0);
  });

  it('liberacion de apartado regresa a stock', () => {
    const apartadoId = 'apartado-1';
    const movimientos = [
      mov('DEMO-001', 'AJUSTE', 10),
      mov('DEMO-001', 'RESERVA_APARTADO', 3, apartadoId),
      mov('DEMO-001', 'LIBERACION_APARTADO', 3, apartadoId),
    ];
    const saldo = saldoDe(movimientos, 'DEMO-001');
    expect(saldo.stockDisponible).toBe(10);
    expect(saldo.apartado).toBe(0);
  });
});

describe('calcularSaldos', () => {
  it('separa saldos por sku', () => {
    const saldos = calcularSaldos([mov('A', 'AJUSTE', 5), mov('B', 'AJUSTE', 8)]);
    expect(saldos.get('A')?.stockDisponible).toBe(5);
    expect(saldos.get('B')?.stockDisponible).toBe(8);
  });
});

describe('nuevoMovimiento', () => {
  it('rechaza ajuste con cantidad cero', () => {
    expect(() => mov('DEMO-001', 'AJUSTE', 0)).toThrow();
  });

  it('rechaza venta con cantidad no positiva', () => {
    expect(() => mov('DEMO-001', 'VENTA', 0)).toThrow();
    expect(() => mov('DEMO-001', 'VENTA', -1)).toThrow();
  });
});
