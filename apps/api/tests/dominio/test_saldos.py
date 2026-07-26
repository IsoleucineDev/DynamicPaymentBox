from uuid import uuid4

import pytest

from src.dominio import (
    MovimientoInventario,
    TipoMovimiento,
    calcular_saldos,
    saldo_de,
)


def _mov(sku, tipo, cantidad, usuario_id, origen, referencia_id=None):
    return MovimientoInventario(
        sku=sku,
        tipo_movimiento=tipo,
        cantidad=cantidad,
        usuario_id=usuario_id,
        origen=origen,
        referencia_id=referencia_id,
    )


def test_sku_sin_movimientos_tiene_saldo_cero():
    saldo = saldo_de([], "DEMO-001")
    assert saldo.stock_disponible == 0
    assert saldo.en_pedido == 0
    assert saldo.apartado == 0


def test_ajuste_positivo_incrementa_stock(usuario_id, origen):
    movimientos = [_mov("DEMO-001", TipoMovimiento.AJUSTE, 10, usuario_id, origen)]
    saldo = saldo_de(movimientos, "DEMO-001")
    assert saldo.stock_disponible == 10


def test_ajuste_negativo_decrementa_stock(usuario_id, origen):
    movimientos = [
        _mov("DEMO-001", TipoMovimiento.AJUSTE, 10, usuario_id, origen),
        _mov("DEMO-001", TipoMovimiento.AJUSTE, -3, usuario_id, origen),
    ]
    assert saldo_de(movimientos, "DEMO-001").stock_disponible == 7


def test_compra_y_llegada_mueven_de_pedido_a_stock(usuario_id, origen):
    movimientos = [
        _mov("DEMO-001", TipoMovimiento.COMPRA, 20, usuario_id, origen),
    ]
    saldo = saldo_de(movimientos, "DEMO-001")
    assert saldo.en_pedido == 20
    assert saldo.stock_disponible == 0

    movimientos.append(_mov("DEMO-001", TipoMovimiento.LLEGADA_PEDIDO, 20, usuario_id, origen))
    saldo = saldo_de(movimientos, "DEMO-001")
    assert saldo.en_pedido == 0
    assert saldo.stock_disponible == 20


def test_reserva_apartado_mueve_de_stock_a_apartado(usuario_id, origen):
    movimientos = [
        _mov("DEMO-001", TipoMovimiento.AJUSTE, 10, usuario_id, origen),
        _mov("DEMO-001", TipoMovimiento.RESERVA_APARTADO, 3, usuario_id, origen),
    ]
    saldo = saldo_de(movimientos, "DEMO-001")
    assert saldo.stock_disponible == 7
    assert saldo.apartado == 3


def test_venta_sin_referencia_descuenta_stock_directo(usuario_id, origen):
    movimientos = [
        _mov("DEMO-001", TipoMovimiento.AJUSTE, 10, usuario_id, origen),
        _mov("DEMO-001", TipoMovimiento.VENTA, 4, usuario_id, origen),
    ]
    saldo = saldo_de(movimientos, "DEMO-001")
    assert saldo.stock_disponible == 6
    assert saldo.apartado == 0


def test_venta_con_referencia_liquida_apartado_sin_tocar_stock(usuario_id, origen):
    apartado_id = uuid4()
    movimientos = [
        _mov("DEMO-001", TipoMovimiento.AJUSTE, 10, usuario_id, origen),
        _mov(
            "DEMO-001", TipoMovimiento.RESERVA_APARTADO, 3, usuario_id, origen, referencia_id=apartado_id
        ),
        _mov("DEMO-001", TipoMovimiento.VENTA, 3, usuario_id, origen, referencia_id=apartado_id),
    ]
    saldo = saldo_de(movimientos, "DEMO-001")
    assert saldo.stock_disponible == 7
    assert saldo.apartado == 0


def test_liberacion_apartado_regresa_a_stock(usuario_id, origen):
    apartado_id = uuid4()
    movimientos = [
        _mov("DEMO-001", TipoMovimiento.AJUSTE, 10, usuario_id, origen),
        _mov(
            "DEMO-001", TipoMovimiento.RESERVA_APARTADO, 3, usuario_id, origen, referencia_id=apartado_id
        ),
        _mov(
            "DEMO-001",
            TipoMovimiento.LIBERACION_APARTADO,
            3,
            usuario_id,
            origen,
            referencia_id=apartado_id,
        ),
    ]
    saldo = saldo_de(movimientos, "DEMO-001")
    assert saldo.stock_disponible == 10
    assert saldo.apartado == 0


def test_calcular_saldos_separa_por_sku(usuario_id, origen):
    movimientos = [
        _mov("A", TipoMovimiento.AJUSTE, 5, usuario_id, origen),
        _mov("B", TipoMovimiento.AJUSTE, 8, usuario_id, origen),
    ]
    saldos = calcular_saldos(movimientos)
    assert saldos["A"].stock_disponible == 5
    assert saldos["B"].stock_disponible == 8


def test_movimiento_ajuste_cantidad_cero_es_invalido(usuario_id, origen):
    with pytest.raises(ValueError):
        _mov("DEMO-001", TipoMovimiento.AJUSTE, 0, usuario_id, origen)


def test_movimiento_venta_cantidad_no_positiva_es_invalido(usuario_id, origen):
    with pytest.raises(ValueError):
        _mov("DEMO-001", TipoMovimiento.VENTA, 0, usuario_id, origen)
    with pytest.raises(ValueError):
        _mov("DEMO-001", TipoMovimiento.VENTA, -1, usuario_id, origen)
