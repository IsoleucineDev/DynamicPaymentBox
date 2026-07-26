import { beforeEach, describe, expect, it } from 'vitest';
import { nuevoMovimiento, type MovimientoInventario } from './entidades';
import {
  ErrorMaquinaEstados,
  ajustarInventario,
  cancelarApartado,
  confirmarLlegadaPedido,
  crearApartado,
  crearPedido,
  crearTicketVenta,
  liquidarApartado,
  registrarVenta,
  vencerApartado,
} from './maquinaEstados';
import { saldoDe } from './saldos';

const SKU = 'DEMO-001';
const USUARIO = 'usuario-1';
const CLIENTE = 'cliente-1';
const PROVEEDOR = 'proveedor-1';
const ORIGEN = 'local' as const;

function conStockInicial(cantidad: number): MovimientoInventario[] {
  return [nuevoMovimiento({ sku: SKU, tipoMovimiento: 'AJUSTE', cantidad, usuarioId: USUARIO, origen: ORIGEN })];
}

function crearApartadoValido(movimientos: MovimientoInventario[], overrides: Partial<Parameters<typeof crearApartado>[1]> = {}) {
  return crearApartado(movimientos, {
    sku: SKU,
    clienteId: CLIENTE,
    cantidad: 3,
    anticipoPagado: 30,
    montoTotal: 100,
    usuarioId: USUARIO,
    origen: ORIGEN,
    ...overrides,
  });
}

describe('registrarVenta', () => {
  it('vende cuando hay stock suficiente', () => {
    const movimientos = conStockInicial(10);
    const movimiento = registrarVenta(movimientos, { sku: SKU, cantidad: 4, usuarioId: USUARIO, origen: ORIGEN });
    expect(movimiento.tipoMovimiento).toBe('VENTA');
    expect(movimiento.referenciaId).toBeNull();
    movimientos.push(movimiento);
    expect(saldoDe(movimientos, SKU).stockDisponible).toBe(6);
  });

  it('rechaza venta sin stock suficiente', () => {
    const movimientos = conStockInicial(2);
    expect(() => registrarVenta(movimientos, { sku: SKU, cantidad: 3, usuarioId: USUARIO, origen: ORIGEN })).toThrow(
      ErrorMaquinaEstados,
    );
  });

  it('rechaza cantidad no positiva', () => {
    const movimientos = conStockInicial(10);
    expect(() => registrarVenta(movimientos, { sku: SKU, cantidad: 0, usuarioId: USUARIO, origen: ORIGEN })).toThrow(
      ErrorMaquinaEstados,
    );
  });
});

describe('crearTicketVenta', () => {
  const OTRO_SKU = 'DEMO-002';

  it('ticket con un artículo', () => {
    const movimientosPorSku = { [SKU]: conStockInicial(10) };
    const [venta, movimientos] = crearTicketVenta(movimientosPorSku, {
      items: [{ sku: SKU, cantidad: 3, precioUnitario: 50 }],
      metodoPago: 'efectivo',
      usuarioId: USUARIO,
      origen: ORIGEN,
    });
    expect(venta.montoTotal).toBe(150);
    expect(movimientos).toHaveLength(1);
    expect(movimientos[0].ventaId).toBe(venta.id);
    expect(movimientos[0].precioUnitario).toBe(50);

    const saldo = saldoDe([...movimientosPorSku[SKU], ...movimientos], SKU);
    expect(saldo.stockDisponible).toBe(7);
  });

  it('ticket con varios artículos distintos', () => {
    const movimientosPorSku = {
      [SKU]: conStockInicial(10),
      [OTRO_SKU]: [
        nuevoMovimiento({ sku: OTRO_SKU, tipoMovimiento: 'AJUSTE', cantidad: 5, usuarioId: USUARIO, origen: ORIGEN }),
      ],
    };
    const [venta, movimientos] = crearTicketVenta(movimientosPorSku, {
      items: [
        { sku: SKU, cantidad: 2, precioUnitario: 50 },
        { sku: OTRO_SKU, cantidad: 1, precioUnitario: 30 },
      ],
      metodoPago: 'tarjeta',
      usuarioId: USUARIO,
      origen: ORIGEN,
    });
    expect(venta.montoTotal).toBe(130);
    expect(movimientos).toHaveLength(2);
    expect(movimientos.every((m) => m.ventaId === venta.id)).toBe(true);
  });

  it('el mismo sku repetido en el carrito no permite vender de más', () => {
    const movimientosPorSku = { [SKU]: conStockInicial(5) };
    expect(() =>
      crearTicketVenta(movimientosPorSku, {
        items: [
          { sku: SKU, cantidad: 3, precioUnitario: 50 },
          { sku: SKU, cantidad: 3, precioUnitario: 50 },
        ],
        metodoPago: 'efectivo',
        usuarioId: USUARIO,
        origen: ORIGEN,
      }),
    ).toThrow(ErrorMaquinaEstados);
  });

  it('rechaza un ticket sin artículos', () => {
    expect(() =>
      crearTicketVenta(
        {},
        { items: [], metodoPago: 'efectivo', usuarioId: USUARIO, origen: ORIGEN },
      ),
    ).toThrow(ErrorMaquinaEstados);
  });

  it('rechaza un artículo sin stock suficiente', () => {
    const movimientosPorSku = { [SKU]: conStockInicial(1) };
    expect(() =>
      crearTicketVenta(movimientosPorSku, {
        items: [{ sku: SKU, cantidad: 5, precioUnitario: 50 }],
        metodoPago: 'efectivo',
        usuarioId: USUARIO,
        origen: ORIGEN,
      }),
    ).toThrow(ErrorMaquinaEstados);
  });
});

