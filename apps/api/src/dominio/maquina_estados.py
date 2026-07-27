"""Máquina de estados de inventario.

Cada función es un comando: valida las reglas de negocio contra el saldo
derivado del ledger recibido y, si son válidas, devuelve el/los eventos
nuevos a anexar (más, cuando aplica, la entidad de apartado/pedido
actualizada). Ninguna función muta el ledger recibido ni hace I/O — quien
llame a esto decide cómo persistir el resultado (Postgres cloud o local).
"""

from __future__ import annotations

from collections.abc import Iterable
from dataclasses import dataclass, replace
from datetime import date, timedelta
from decimal import Decimal
from uuid import UUID, uuid4

from .entidades import (
    Apartado,
    EstadoApartado,
    EstadoPedido,
    MetodoPago,
    MovimientoInventario,
    Origen,
    PedidoProveedor,
    TipoMovimiento,
    Venta,
)
from .saldos import saldo_de

PORCENTAJE_ANTICIPO_MINIMO = Decimal("0.30")
DIAS_VIGENCIA_APARTADO_DEFAULT = 15


class ErrorMaquinaEstados(Exception):
    """Se lanza cuando un comando viola una regla de la máquina de estados de inventario."""


def registrar_venta(
    movimientos: Iterable[MovimientoInventario],
    *,
    sku: str,
    cantidad: int,
    usuario_id: UUID,
    origen: Origen,
    movimiento_id: UUID | None = None,
) -> MovimientoInventario:
    """Venta directa de mostrador: descuenta de stock_disponible.

    `movimiento_id` se acepta para que un cliente offline (PWA) pueda pasar
    el id que ya generó localmente — si el backend generara uno distinto, la
    fila optimista local nunca se reconciliaría con la que baja de PowerSync
    y el movimiento quedaría duplicado en el saldo calculado en el cliente.
    """
    if cantidad <= 0:
        raise ErrorMaquinaEstados("La cantidad de una venta debe ser mayor a cero.")

    saldo = saldo_de(movimientos, sku)
    if saldo.stock_disponible < cantidad:
        raise ErrorMaquinaEstados(
            f"Stock insuficiente para {sku}: disponible {saldo.stock_disponible}, se pidieron {cantidad}."
        )

    return MovimientoInventario(
        **({"id": movimiento_id} if movimiento_id else {}),
        sku=sku,
        tipo_movimiento=TipoMovimiento.VENTA,
        cantidad=cantidad,
        usuario_id=usuario_id,
        origen=origen,
    )


@dataclass(frozen=True)
class ItemVenta:
    sku: str
    cantidad: int
    precio_unitario: Decimal
    movimiento_id: UUID | None = None


def crear_ticket_venta(
    movimientos_por_sku: dict[str, Iterable[MovimientoInventario]],
    *,
    items: list[ItemVenta],
    metodo_pago: MetodoPago,
    usuario_id: UUID,
    origen: Origen,
    venta_id: UUID | None = None,
) -> tuple[Venta, list[MovimientoInventario]]:
    """Venta de mostrador con uno o más artículos: un ticket (`Venta`) más un
    movimiento VENTA por artículo, todos referenciando el mismo venta_id.

    `movimientos_por_sku` debe traer, para cada sku que aparezca en `items`,
    el ledger completo de ese sku (para poder validar stock). Se acumulan los
    movimientos ya creados dentro del propio ticket antes de validar el
    siguiente artículo — si no, dos líneas del mismo sku en el carrito
    podrían "ver" el mismo saldo desactualizado y permitir vender de más.
    """
    if not items:
        raise ErrorMaquinaEstados("Una venta debe tener al menos un artículo.")

    venta_id = venta_id or uuid4()
    movimientos_acumulados: dict[str, list[MovimientoInventario]] = {
        sku: list(movimientos) for sku, movimientos in movimientos_por_sku.items()
    }
    movimientos_nuevos: list[MovimientoInventario] = []
    monto_total = Decimal(0)

    for item in items:
        ledger_sku = movimientos_acumulados.setdefault(item.sku, [])
        movimiento = registrar_venta(
            ledger_sku,
            sku=item.sku,
            cantidad=item.cantidad,
            usuario_id=usuario_id,
            origen=origen,
            movimiento_id=item.movimiento_id,
        )
        movimiento = replace(movimiento, venta_id=venta_id, precio_unitario=item.precio_unitario)
        ledger_sku.append(movimiento)
        movimientos_nuevos.append(movimiento)
        monto_total += item.precio_unitario * item.cantidad

    venta = Venta(
        id=venta_id,
        metodo_pago=metodo_pago,
        monto_total=monto_total,
        usuario_id=usuario_id,
        origen=origen,
    )
    return venta, movimientos_nuevos


