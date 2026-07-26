from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from src.api.dependencias import obtener_origen, obtener_usuario_actual
from src.api.esquemas import ApartadoCrear, ApartadoRespuesta
from src.dominio import (
    EstadoApartado,
    Origen,
    cancelar_apartado,
    crear_apartado,
    liquidar_apartado,
    vencer_apartado,
)
from src.infraestructura import apartados as repo_apartados
from src.infraestructura.db import obtener_sesion
from src.infraestructura.ledger import (
    bloquear_producto_para_escritura,
    insertar_movimiento,
    obtener_movimientos,
)

router = APIRouter(prefix="/apartados", tags=["apartados"])


def _apartado_o_404(sesion: Session, apartado_id: UUID):
    apartado = repo_apartados.obtener_apartado(sesion, apartado_id, bloquear=True)
    if apartado is None:
        raise HTTPException(status_code=404, detail=f"Apartado '{apartado_id}' no encontrado.")
    return apartado


@router.post("", response_model=ApartadoRespuesta, status_code=201)
def crear_apartado_endpoint(
    payload: ApartadoCrear,
    sesion: Session = Depends(obtener_sesion),
    usuario_id=Depends(obtener_usuario_actual),
    origen: Origen = Depends(obtener_origen),
):
    bloquear_producto_para_escritura(sesion, payload.sku)
    movimientos = obtener_movimientos(sesion, payload.sku)
    movimiento, apartado = crear_apartado(
        movimientos,
        sku=payload.sku,
        cliente_id=payload.cliente_id,
        cantidad=payload.cantidad,
        anticipo_pagado=payload.anticipo_pagado,
        monto_total=payload.monto_total,
        usuario_id=usuario_id,
        origen=origen,
        fecha_limite=payload.fecha_limite,
    )
    repo_apartados.crear_apartado(sesion, apartado)
    insertar_movimiento(sesion, movimiento)
    return apartado


@router.post("/{apartado_id}/liquidar", response_model=ApartadoRespuesta)
def liquidar_apartado_endpoint(
    apartado_id: UUID,
    sesion: Session = Depends(obtener_sesion),
    usuario_id=Depends(obtener_usuario_actual),
    origen: Origen = Depends(obtener_origen),
):
    apartado = _apartado_o_404(sesion, apartado_id)
    movimiento, apartado_actualizado = liquidar_apartado(apartado, usuario_id=usuario_id, origen=origen)
    insertar_movimiento(sesion, movimiento)
    repo_apartados.actualizar_estado_apartado(sesion, apartado.id, apartado_actualizado.estado)
    return apartado_actualizado


@router.post("/{apartado_id}/cancelar", response_model=ApartadoRespuesta)
def cancelar_apartado_endpoint(
    apartado_id: UUID,
    sesion: Session = Depends(obtener_sesion),
    usuario_id=Depends(obtener_usuario_actual),
    origen: Origen = Depends(obtener_origen),
):
    apartado = _apartado_o_404(sesion, apartado_id)
    movimiento, apartado_actualizado = cancelar_apartado(apartado, usuario_id=usuario_id, origen=origen)
    insertar_movimiento(sesion, movimiento)
    repo_apartados.actualizar_estado_apartado(sesion, apartado.id, apartado_actualizado.estado)
    return apartado_actualizado


@router.post("/{apartado_id}/vencer", response_model=ApartadoRespuesta)
def vencer_apartado_endpoint(
    apartado_id: UUID,
    sesion: Session = Depends(obtener_sesion),
    usuario_id=Depends(obtener_usuario_actual),
    origen: Origen = Depends(obtener_origen),
):
    """Pensado para que lo dispare un job programado al pasar la fecha límite
    (Fase 9), no para uso directo desde la caja."""
    apartado = _apartado_o_404(sesion, apartado_id)
    movimiento, apartado_actualizado = vencer_apartado(apartado, usuario_id=usuario_id, origen=origen)
    insertar_movimiento(sesion, movimiento)
    repo_apartados.actualizar_estado_apartado(sesion, apartado.id, apartado_actualizado.estado)
    return apartado_actualizado


@router.get("", response_model=list[ApartadoRespuesta])
def listar_apartados_endpoint(
    estado: EstadoApartado | None = None, sesion: Session = Depends(obtener_sesion)
):
    return repo_apartados.listar_apartados(sesion, estado=estado)
