from fastapi import APIRouter

from src.config import configuracion

router = APIRouter()


@router.get("/salud")
def salud():
    return {"estado": "ok", "modo": configuracion.modo}
