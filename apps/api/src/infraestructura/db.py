from contextlib import contextmanager

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from src.config import configuracion

engine = create_engine(configuracion.database_url, pool_pre_ping=True)
SesionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)


@contextmanager
def sesion_bd():
    """Confirma la transacción al salir del bloque sin errores; si se lanza
    cualquier excepción (incluyendo ErrorMaquinaEstados), revierte antes de
    propagarla. Para código que no corre dentro de un request de FastAPI
    (ej. src/tareas_periodicas.py) y por eso no puede usar la dependencia
    obtener_sesion de abajo."""
    sesion = SesionLocal()
    try:
        yield sesion
        sesion.commit()
    except Exception:
        sesion.rollback()
        raise
    finally:
        sesion.close()


def obtener_sesion():
    """Misma semántica que sesion_bd, expuesta como dependencia de FastAPI."""
    with sesion_bd() as sesion:
        yield sesion
