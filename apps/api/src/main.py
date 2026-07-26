from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from src.api import apartados, clientes, conflictos, inventario, pedidos, productos, proveedores, ventas
from src.api.rutas import router as router_salud
from src.dominio import ErrorMaquinaEstados
from src.infraestructura.ledger import ProductoNoEncontrado

app = FastAPI(title="Sistema de Cobro — API")

app.include_router(router_salud)
app.include_router(productos.router)
app.include_router(ventas.router)
app.include_router(inventario.router)
app.include_router(pedidos.router)
app.include_router(apartados.router)
app.include_router(conflictos.router)
app.include_router(clientes.router)
app.include_router(proveedores.router)


@app.exception_handler(ErrorMaquinaEstados)
def manejar_error_maquina_estados(request: Request, exc: ErrorMaquinaEstados) -> JSONResponse:
    return JSONResponse(status_code=409, content={"detail": str(exc)})


@app.exception_handler(ProductoNoEncontrado)
def manejar_producto_no_encontrado(request: Request, exc: ProductoNoEncontrado) -> JSONResponse:
    return JSONResponse(status_code=404, content={"detail": str(exc)})
