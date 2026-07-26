from uuid import UUID

from sqlalchemy import text
from sqlalchemy.orm import Session

from src.dominio import MovimientoInventario, Origen, TipoMovimiento


class ProductoNoEncontrado(Exception):
    pass


def bloquear_producto_para_escritura(sesion: Session, sku: str) -> None:
    """Serializa escrituras concurrentes de inventario sobre el mismo SKU:
    toma un lock de fila sobre `productos` que cualquier otra transacción que
    intente escribir el mismo sku debe esperar a que se libere. Debe llamarse
    ANTES de leer el ledger, para que quien esperó relea el estado ya
    actualizado por la transacción que iba primero."""
    fila = sesion.execute(
        text("SELECT sku FROM productos WHERE sku = :sku FOR UPDATE"),
        {"sku": sku},
    ).first()
    if fila is None:
        raise ProductoNoEncontrado(f"El producto '{sku}' no existe.")


def obtener_movimientos(sesion: Session, sku: str) -> list[MovimientoInventario]:
    filas = (
        sesion.execute(
            text(
                """
                SELECT id, sku, tipo_movimiento, cantidad, "timestamp",
                       usuario_id, origen, referencia_id
                FROM movimientos_inventario
                WHERE sku = :sku
                ORDER BY "timestamp"
                """
            ),
            {"sku": sku},
        )
        .mappings()
        .all()
    )
    return [
        MovimientoInventario(
            id=fila["id"],
            sku=fila["sku"],
            tipo_movimiento=TipoMovimiento(fila["tipo_movimiento"]),
            cantidad=fila["cantidad"],
            timestamp=fila["timestamp"],
            usuario_id=fila["usuario_id"],
            origen=Origen(fila["origen"]),
            referencia_id=fila["referencia_id"],
        )
        for fila in filas
    ]


def obtener_movimiento_por_id(sesion: Session, movimiento_id: UUID) -> MovimientoInventario | None:
    """Para hacer idempotentes las reescrituras: el conector de PowerSync
    puede reintentar la misma operación (con el mismo id) si se cae la
    respuesta de un intento anterior que sí se aplicó."""
    fila = (
        sesion.execute(
            text(
                """
                SELECT id, sku, tipo_movimiento, cantidad, "timestamp",
                       usuario_id, origen, referencia_id
                FROM movimientos_inventario
                WHERE id = :id
                """
            ),
            {"id": movimiento_id},
        )
        .mappings()
        .first()
    )
    if fila is None:
        return None
    return MovimientoInventario(
        id=fila["id"],
        sku=fila["sku"],
        tipo_movimiento=TipoMovimiento(fila["tipo_movimiento"]),
        cantidad=fila["cantidad"],
        timestamp=fila["timestamp"],
        usuario_id=fila["usuario_id"],
        origen=Origen(fila["origen"]),
        referencia_id=fila["referencia_id"],
    )


def insertar_movimiento(sesion: Session, movimiento: MovimientoInventario) -> None:
    sesion.execute(
        text(
            """
            INSERT INTO movimientos_inventario
                (id, sku, tipo_movimiento, cantidad, "timestamp", usuario_id, origen, referencia_id)
            VALUES
                (:id, :sku, :tipo_movimiento, :cantidad, :timestamp, :usuario_id, :origen, :referencia_id)
            """
        ),
        {
            "id": movimiento.id,
            "sku": movimiento.sku,
            "tipo_movimiento": movimiento.tipo_movimiento.value,
            "cantidad": movimiento.cantidad,
            "timestamp": movimiento.timestamp,
            "usuario_id": movimiento.usuario_id,
            "origen": movimiento.origen.value,
            "referencia_id": movimiento.referencia_id,
        },
    )
