from datetime import date, timedelta
from decimal import Decimal

import pytest

from src.dominio import (
    ErrorMaquinaEstados,
    EstadoApartado,
    EstadoPedido,
    ItemVenta,
    MetodoPago,
    MovimientoInventario,
    TipoMovimiento,
    ajustar_inventario,
    cancelar_apartado,
    confirmar_llegada_pedido,
    crear_apartado,
    crear_pedido,
    crear_ticket_venta,
    liquidar_apartado,
    registrar_venta,
    saldo_de,
    vencer_apartado,
)

SKU = "DEMO-001"


def _con_stock_inicial(cantidad, usuario_id, origen):
    return [
        MovimientoInventario(
            sku=SKU,
            tipo_movimiento=TipoMovimiento.AJUSTE,
            cantidad=cantidad,
            usuario_id=usuario_id,
            origen=origen,
        )
    ]


class TestRegistrarVenta:
    def test_vende_cuando_hay_stock_suficiente(self, usuario_id, origen):
        movimientos = _con_stock_inicial(10, usuario_id, origen)
        movimiento = registrar_venta(movimientos, sku=SKU, cantidad=4, usuario_id=usuario_id, origen=origen)
        assert movimiento.tipo_movimiento == TipoMovimiento.VENTA
        assert movimiento.referencia_id is None
        movimientos.append(movimiento)
        assert saldo_de(movimientos, SKU).stock_disponible == 6

    def test_rechaza_venta_sin_stock_suficiente(self, usuario_id, origen):
        movimientos = _con_stock_inicial(2, usuario_id, origen)
        with pytest.raises(ErrorMaquinaEstados):
            registrar_venta(movimientos, sku=SKU, cantidad=3, usuario_id=usuario_id, origen=origen)

    def test_rechaza_cantidad_no_positiva(self, usuario_id, origen):
        movimientos = _con_stock_inicial(10, usuario_id, origen)
        with pytest.raises(ErrorMaquinaEstados):
            registrar_venta(movimientos, sku=SKU, cantidad=0, usuario_id=usuario_id, origen=origen)