def ajustar_inventario(
    movimientos: Iterable[MovimientoInventario],
    *,
    sku: str,
    cantidad: int,
    usuario_id: UUID,
    origen: Origen,
    movimiento_id: UUID | None = None,
) -> MovimientoInventario:
    """Corrección manual de stock. `cantidad` puede ser negativa (única excepción)."""
    if cantidad == 0:
        raise ErrorMaquinaEstados("La cantidad de un ajuste no puede ser cero.")

    saldo = saldo_de(movimientos, sku)
    if saldo.stock_disponible + cantidad < 0:
        raise ErrorMaquinaEstados(
            f"El ajuste dejaría el stock de {sku} en negativo "
            f"(disponible {saldo.stock_disponible}, ajuste {cantidad})."
        )

    return MovimientoInventario(
        **({"id": movimiento_id} if movimiento_id else {}),
        sku=sku,
        tipo_movimiento=TipoMovimiento.AJUSTE,
        cantidad=cantidad,
        usuario_id=usuario_id,
        origen=origen,
    )


def crear_pedido(
    *,
    sku: str,
    proveedor_id: UUID,
    cantidad_esperada: int,
    usuario_id: UUID,
    origen: Origen,
    fecha_estimada_llegada: date | None = None,
    pedido_id: UUID | None = None,
    movimiento_id: UUID | None = None,
) -> tuple[MovimientoInventario, PedidoProveedor]:
    if cantidad_esperada <= 0:
        raise ErrorMaquinaEstados("La cantidad esperada de un pedido debe ser mayor a cero.")

    pedido = PedidoProveedor(
        id=pedido_id or uuid4(),
        sku=sku,
        proveedor_id=proveedor_id,
        cantidad_esperada=cantidad_esperada,
        fecha_estimada_llegada=fecha_estimada_llegada,
        estado=EstadoPedido.PENDIENTE,
    )
    movimiento = MovimientoInventario(
        **({"id": movimiento_id} if movimiento_id else {}),
        sku=sku,
        tipo_movimiento=TipoMovimiento.COMPRA,
        cantidad=cantidad_esperada,
        usuario_id=usuario_id,
        origen=origen,
        referencia_id=pedido.id,
    )
    return movimiento, pedido


def confirmar_llegada_pedido(
    movimientos: Iterable[MovimientoInventario],
    pedido: PedidoProveedor,
    *,
    usuario_id: UUID,
    origen: Origen,
    cantidad_recibida: int | None = None,
    movimiento_id: UUID | None = None,
) -> tuple[MovimientoInventario, PedidoProveedor]:
    """Mueve mercancía de PEDIDO a STOCK. Admite llegada parcial vía cantidad_recibida."""
    if pedido.estado not in (EstadoPedido.PENDIENTE, EstadoPedido.EN_TRANSITO):
        raise ErrorMaquinaEstados(
            f"No se puede confirmar la llegada de un pedido en estado '{pedido.estado.value}'."
        )

    cantidad = cantidad_recibida if cantidad_recibida is not None else pedido.cantidad_esperada
    if cantidad <= 0:
        raise ErrorMaquinaEstados("La cantidad recibida debe ser mayor a cero.")

    saldo = saldo_de(movimientos, pedido.sku)
    if saldo.en_pedido < cantidad:
        raise ErrorMaquinaEstados(
            f"El pedido {pedido.id} no tiene {cantidad} unidades en tránsito "
            f"para {pedido.sku} (en pedido: {saldo.en_pedido})."
        )

    movimiento = MovimientoInventario(
        **({"id": movimiento_id} if movimiento_id else {}),
        sku=pedido.sku,
        tipo_movimiento=TipoMovimiento.LLEGADA_PEDIDO,
        cantidad=cantidad,
        usuario_id=usuario_id,
        origen=origen,
        referencia_id=pedido.id,
    )
    pedido_actualizado = replace(pedido, estado=EstadoPedido.RECIBIDO, cantidad_recibida=cantidad)
    return movimiento, pedido_actualizado


