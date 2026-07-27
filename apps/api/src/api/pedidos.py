from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from src.api.dependencias import obtener_origen, obtener_usuario_actual
from src.api.esquemas import ConfirmarLlegadaCrear, PedidoCrear, PedidoRespuesta
from src.dominio import EstadoPedido, Origen, confirmar_llegada_pedido, crear_pedido
from src.infraestructura import pedidos as repo_pedidos
from src.infraestructura.db import obtener_sesion
from src.infraestructura.ledger import (
    bloquear_producto_para_escritura,
    insertar_movimiento,
    obtener_movimiento_por_id,
    obtener_movimientos,
)

router = APIRouter(prefix="/pedidos", tags=["pedidos"])


@router.post("", response_model=PedidoRespuesta, status_code=201)
def crear_pedido_endpoint(
    payload: PedidoCrear,
    sesion: Session = Depends(obtener_sesion),
    usuario_id=Depends(obtener_usuario_actual),
    origen: Origen = Depends(obtener_origen),
):
    if payload.id:
        existente = repo_pedidos.obtener_pedido(sesion, payload.id)
        if existente is not None:
            return existente

    bloquear_producto_para_escritura(sesion, payload.sku)
    movimiento, pedido = crear_pedido(
        sku=payload.sku,
        proveedor_id=payload.proveedor_id,
        cantidad_esperada=payload.cantidad_esperada,
        usuario_id=usuario_id,
        origen=origen,
        fecha_estimada_llegada=payload.fecha_estimada_llegada,
        pedido_id=payload.id,
        movimiento_id=payload.movimiento_id,
    )
    repo_pedidos.crear_pedido(sesion, pedido)
    insertar_movimiento(sesion, movimiento)
    return pedido


@router.post("/{pedido_id}/confirmar-llegada", response_model=PedidoRespuesta)
def confirmar_llegada_endpoint(
    pedido_id: UUID,
    payload: ConfirmarLlegadaCrear,
    sesion: Session = Depends(obtener_sesion),
    usuario_id=Depends(obtener_usuario_actual),
    origen: Origen = Depends(obtener_origen),
):
    pedido = repo_pedidos.obtener_pedido(sesion, pedido_id, bloquear=True)
    if pedido is None:
        raise HTTPException(status_code=404, detail=f"Pedido '{pedido_id}' no encontrado.")

    if payload.movimiento_id and obtener_movimiento_por_id(sesion, payload.movimiento_id) is not None:
        return pedido

    bloquear_producto_para_escritura(sesion, pedido.sku)
    movimientos = obtener_movimientos(sesion, pedido.sku)
    movimiento, pedido_actualizado = confirmar_llegada_pedido(
        movimientos,
        pedido,
        usuario_id=usuario_id,
        origen=origen,
        cantidad_recibida=payload.cantidad_recibida,
        movimiento_id=payload.movimiento_id,
    )
    insertar_movimiento(sesion, movimiento)
    repo_pedidos.actualizar_estado_pedido(
        sesion, pedido.id, pedido_actualizado.estado, pedido_actualizado.cantidad_recibida
    )
    return pedido_actualizado


@router.get("", response_model=list[PedidoRespuesta])
def listar_pedidos_endpoint(
    estado: EstadoPedido | None = None, sesion: Session = Depends(obtener_sesion)
):
    return repo_pedidos.listar_pedidos(sesion, estado=estado)