class TestTicketVenta:
    OTRO_SKU = "DEMO-002"

    def test_ticket_con_un_articulo(self, usuario_id, origen):
        movimientos_por_sku = {SKU: _con_stock_inicial(10, usuario_id, origen)}
        venta, movimientos = crear_ticket_venta(
            movimientos_por_sku,
            items=[ItemVenta(sku=SKU, cantidad=3, precio_unitario=Decimal("50.00"))],
            metodo_pago=MetodoPago.EFECTIVO,
            usuario_id=usuario_id,
            origen=origen,
        )
        assert venta.monto_total == Decimal("150.00")
        assert len(movimientos) == 1
        assert movimientos[0].venta_id == venta.id
        assert movimientos[0].precio_unitario == Decimal("50.00")

        saldo = saldo_de(movimientos_por_sku[SKU] + movimientos, SKU)
        assert saldo.stock_disponible == 7

    def test_ticket_con_varios_articulos_distintos(self, usuario_id, origen):
        movimientos_por_sku = {
            SKU: _con_stock_inicial(10, usuario_id, origen),
            self.OTRO_SKU: [
                MovimientoInventario(
                    sku=self.OTRO_SKU,
                    tipo_movimiento=TipoMovimiento.AJUSTE,
                    cantidad=5,
                    usuario_id=usuario_id,
                    origen=origen,
                )
            ],
        }
        venta, movimientos = crear_ticket_venta(
            movimientos_por_sku,
            items=[
                ItemVenta(sku=SKU, cantidad=2, precio_unitario=Decimal("50.00")),
                ItemVenta(sku=self.OTRO_SKU, cantidad=1, precio_unitario=Decimal("30.00")),
            ],
            metodo_pago=MetodoPago.TARJETA,
            usuario_id=usuario_id,
            origen=origen,
        )
        assert venta.monto_total == Decimal("130.00")
        assert len(movimientos) == 2
        assert {m.sku for m in movimientos} == {SKU, self.OTRO_SKU}
        assert all(m.venta_id == venta.id for m in movimientos)

    def test_ticket_con_el_mismo_sku_repetido_no_permite_vender_de_mas(self, usuario_id, origen):
        """Dos líneas del mismo sku en el carrito deben validarse en
        secuencia, no cada una contra el saldo original desactualizado."""
        movimientos_por_sku = {SKU: _con_stock_inicial(5, usuario_id, origen)}
        with pytest.raises(ErrorMaquinaEstados):
            crear_ticket_venta(
                movimientos_por_sku,
                items=[
                    ItemVenta(sku=SKU, cantidad=3, precio_unitario=Decimal("50.00")),
                    ItemVenta(sku=SKU, cantidad=3, precio_unitario=Decimal("50.00")),
                ],
                metodo_pago=MetodoPago.EFECTIVO,
                usuario_id=usuario_id,
                origen=origen,
            )

    def test_ticket_sin_articulos_es_invalido(self, usuario_id, origen):
        with pytest.raises(ErrorMaquinaEstados):
            crear_ticket_venta(
                {}, items=[], metodo_pago=MetodoPago.EFECTIVO, usuario_id=usuario_id, origen=origen
            )

    def test_ticket_rechaza_articulo_sin_stock(self, usuario_id, origen):
        movimientos_por_sku = {SKU: _con_stock_inicial(1, usuario_id, origen)}
        with pytest.raises(ErrorMaquinaEstados):
            crear_ticket_venta(
                movimientos_por_sku,
                items=[ItemVenta(sku=SKU, cantidad=5, precio_unitario=Decimal("50.00"))],
                metodo_pago=MetodoPago.EFECTIVO,
                usuario_id=usuario_id,
                origen=origen,
            )


class TestAjustarInventario:
    def test_ajuste_positivo(self, usuario_id, origen):
        movimiento = ajustar_inventario([], sku=SKU, cantidad=5, usuario_id=usuario_id, origen=origen)
        assert saldo_de([movimiento], SKU).stock_disponible == 5

    def test_rechaza_ajuste_que_deja_stock_negativo(self, usuario_id, origen):
        movimientos = _con_stock_inicial(2, usuario_id, origen)
        with pytest.raises(ErrorMaquinaEstados):
            ajustar_inventario(movimientos, sku=SKU, cantidad=-5, usuario_id=usuario_id, origen=origen)

    def test_rechaza_ajuste_cero(self, usuario_id, origen):
        with pytest.raises(ErrorMaquinaEstados):
            ajustar_inventario([], sku=SKU, cantidad=0, usuario_id=usuario_id, origen=origen)


