from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from src.config import configuracion

engine = create_engine(configuracion.database_url, pool_pre_ping=True)
SesionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)


def obtener_sesion():
    """Confirma la transacción si el request termina sin errores; si se lanza
    cualquier excepción (incluyendo ErrorMaquinaEstados), revierte antes de
    propagarla — así ninguna ruta necesita llamar commit/rollback a mano."""
    sesion = SesionLocal()
    try:
        yield sesion
        sesion.commit()
    except Exception:
        sesion.rollback()
        raise
    finally:
        sesion.close()
