from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from src.api.dependencias import obtener_origen, obtener_usuario_actual
from src.api.esquemas import VentaCrear, VentaRespuesta
from src.dominio import ItemVenta, Origen, crear_ticket_venta
from src.infraestructura import ventas as repo_ventas
from src.infraestructura.db import obtener_sesion
from src.infraestructura.ledger import (
    bloquear_productos_para_escritura,
    insertar_movimientos,
    obtener_movimientos_por_skus,
    obtener_movimientos_por_venta,
)

router = APIRouter(tags=["ventas"])


@router.post("/ventas", response_model=VentaRespuesta, status_code=201)
def crear_venta_endpoint(
    payload: VentaCrear,
    sesion: Session = Depends(obtener_sesion),
    usuario_id=Depends(obtener_usuario_actual),
    origen: Origen = Depends(obtener_origen),
):
    if payload.id:
        venta_existente = repo_ventas.obtener_venta(sesion, payload.id)
        if venta_existente is not None:
            items = obtener_movimientos_por_venta(sesion, payload.id)
            return VentaRespuesta(
                id=venta_existente.id,
                metodo_pago=venta_existente.metodo_pago,
                monto_total=venta_existente.monto_total,
                timestamp=venta_existente.timestamp,
                items=items,
            )

    skus = [item.sku for item in payload.items]
    bloquear_productos_para_escritura(sesion, skus)
    movimientos_por_sku = obtener_movimientos_por_skus(sesion, skus)

    venta, movimientos = crear_ticket_venta(
        movimientos_por_sku,
        items=[
            ItemVenta(
                sku=i.sku,
                cantidad=i.cantidad,
                precio_unitario=i.precio_unitario,
                movimiento_id=i.movimiento_id,
            )
            for i in payload.items
        ],
        metodo_pago=payload.metodo_pago,
        usuario_id=usuario_id,
        origen=origen,
        venta_id=payload.id,
    )

    repo_ventas.crear_venta(sesion, venta)
    insertar_movimientos(sesion, movimientos)
    return VentaRespuesta(
        id=venta.id,
        metodo_pago=venta.metodo_pago,
        monto_total=venta.monto_total,
        timestamp=venta.timestamp,
        items=movimientos,
    )
