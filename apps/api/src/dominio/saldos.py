"""Cálculo de saldos derivados del ledger.

Réplica en Python, celda por celda, de la vista SQL `saldos_inventario`
(packages/esquema-db/migraciones/versions/0001_esquema_inicial.py). Existen
dos copias de esta lógica a propósito: la vista se usa para lecturas rápidas
en la base de datos, y esta versión permite calcular saldos en memoria del
lado del cliente offline, sin depender de Postgres. Si se agrega un tipo de
movimiento nuevo hay que actualizar ambas.
"""

from __future__ import annotations

from collections.abc import Iterable

from .entidades import MovimientoInventario, SaldoInventario, TipoMovimiento


def calcular_saldos(movimientos: Iterable[MovimientoInventario]) -> dict[str, SaldoInventario]:
    saldos: dict[str, SaldoInventario] = {}

    for movimiento in movimientos:
        saldo = saldos.setdefault(movimiento.sku, SaldoInventario(sku=movimiento.sku))

        if movimiento.tipo_movimiento == TipoMovimiento.LLEGADA_PEDIDO:
            saldo.stock_disponible += movimiento.cantidad
            saldo.en_pedido -= movimiento.cantidad
        elif movimiento.tipo_movimiento == TipoMovimiento.LIBERACION_APARTADO:
            saldo.stock_disponible += movimiento.cantidad
            saldo.apartado -= movimiento.cantidad
        elif movimiento.tipo_movimiento == TipoMovimiento.AJUSTE:
            saldo.stock_disponible += movimiento.cantidad
        elif movimiento.tipo_movimiento == TipoMovimiento.VENTA:
            if movimiento.referencia_id is not None:
                saldo.apartado -= movimiento.cantidad
            else:
                saldo.stock_disponible -= movimiento.cantidad
        elif movimiento.tipo_movimiento == TipoMovimiento.RESERVA_APARTADO:
            saldo.stock_disponible -= movimiento.cantidad
            saldo.apartado += movimiento.cantidad
        elif movimiento.tipo_movimiento == TipoMovimiento.COMPRA:
            saldo.en_pedido += movimiento.cantidad

    return saldos


def saldo_de(movimientos: Iterable[MovimientoInventario], sku: str) -> SaldoInventario:
    return calcular_saldos(movimientos).get(sku, SaldoInventario(sku=sku))
