from fastapi import FastAPI

from src.api.rutas import router

app = FastAPI(title="Sistema de Cobro — API")
app.include_router(router)
