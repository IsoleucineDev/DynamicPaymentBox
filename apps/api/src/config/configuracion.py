from pydantic_settings import BaseSettings, SettingsConfigDict


class Configuracion(BaseSettings):
    """El backend corre en un solo lugar (la nube, sobre Supabase Postgres).
    El nodo offline es la PWA misma (SQLite embebida vía PowerSync), no una
    segunda instancia de este backend — ver docs/despliegue.md."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+psycopg://postgres:postgres@localhost:5432/sistema_cobro"
    supabase_url: str = ""
    supabase_anon_key: str = ""
    supabase_service_role_key: str = ""
    # URL del JWKS del proyecto Supabase (Project Settings -> API -> JWT
    # Settings) — proyectos nuevos firman con llaves asimétricas (ES256) en
    # vez de un secreto compartido HS256, así que se verifica contra este
    # endpoint en vez de un "JWT Secret" fijo.
    supabase_jwks_url: str = ""
    puerto: int = 8000
    # Apagado por default a propósito: local y tests nunca lo prenden, así
    # el job de vencer apartados (Fase 9) no tiene efectos secundarios en
    # la suite ni en un arranque normal de desarrollo. En producción se
    # pone en true — ver docs/despliegue.md.
    tareas_programadas_activas: bool = False
    intervalo_horas_vencer_apartados: int = 24


configuracion = Configuracion()