class TestPedidosProveedor:
    def test_ciclo_completo_pedido_a_stock(self, usuario_id, origen, proveedor_id):
        movimiento_compra, pedido = crear_pedido(
            sku=SKU, proveedor_id=proveedor_id, cantidad_esperada=20, usuario_id=usuario_id, origen=origen
        )
        assert pedido.estado == EstadoPedido.PENDIENTE
        movimientos = [movimiento_compra]
        assert saldo_de(movimientos, SKU).en_pedido == 20

        movimiento_llegada, pedido_actualizado = confirmar_llegada_pedido(
            movimientos, pedido, usuario_id=usuario_id, origen=origen
        )
        assert pedido_actualizado.estado == EstadoPedido.RECIBIDO
        assert movimiento_llegada.referencia_id == pedido.id
        movimientos.append(movimiento_llegada)
        saldo = saldo_de(movimientos, SKU)
        assert saldo.en_pedido == 0
        assert saldo.stock_disponible == 20

    def test_llegada_parcial_de_pedido(self, usuario_id, origen, proveedor_id):
        movimiento_compra, pedido = crear_pedido(
            sku=SKU, proveedor_id=proveedor_id, cantidad_esperada=20, usuario_id=usuario_id, origen=origen
        )
        movimientos = [movimiento_compra]
        movimiento_llegada, _ = confirmar_llegada_pedido(
            movimientos, pedido, usuario_id=usuario_id, origen=origen, cantidad_recibida=12
        )
        movimientos.append(movimiento_llegada)
        saldo = saldo_de(movimientos, SKU)
        assert saldo.en_pedido == 8
        assert saldo.stock_disponible == 12

    def test_rechaza_confirmar_llegada_de_pedido_ya_recibido(self, usuario_id, origen, proveedor_id):
        movimiento_compra, pedido = crear_pedido(
            sku=SKU, proveedor_id=proveedor_id, cantidad_esperada=20, usuario_id=usuario_id, origen=origen
        )
        movimientos = [movimiento_compra]
        _, pedido_recibido = confirmar_llegada_pedido(movimientos, pedido, usuario_id=usuario_id, origen=origen)
        with pytest.raises(ErrorMaquinaEstados):
            confirmar_llegada_pedido(movimientos, pedido_recibido, usuario_id=usuario_id, origen=origen)

    def test_rechaza_cantidad_esperada_no_positiva(self, usuario_id, origen, proveedor_id):
        with pytest.raises(ErrorMaquinaEstados):
            crear_pedido(
                sku=SKU, proveedor_id=proveedor_id, cantidad_esperada=0, usuario_id=usuario_id, origen=origen
            )


