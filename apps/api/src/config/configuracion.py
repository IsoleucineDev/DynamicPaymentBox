from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict


class Configuracion(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    modo: Literal["cloud", "local"] = "local"
    database_url: str = "postgresql+psycopg://postgres:postgres@localhost:5432/sistema_cobro"
    supabase_url: str = ""
    supabase_anon_key: str = ""
    supabase_service_role_key: str = ""
    puerto: int = 8000


configuracion = Configuracion()
