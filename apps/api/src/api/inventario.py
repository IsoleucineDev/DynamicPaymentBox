from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from src.api.dependencias import obtener_origen, obtener_usuario_actual
from src.api.esquemas import AjusteCrear, MovimientoRespuesta, VentaCrear
from src.dominio import Origen, ajustar_inventario, registrar_venta
from src.infraestructura.db import obtener_sesion
from src.infraestructura.ledger import (
    bloquear_producto_para_escritura,
    insertar_movimiento,
    obtener_movimiento_por_id,
    obtener_movimientos,
)

router = APIRouter(tags=["inventario"])


@router.post("/ventas", response_model=MovimientoRespuesta, status_code=201)
def crear_venta(
    payload: VentaCrear,
    sesion: Session = Depends(obtener_sesion),
    usuario_id=Depends(obtener_usuario_actual),
    origen: Origen = Depends(obtener_origen),
):
    if payload.movimiento_id:
        existente = obtener_movimiento_por_id(sesion, payload.movimiento_id)
        if existente is not None:
            return existente

    bloquear_producto_para_escritura(sesion, payload.sku)
    movimientos = obtener_movimientos(sesion, payload.sku)
    movimiento = registrar_venta(
        movimientos,
        sku=payload.sku,
        cantidad=payload.cantidad,
        usuario_id=usuario_id,
        origen=origen,
        movimiento_id=payload.movimiento_id,
    )
    insertar_movimiento(sesion, movimiento)
    return movimiento


@router.post("/inventario/ajustes", response_model=MovimientoRespuesta, status_code=201)
def crear_ajuste(
    payload: AjusteCrear,
    sesion: Session = Depends(obtener_sesion),
    usuario_id=Depends(obtener_usuario_actual),
    origen: Origen = Depends(obtener_origen),
):
    if payload.movimiento_id:
        existente = obtener_movimiento_por_id(sesion, payload.movimiento_id)
        if existente is not None:
            return existente

    bloquear_producto_para_escritura(sesion, payload.sku)
    movimientos = obtener_movimientos(sesion, payload.sku)
    movimiento = ajustar_inventario(
        movimientos,
        sku=payload.sku,
        cantidad=payload.cantidad,
        usuario_id=usuario_id,
        origen=origen,
        movimiento_id=payload.movimiento_id,
    )
    insertar_movimiento(sesion, movimiento)
    return movimiento
