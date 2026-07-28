from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from src.api.dependencias import obtener_usuario_actual, requerir_jefa
from src.api.esquemas import TareaCrear, TareaRespuesta
from src.infraestructura import tareas as repo_tareas
from src.infraestructura.db import obtener_sesion

router = APIRouter(prefix="/tareas", tags=["tareas"])


@router.post("", response_model=TareaRespuesta, status_code=201)
def crear_tarea_endpoint(
    payload: TareaCrear,
    sesion: Session = Depends(obtener_sesion),
    usuario_id=Depends(requerir_jefa),
):
    if payload.id:
        existente = repo_tareas.obtener_tarea(sesion, payload.id)
        if existente is not None:
            return existente

    return repo_tareas.crear_tarea(
        sesion,
        id=payload.id or uuid4(),
        tipo=payload.tipo,
        descripcion=payload.descripcion,
        sku=payload.sku,
        pedido_id=payload.pedido_id,
        asignado_a=payload.asignado_a,
        asignado_por=usuario_id,
        fecha=payload.fecha,
    )


@router.post("/{tarea_id}/completar", response_model=TareaRespuesta)
def completar_tarea_endpoint(
    tarea_id: UUID,
    sesion: Session = Depends(obtener_sesion),
    usuario_id=Depends(obtener_usuario_actual),
):
    if not repo_tareas.marcar_completada(sesion, tarea_id, True):
        raise HTTPException(status_code=404, detail=f"Tarea '{tarea_id}' no encontrada.")
    return repo_tareas.obtener_tarea(sesion, tarea_id)


@router.get("", response_model=list[TareaRespuesta])
def listar_tareas_endpoint(asignado_a: UUID | None = None, sesion: Session = Depends(obtener_sesion)):
    return repo_tareas.listar_tareas(sesion, asignado_a=asignado_a)
