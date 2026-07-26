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
    supabase_jwt_secret: str = ""
    puerto: int = 8000


configuracion = Configuracion()
