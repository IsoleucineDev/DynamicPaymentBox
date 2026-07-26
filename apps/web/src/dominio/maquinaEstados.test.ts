import { beforeEach, describe, expect, it } from 'vitest';
import { nuevoMovimiento, type MovimientoInventario } from './entidades';
import {
  ErrorMaquinaEstados,
  ajustarInventario,
  cancelarApartado,
  confirmarLlegadaPedido,
  crearApartado,
  crearPedido,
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
});
