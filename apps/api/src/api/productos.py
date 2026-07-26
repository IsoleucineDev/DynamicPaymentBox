from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from src.api.dependencias import obtener_usuario_actual
from src.api.esquemas import ProductoCrear, ProductoRespuesta, SaldoRespuesta
from src.dominio import Producto
from src.infraestructura import productos as repo_productos
from src.infraestructura.db import obtener_sesion

router = APIRouter(prefix="/productos", tags=["productos"])


def _a_respuesta(producto: Producto, saldo) -> ProductoRespuesta:
    return ProductoRespuesta(
        sku=producto.sku,
        nombre=producto.nombre,
        precio=producto.precio,
        descripcion=producto.descripcion,
        categoria=producto.categoria,
        foto_url=producto.foto_url,
        stock_minimo=producto.stock_minimo,
        activo=producto.activo,
        saldo=SaldoRespuesta(
            stock_disponible=saldo.stock_disponible,
            en_pedido=saldo.en_pedido,
            apartado=saldo.apartado,
        ),
    )


@router.post("", response_model=ProductoRespuesta, status_code=201)
def crear_producto(
    payload: ProductoCrear,
    sesion: Session = Depends(obtener_sesion),
    usuario_id=Depends(obtener_usuario_actual),
) -> ProductoRespuesta:
    if repo_productos.obtener_producto(sesion, payload.sku) is not None:
        raise HTTPException(status_code=409, detail=f"Ya existe un producto con sku '{payload.sku}'.")

    producto = Producto(**payload.model_dump())
    repo_productos.crear_producto(sesion, producto)
    saldo = repo_productos.obtener_saldo(sesion, producto.sku)
    return _a_respuesta(producto, saldo)


@router.get("", response_model=list[ProductoRespuesta])
def listar_productos(
    solo_activos: bool = True, sesion: Session = Depends(obtener_sesion)
) -> list[ProductoRespuesta]:
    productos = repo_productos.listar_productos(sesion, solo_activos=solo_activos)
    return [_a_respuesta(p, repo_productos.obtener_saldo(sesion, p.sku)) for p in productos]


@router.get("/{sku}", response_model=ProductoRespuesta)
def obtener_producto(sku: str, sesion: Session = Depends(obtener_sesion)) -> ProductoRespuesta:
    producto = repo_productos.obtener_producto(sesion, sku)
    if producto is None:
        raise HTTPException(status_code=404, detail=f"Producto '{sku}' no encontrado.")
    saldo = repo_productos.obtener_saldo(sesion, sku)
    return _a_respuesta(producto, saldo)
