from uuid import uuid4

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from src.api.dependencias import obtener_usuario_actual
from src.api.esquemas import ClienteCrear, ClienteRespuesta
from src.infraestructura import clientes as repo_clientes
from src.infraestructura.db import obtener_sesion

router = APIRouter(prefix="/clientes", tags=["clientes"])


@router.post("", response_model=ClienteRespuesta, status_code=201)
def crear_cliente_endpoint(
    payload: ClienteCrear,
    sesion: Session = Depends(obtener_sesion),
    usuario_id=Depends(obtener_usuario_actual),
):
    if payload.id:
        existente = repo_clientes.obtener_cliente(sesion, payload.id)
        if existente is not None:
            return existente

    return repo_clientes.crear_cliente(
        sesion, id=payload.id or uuid4(), nombre=payload.nombre, telefono=payload.telefono
    )


@router.get("", response_model=list[ClienteRespuesta])
def listar_clientes_endpoint(sesion: Session = Depends(obtener_sesion)):
    return repo_clientes.listar_clientes(sesion)
