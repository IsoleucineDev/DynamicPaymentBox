from contextlib import asynccontextmanager
from datetime import datetime

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.interval import IntervalTrigger
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from src.api import (
    apartados,
    clientes,
    conflictos,
    inventario,
    pedidos,
    productos,
    proveedores,
    tareas,
    ventas,
)
from src.api.rutas import router as router_salud
from src.config import configuracion
from src.dominio import ErrorMaquinaEstados
from src.infraestructura.ledger import ProductoNoEncontrado
from src.tareas_periodicas import vencer_apartados_caducados


@asynccontextmanager
async def lifespan(app: FastAPI):
    scheduler = AsyncIOScheduler()
    if configuracion.tareas_programadas_activas:
        # next_run_time=ahora: corre una vez al arrancar, no espera todo el
        # intervalo la primera vez. APScheduler ejecuta callables síncronos
        # (vencer_apartados_caducados usa SQLAlchemy síncrono) en su propio
        # executor — no hace falta envolver nada para que conviva con el
        # resto de la app, que es async.
        scheduler.add_job(
            vencer_apartados_caducados,
            trigger=IntervalTrigger(hours=configuracion.intervalo_horas_vencer_apartados),
            next_run_time=datetime.now(),
            id="vencer_apartados_caducados",
        )
        scheduler.start()
    yield
    if scheduler.running:
        scheduler.shutdown()


app = FastAPI(title="Sistema de Cobro — API", lifespan=lifespan)

app.include_router(router_salud)
app.include_router(productos.router)
app.include_router(ventas.router)
app.include_router(inventario.router)
app.include_router(pedidos.router)
app.include_router(apartados.router)
app.include_router(conflictos.router)
app.include_router(clientes.router)
app.include_router(proveedores.router)
app.include_router(tareas.router)


@app.exception_handler(ErrorMaquinaEstados)
def manejar_error_maquina_estados(request: Request, exc: ErrorMaquinaEstados) -> JSONResponse:
    return JSONResponse(status_code=409, content={"detail": str(exc)})


@app.exception_handler(ProductoNoEncontrado)
def manejar_producto_no_encontrado(request: Request, exc: ProductoNoEncontrado) -> JSONResponse:
    return JSONResponse(status_code=404, content={"detail": str(exc)})
