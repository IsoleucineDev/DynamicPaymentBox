from sqlalchemy import text
from sqlalchemy.orm import Session

from src.dominio import Producto, SaldoInventario


def _fila_a_producto(fila) -> Producto:
    return Producto(
        sku=fila["sku"],
        nombre=fila["nombre"],
        precio=fila["precio"],
        descripcion=fila["descripcion"],
        categoria=fila["categoria"],
        foto_url=fila["foto_url"],
        stock_minimo=fila["stock_minimo"],
        activo=fila["activo"],
    )


def crear_producto(sesion: Session, producto: Producto) -> None:
    sesion.execute(
        text(
            """
            INSERT INTO productos (sku, nombre, descripcion, categoria, precio, foto_url, stock_minimo, activo)
            VALUES (:sku, :nombre, :descripcion, :categoria, :precio, :foto_url, :stock_minimo, :activo)
            """
        ),
        {
            "sku": producto.sku,
            "nombre": producto.nombre,
            "descripcion": producto.descripcion,
            "categoria": producto.categoria,
            "precio": producto.precio,
            "foto_url": producto.foto_url,
            "stock_minimo": producto.stock_minimo,
            "activo": producto.activo,
        },
    )


def obtener_producto(sesion: Session, sku: str) -> Producto | None:
    fila = sesion.execute(
        text("SELECT * FROM productos WHERE sku = :sku"), {"sku": sku}
    ).mappings().first()
    return _fila_a_producto(fila) if fila else None


def listar_productos(sesion: Session, *, solo_activos: bool = True) -> list[Producto]:
    consulta = "SELECT * FROM productos"
    if solo_activos:
        consulta += " WHERE activo = true"
    consulta += " ORDER BY nombre"
    filas = sesion.execute(text(consulta)).mappings().all()
    return [_fila_a_producto(fila) for fila in filas]


def obtener_saldo(sesion: Session, sku: str) -> SaldoInventario:
    fila = sesion.execute(
        text("SELECT * FROM saldos_inventario WHERE sku = :sku"), {"sku": sku}
    ).mappings().first()
    if fila is None:
        return SaldoInventario(sku=sku)
    return SaldoInventario(
        sku=fila["sku"],
        stock_disponible=fila["stock_disponible"],
        en_pedido=fila["en_pedido"],
        apartado=fila["apartado"],
    )