def crear_apartado(
    movimientos: Iterable[MovimientoInventario],
    *,
    sku: str,
    cliente_id: UUID,
    cantidad: int,
    anticipo_pagado: Decimal,
    monto_total: Decimal,
    usuario_id: UUID,
    origen: Origen,
    fecha_actual: date | None = None,
    fecha_limite: date | None = None,
    apartado_id: UUID | None = None,
    movimiento_id: UUID | None = None,
) -> tuple[MovimientoInventario, Apartado]:
    """Cliente aparta con anticipo: reserva stock y crea el registro de apartado.

    Reglas por defecto (confirmadas): anticipo mínimo 30% del monto total,
    vigencia de 15 días naturales si no se especifica fecha_limite.
    """
    if cantidad <= 0:
        raise ErrorMaquinaEstados("La cantidad de un apartado debe ser mayor a cero.")
    if monto_total <= 0:
        raise ErrorMaquinaEstados("El monto total de un apartado debe ser mayor a cero.")

    anticipo_minimo = monto_total * PORCENTAJE_ANTICIPO_MINIMO
    if anticipo_pagado < anticipo_minimo:
        raise ErrorMaquinaEstados(
            f"El anticipo ({anticipo_pagado}) es menor al mínimo requerido "
            f"({anticipo_minimo}, {PORCENTAJE_ANTICIPO_MINIMO:.0%} del total)."
        )

    saldo = saldo_de(movimientos, sku)
    if saldo.stock_disponible < cantidad:
        raise ErrorMaquinaEstados(
            f"Stock insuficiente para apartar {sku}: disponible {saldo.stock_disponible}, se pidieron {cantidad}."
        )

    # date.today() (no UTC) a propósito: "hoy" para la vigencia de un apartado
    # es el día calendario de la tienda, no el día UTC.
    fecha_actual = fecha_actual or date.today()  # noqa: DTZ011
    fecha_limite = fecha_limite or (fecha_actual + timedelta(days=DIAS_VIGENCIA_APARTADO_DEFAULT))
    if fecha_limite <= fecha_actual:
        raise ErrorMaquinaEstados("La fecha límite de un apartado debe ser posterior a hoy.")

    apartado = Apartado(
        id=apartado_id or uuid4(),
        sku=sku,
        cliente_id=cliente_id,
        cantidad=cantidad,
        anticipo_pagado=anticipo_pagado,
        monto_total=monto_total,
        fecha_limite=fecha_limite,
        estado=EstadoApartado.ACTIVO,
    )
    movimiento = MovimientoInventario(
        **({"id": movimiento_id} if movimiento_id else {}),
        sku=sku,
        tipo_movimiento=TipoMovimiento.RESERVA_APARTADO,
        cantidad=cantidad,
        usuario_id=usuario_id,
        origen=origen,
        referencia_id=apartado.id,
    )
    return movimiento, apartado


def liquidar_apartado(
    apartado: Apartado,
    *,
    usuario_id: UUID,
    origen: Origen,
    movimiento_id: UUID | None = None,
) -> tuple[MovimientoInventario, Apartado]:
    """Cliente paga el resto: cierra el apartado como venta, sin tocar stock_disponible
    (ya se había descontado al reservar)."""
    if apartado.estado != EstadoApartado.ACTIVO:
        raise ErrorMaquinaEstados(
            f"Solo se puede liquidar un apartado activo (estado actual: '{apartado.estado.value}')."
        )

    movimiento = MovimientoInventario(
        **({"id": movimiento_id} if movimiento_id else {}),
        sku=apartado.sku,
        tipo_movimiento=TipoMovimiento.VENTA,
        cantidad=apartado.cantidad,
        usuario_id=usuario_id,
        origen=origen,
        referencia_id=apartado.id,
    )
    apartado_actualizado = replace(apartado, estado=EstadoApartado.LIQUIDADO)
    return movimiento, apartado_actualizado


def _liberar_apartado(
    apartado: Apartado,
    *,
    usuario_id: UUID,
    origen: Origen,
    nuevo_estado: EstadoApartado,
    movimiento_id: UUID | None = None,
) -> tuple[MovimientoInventario, Apartado]:
    if apartado.estado != EstadoApartado.ACTIVO:
        raise ErrorMaquinaEstados(
            f"Solo se puede liberar un apartado activo (estado actual: '{apartado.estado.value}')."
        )

    movimiento = MovimientoInventario(
        **({"id": movimiento_id} if movimiento_id else {}),
        sku=apartado.sku,
        tipo_movimiento=TipoMovimiento.LIBERACION_APARTADO,
        cantidad=apartado.cantidad,
        usuario_id=usuario_id,
        origen=origen,
        referencia_id=apartado.id,
    )
    apartado_actualizado = replace(apartado, estado=nuevo_estado)
    return movimiento, apartado_actualizado


def cancelar_apartado(
    apartado: Apartado, *, usuario_id: UUID, origen: Origen, movimiento_id: UUID | None = None
) -> tuple[MovimientoInventario, Apartado]:
    """El cliente cancela antes de pagar el resto: el artículo regresa a stock.
    El anticipo no se reembolsa automáticamente (queda registrado para decisión manual)."""
    return _liberar_apartado(
        apartado,
        usuario_id=usuario_id,
        origen=origen,
        nuevo_estado=EstadoApartado.CANCELADO,
        movimiento_id=movimiento_id,
    )


def vencer_apartado(
    apartado: Apartado, *, usuario_id: UUID, origen: Origen, movimiento_id: UUID | None = None
) -> tuple[MovimientoInventario, Apartado]:
    """Se cumplió la fecha límite sin liquidar: el artículo regresa a stock.
    El anticipo no se reembolsa automáticamente (queda registrado para decisión manual)."""
    return _liberar_apartado(
        apartado,
        usuario_id=usuario_id,
        origen=origen,
        nuevo_estado=EstadoApartado.VENCIDO,
        movimiento_id=movimiento_id,
    )