describe('ajustarInventario', () => {
  it('ajuste positivo', () => {
    const movimiento = ajustarInventario([], { sku: SKU, cantidad: 5, usuarioId: USUARIO, origen: ORIGEN });
    expect(saldoDe([movimiento], SKU).stockDisponible).toBe(5);
  });

  it('rechaza ajuste que deja stock negativo', () => {
    const movimientos = conStockInicial(2);
    expect(() => ajustarInventario(movimientos, { sku: SKU, cantidad: -5, usuarioId: USUARIO, origen: ORIGEN })).toThrow(
      ErrorMaquinaEstados,
    );
  });

  it('rechaza ajuste cero', () => {
    expect(() => ajustarInventario([], { sku: SKU, cantidad: 0, usuarioId: USUARIO, origen: ORIGEN })).toThrow(
      ErrorMaquinaEstados,
    );
  });
});

describe('pedidos a proveedor', () => {
  it('ciclo completo de pedido a stock', () => {
    const [movimientoCompra, pedido] = crearPedido({
      sku: SKU,
      proveedorId: PROVEEDOR,
      cantidadEsperada: 20,
      usuarioId: USUARIO,
      origen: ORIGEN,
    });
    expect(pedido.estado).toBe('pendiente');
    const movimientos = [movimientoCompra];
    expect(saldoDe(movimientos, SKU).enPedido).toBe(20);

    const [movimientoLlegada, pedidoActualizado] = confirmarLlegadaPedido(movimientos, pedido, {
      usuarioId: USUARIO,
      origen: ORIGEN,
    });
    expect(pedidoActualizado.estado).toBe('recibido');
    expect(movimientoLlegada.referenciaId).toBe(pedido.id);
    movimientos.push(movimientoLlegada);

    const saldo = saldoDe(movimientos, SKU);
    expect(saldo.enPedido).toBe(0);
    expect(saldo.stockDisponible).toBe(20);
  });

  it('llegada parcial de pedido', () => {
    const [movimientoCompra, pedido] = crearPedido({
      sku: SKU,
      proveedorId: PROVEEDOR,
      cantidadEsperada: 20,
      usuarioId: USUARIO,
      origen: ORIGEN,
    });
    const movimientos = [movimientoCompra];
    const [movimientoLlegada] = confirmarLlegadaPedido(movimientos, pedido, {
      usuarioId: USUARIO,
      origen: ORIGEN,
      cantidadRecibida: 12,
    });
    movimientos.push(movimientoLlegada);
    const saldo = saldoDe(movimientos, SKU);
    expect(saldo.enPedido).toBe(8);
    expect(saldo.stockDisponible).toBe(12);
  });

  it('rechaza confirmar llegada de pedido ya recibido', () => {
    const [movimientoCompra, pedido] = crearPedido({
      sku: SKU,
      proveedorId: PROVEEDOR,
      cantidadEsperada: 20,
      usuarioId: USUARIO,
      origen: ORIGEN,
    });
    const movimientos = [movimientoCompra];
    const [, pedidoRecibido] = confirmarLlegadaPedido(movimientos, pedido, { usuarioId: USUARIO, origen: ORIGEN });
    expect(() => confirmarLlegadaPedido(movimientos, pedidoRecibido, { usuarioId: USUARIO, origen: ORIGEN })).toThrow(
      ErrorMaquinaEstados,
    );
  });

  it('respeta pedidoId y movimientoId pre-generados (escritura local optimista)', () => {
    const pedidoId = 'c0000000-0000-0000-0000-000000000001';
    const movimientoId = 'd0000000-0000-0000-0000-000000000002';
    const [movimiento, pedido] = crearPedido({
      sku: SKU,
      proveedorId: PROVEEDOR,
      cantidadEsperada: 5,
      usuarioId: USUARIO,
      origen: ORIGEN,
      pedidoId,
      movimientoId,
    });
    expect(pedido.id).toBe(pedidoId);
    expect(movimiento.id).toBe(movimientoId);
  });
});