class TestApartados:
    def _crear_apartado_valido(self, movimientos, usuario_id, origen, cliente_id, **overrides):
        parametros = {
            "sku": SKU,
            "cliente_id": cliente_id,
            "cantidad": 3,
            "anticipo_pagado": Decimal("30.00"),
            "monto_total": Decimal("100.00"),
            "usuario_id": usuario_id,
            "origen": origen,
        }
        parametros.update(overrides)
        return crear_apartado(movimientos, **parametros)

    def test_crea_apartado_con_anticipo_valido_y_reserva_stock(self, usuario_id, origen, cliente_id):
        movimientos = _con_stock_inicial(10, usuario_id, origen)
        movimiento, apartado = self._crear_apartado_valido(movimientos, usuario_id, origen, cliente_id)
        assert apartado.estado == EstadoApartado.ACTIVO
        assert movimiento.tipo_movimiento == TipoMovimiento.RESERVA_APARTADO
        assert movimiento.referencia_id == apartado.id
        movimientos.append(movimiento)
        saldo = saldo_de(movimientos, SKU)
        assert saldo.stock_disponible == 7
        assert saldo.apartado == 3

    def test_vigencia_por_defecto_es_15_dias(self, usuario_id, origen, cliente_id):
        movimientos = _con_stock_inicial(10, usuario_id, origen)
        hoy = date(2026, 7, 26)
        _, apartado = self._crear_apartado_valido(
            movimientos, usuario_id, origen, cliente_id, fecha_actual=hoy
        )
        assert apartado.fecha_limite == hoy + timedelta(days=15)

    def test_rechaza_anticipo_menor_al_30_por_ciento(self, usuario_id, origen, cliente_id):
        movimientos = _con_stock_inicial(10, usuario_id, origen)
        with pytest.raises(ErrorMaquinaEstados):
            self._crear_apartado_valido(
                movimientos, usuario_id, origen, cliente_id, anticipo_pagado=Decimal("10.00")
            )

    def test_rechaza_apartado_sin_stock_suficiente(self, usuario_id, origen, cliente_id):
        movimientos = _con_stock_inicial(2, usuario_id, origen)
        with pytest.raises(ErrorMaquinaEstados):
            self._crear_apartado_valido(movimientos, usuario_id, origen, cliente_id, cantidad=3)

    def test_rechaza_fecha_limite_en_el_pasado(self, usuario_id, origen, cliente_id):
        movimientos = _con_stock_inicial(10, usuario_id, origen)
        hoy = date(2026, 7, 26)
        with pytest.raises(ErrorMaquinaEstados):
            self._crear_apartado_valido(
                movimientos, usuario_id, origen, cliente_id, fecha_actual=hoy, fecha_limite=hoy
            )

    def test_liquidar_apartado_cierra_como_venta_sin_afectar_stock_disponible(
        self, usuario_id, origen, cliente_id
    ):
        movimientos = _con_stock_inicial(10, usuario_id, origen)
        movimiento_reserva, apartado = self._crear_apartado_valido(movimientos, usuario_id, origen, cliente_id)
        movimientos.append(movimiento_reserva)

        movimiento_venta, apartado_liquidado = liquidar_apartado(apartado, usuario_id=usuario_id, origen=origen)
        assert apartado_liquidado.estado == EstadoApartado.LIQUIDADO
        assert movimiento_venta.referencia_id == apartado.id
        movimientos.append(movimiento_venta)

        saldo = saldo_de(movimientos, SKU)
        assert saldo.stock_disponible == 7
        assert saldo.apartado == 0

    def test_rechaza_liquidar_apartado_ya_liquidado(self, usuario_id, origen, cliente_id):
        movimientos = _con_stock_inicial(10, usuario_id, origen)
        movimiento_reserva, apartado = self._crear_apartado_valido(movimientos, usuario_id, origen, cliente_id)
        movimientos.append(movimiento_reserva)
        _, apartado_liquidado = liquidar_apartado(apartado, usuario_id=usuario_id, origen=origen)
        with pytest.raises(ErrorMaquinaEstados):
            liquidar_apartado(apartado_liquidado, usuario_id=usuario_id, origen=origen)

    def test_cancelar_apartado_regresa_articulo_a_stock(self, usuario_id, origen, cliente_id):
        movimientos = _con_stock_inicial(10, usuario_id, origen)
        movimiento_reserva, apartado = self._crear_apartado_valido(movimientos, usuario_id, origen, cliente_id)
        movimientos.append(movimiento_reserva)

        movimiento_liberacion, apartado_cancelado = cancelar_apartado(
            apartado, usuario_id=usuario_id, origen=origen
        )
        assert apartado_cancelado.estado == EstadoApartado.CANCELADO
        movimientos.append(movimiento_liberacion)

        saldo = saldo_de(movimientos, SKU)
        assert saldo.stock_disponible == 10
        assert saldo.apartado == 0

    def test_vencer_apartado_regresa_articulo_a_stock(self, usuario_id, origen, cliente_id):
        movimientos = _con_stock_inicial(10, usuario_id, origen)
        movimiento_reserva, apartado = self._crear_apartado_valido(movimientos, usuario_id, origen, cliente_id)
        movimientos.append(movimiento_reserva)

        movimiento_liberacion, apartado_vencido = vencer_apartado(apartado, usuario_id=usuario_id, origen=origen)
        assert apartado_vencido.estado == EstadoApartado.VENCIDO
        movimientos.append(movimiento_liberacion)

        saldo = saldo_de(movimientos, SKU)
        assert saldo.stock_disponible == 10

    def test_rechaza_cancelar_apartado_no_activo(self, usuario_id, origen, cliente_id):
        movimientos = _con_stock_inicial(10, usuario_id, origen)
        movimiento_reserva, apartado = self._crear_apartado_valido(movimientos, usuario_id, origen, cliente_id)
        movimientos.append(movimiento_reserva)
        _, apartado_liquidado = liquidar_apartado(apartado, usuario_id=usuario_id, origen=origen)
        with pytest.raises(ErrorMaquinaEstados):
            cancelar_apartado(apartado_liquidado, usuario_id=usuario_id, origen=origen)
