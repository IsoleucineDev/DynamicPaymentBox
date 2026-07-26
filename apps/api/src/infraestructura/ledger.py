from uuid import UUID

from sqlalchemy import text
from sqlalchemy.orm import Session

from src.dominio import MovimientoInventario, Origen, TipoMovimiento

_COLUMNAS_MOVIMIENTO = """
    id, sku, tipo_movimiento, cantidad, "timestamp", usuario_id, origen,
    referencia_id, venta_id, precio_unitario
"""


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


def bloquear_productos_para_escritura(sesion: Session, skus: list[str]) -> None:
    """Igual que bloquear_producto_para_escritura, pero para un ticket con
    varios artículos. Bloquea siempre en el mismo orden (alfabético) para que
    dos tickets que comparten productos, en cualquier orden que los agreguen
    al carrito, no puedan hacer deadlock esperándose en círculo."""
    for sku in sorted(set(skus)):
        bloquear_producto_para_escritura(sesion, sku)


def _fila_a_movimiento(fila) -> MovimientoInventario:
    return MovimientoInventario(
        id=fila["id"],
        sku=fila["sku"],
        tipo_movimiento=TipoMovimiento(fila["tipo_movimiento"]),
        cantidad=fila["cantidad"],
        timestamp=fila["timestamp"],
        usuario_id=fila["usuario_id"],
        origen=Origen(fila["origen"]),
        referencia_id=fila["referencia_id"],
        venta_id=fila["venta_id"],
        precio_unitario=fila["precio_unitario"],
    )


def obtener_movimientos(sesion: Session, sku: str) -> list[MovimientoInventario]:
    filas = (
        sesion.execute(
            text(
                f"""
                SELECT {_COLUMNAS_MOVIMIENTO}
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
    return [_fila_a_movimiento(fila) for fila in filas]


def obtener_movimientos_por_skus(sesion: Session, skus: list[str]) -> dict[str, list[MovimientoInventario]]:
    """Para tickets con varios artículos: un round-trip para todos los skus
    en vez de uno por artículo."""
    skus_unicos = sorted(set(skus))
    if not skus_unicos:
        return {}
    filas = (
        sesion.execute(
            text(
                f"""
                SELECT {_COLUMNAS_MOVIMIENTO}
                FROM movimientos_inventario
                WHERE sku = ANY(:skus)
                ORDER BY "timestamp"
                """
            ),
            {"skus": skus_unicos},
        )
        .mappings()
        .all()
    )
    resultado: dict[str, list[MovimientoInventario]] = {sku: [] for sku in skus_unicos}
    for fila in filas:
        resultado[fila["sku"]].append(_fila_a_movimiento(fila))
    return resultado


def obtener_movimientos_por_venta(sesion: Session, venta_id: UUID) -> list[MovimientoInventario]:
    filas = (
        sesion.execute(
            text(
                f"""
                SELECT {_COLUMNAS_MOVIMIENTO}
                FROM movimientos_inventario
                WHERE venta_id = :venta_id
                ORDER BY "timestamp"
                """
            ),
            {"venta_id": venta_id},
        )
        .mappings()
        .all()
    )
    return [_fila_a_movimiento(fila) for fila in filas]


def obtener_movimiento_por_id(sesion: Session, movimiento_id: UUID) -> MovimientoInventario | None:
    """Para hacer idempotentes las reescrituras: el conector de PowerSync
    puede reintentar la misma operación (con el mismo id) si se cae la
    respuesta de un intento anterior que sí se aplicó."""
    fila = (
        sesion.execute(
            text(f"SELECT {_COLUMNAS_MOVIMIENTO} FROM movimientos_inventario WHERE id = :id"),
            {"id": movimiento_id},
        )
        .mappings()
        .first()
    )
    return _fila_a_movimiento(fila) if fila else None


def insertar_movimiento(sesion: Session, movimiento: MovimientoInventario) -> None:
    sesion.execute(
        text(
            """
            INSERT INTO movimientos_inventario
                (id, sku, tipo_movimiento, cantidad, "timestamp", usuario_id, origen,
                 referencia_id, venta_id, precio_unitario)
            VALUES
                (:id, :sku, :tipo_movimiento, :cantidad, :timestamp, :usuario_id, :origen,
                 :referencia_id, :venta_id, :precio_unitario)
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
            "venta_id": movimiento.venta_id,
            "precio_unitario": movimiento.precio_unitario,
        },
    )


def insertar_movimientos(sesion: Session, movimientos: list[MovimientoInventario]) -> None:
    for movimiento in movimientos:
        insertar_movimiento(sesion, movimiento)