describe('apartados', () => {
  let movimientos: MovimientoInventario[];

  beforeEach(() => {
    movimientos = conStockInicial(10);
  });

  it('crea apartado con anticipo válido y reserva stock', () => {
    const [movimiento, apartado] = crearApartadoValido(movimientos);
    expect(apartado.estado).toBe('activo');
    expect(movimiento.tipoMovimiento).toBe('RESERVA_APARTADO');
    expect(movimiento.referenciaId).toBe(apartado.id);
    movimientos.push(movimiento);
    const saldo = saldoDe(movimientos, SKU);
    expect(saldo.stockDisponible).toBe(7);
    expect(saldo.apartado).toBe(3);
  });

  it('vigencia por defecto es 15 días', () => {
    const [, apartado] = crearApartadoValido(movimientos, { fechaActual: '2026-07-26' });
    expect(apartado.fechaLimite).toBe('2026-08-10');
  });

  it('rechaza anticipo menor al 30 por ciento', () => {
    expect(() => crearApartadoValido(movimientos, { anticipoPagado: 10 })).toThrow(ErrorMaquinaEstados);
  });

  it('rechaza apartado sin stock suficiente', () => {
    movimientos = conStockInicial(2);
    expect(() => crearApartadoValido(movimientos, { cantidad: 3 })).toThrow(ErrorMaquinaEstados);
  });

  it('rechaza fecha límite en el pasado', () => {
    expect(() =>
      crearApartadoValido(movimientos, { fechaActual: '2026-07-26', fechaLimite: '2026-07-26' }),
    ).toThrow(ErrorMaquinaEstados);
  });

  it('liquidar apartado cierra como venta sin afectar stock disponible', () => {
    const [movimientoReserva, apartado] = crearApartadoValido(movimientos);
    movimientos.push(movimientoReserva);

    const [movimientoVenta, apartadoLiquidado] = liquidarApartado(apartado, { usuarioId: USUARIO, origen: ORIGEN });
    expect(apartadoLiquidado.estado).toBe('liquidado');
    expect(movimientoVenta.referenciaId).toBe(apartado.id);
    movimientos.push(movimientoVenta);

    const saldo = saldoDe(movimientos, SKU);
    expect(saldo.stockDisponible).toBe(7);
    expect(saldo.apartado).toBe(0);
  });

  it('rechaza liquidar apartado ya liquidado', () => {
    const [movimientoReserva, apartado] = crearApartadoValido(movimientos);
    movimientos.push(movimientoReserva);
    const [, apartadoLiquidado] = liquidarApartado(apartado, { usuarioId: USUARIO, origen: ORIGEN });
    expect(() => liquidarApartado(apartadoLiquidado, { usuarioId: USUARIO, origen: ORIGEN })).toThrow(
      ErrorMaquinaEstados,
    );
  });

  it('cancelar apartado regresa artículo a stock', () => {
    const [movimientoReserva, apartado] = crearApartadoValido(movimientos);
    movimientos.push(movimientoReserva);

    const [movimientoLiberacion, apartadoCancelado] = cancelarApartado(apartado, { usuarioId: USUARIO, origen: ORIGEN });
    expect(apartadoCancelado.estado).toBe('cancelado');
    movimientos.push(movimientoLiberacion);

    const saldo = saldoDe(movimientos, SKU);
    expect(saldo.stockDisponible).toBe(10);
    expect(saldo.apartado).toBe(0);
  });

  it('vencer apartado regresa artículo a stock', () => {
    const [movimientoReserva, apartado] = crearApartadoValido(movimientos);
    movimientos.push(movimientoReserva);

    const [movimientoLiberacion, apartadoVencido] = vencerApartado(apartado, { usuarioId: USUARIO, origen: ORIGEN });
    expect(apartadoVencido.estado).toBe('vencido');
    movimientos.push(movimientoLiberacion);

    expect(saldoDe(movimientos, SKU).stockDisponible).toBe(10);
  });

  it('rechaza cancelar apartado no activo', () => {
    const [movimientoReserva, apartado] = crearApartadoValido(movimientos);
    movimientos.push(movimientoReserva);
    const [, apartadoLiquidado] = liquidarApartado(apartado, { usuarioId: USUARIO, origen: ORIGEN });
    expect(() => cancelarApartado(apartadoLiquidado, { usuarioId: USUARIO, origen: ORIGEN })).toThrow(
      ErrorMaquinaEstados,
    );
  });

  it('respeta apartadoId y movimientoId pre-generados (escritura local optimista)', () => {
    const apartadoId = 'a0000000-0000-0000-0000-000000000001';
    const movimientoId = 'b0000000-0000-0000-0000-000000000002';
    const [movimiento, apartado] = crearApartadoValido(movimientos, { apartadoId, movimientoId });
    expect(apartado.id).toBe(apartadoId);
    expect(movimiento.id).toBe(movimientoId);
  });
});
