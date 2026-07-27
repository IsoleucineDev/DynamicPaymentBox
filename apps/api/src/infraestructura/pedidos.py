from uuid import UUID

from sqlalchemy import text
from sqlalchemy.orm import Session

from src.dominio import EstadoPedido, PedidoProveedor


def _fila_a_pedido(fila) -> PedidoProveedor:
    return PedidoProveedor(
        id=fila["id"],
        sku=fila["sku"],
        proveedor_id=fila["proveedor_id"],
        cantidad_esperada=fila["cantidad_esperada"],
        fecha_estimada_llegada=fila["fecha_estimada_llegada"],
        estado=EstadoPedido(fila["estado"]),
        cantidad_recibida=fila["cantidad_recibida"],
    )


def crear_pedido(sesion: Session, pedido: PedidoProveedor) -> None:
    sesion.execute(
        text(
            """
            INSERT INTO pedidos_proveedor
                (id, sku, proveedor_id, cantidad_esperada, fecha_estimada_llegada, estado)
            VALUES
                (:id, :sku, :proveedor_id, :cantidad_esperada, :fecha_estimada_llegada, :estado)
            """
        ),
        {
            "id": pedido.id,
            "sku": pedido.sku,
            "proveedor_id": pedido.proveedor_id,
            "cantidad_esperada": pedido.cantidad_esperada,
            "fecha_estimada_llegada": pedido.fecha_estimada_llegada,
            "estado": pedido.estado.value,
        },
    )


def obtener_pedido(sesion: Session, pedido_id: UUID, *, bloquear: bool = False) -> PedidoProveedor | None:
    consulta = "SELECT * FROM pedidos_proveedor WHERE id = :id"
    if bloquear:
        consulta += " FOR UPDATE"
    fila = sesion.execute(text(consulta), {"id": pedido_id}).mappings().first()
    return _fila_a_pedido(fila) if fila else None


def actualizar_estado_pedido(
    sesion: Session,
    pedido_id: UUID,
    nuevo_estado: EstadoPedido,
    cantidad_recibida: int | None = None,
) -> None:
    sesion.execute(
        text(
            "UPDATE pedidos_proveedor SET estado = :estado, cantidad_recibida = :cantidad_recibida "
            "WHERE id = :id"
        ),
        {"estado": nuevo_estado.value, "cantidad_recibida": cantidad_recibida, "id": pedido_id},
    )


def listar_pedidos(sesion: Session, *, estado: EstadoPedido | None = None) -> list[PedidoProveedor]:
    consulta = "SELECT * FROM pedidos_proveedor"
    parametros = {}
    if estado is not None:
        consulta += " WHERE estado = :estado"
        parametros["estado"] = estado.value
    consulta += " ORDER BY fecha_estimada_llegada NULLS LAST"
    filas = sesion.execute(text(consulta), parametros).mappings().all()
    return [_fila_a_pedido(fila) for fila in filas]
