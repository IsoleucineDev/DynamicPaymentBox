import time
import uuid

import jwt
import pytest
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.exc import OperationalError

from src.api import dependencias
from src.config import configuracion
from src.main import app

# Llave de prueba generada localmente — el backend verifica contra el JWKS
# real de Supabase (ES256, ver dependencias._clave_publica_para), pero los
# tests no tienen ni necesitan la llave privada real del proyecto. Se
# reemplaza esa función para que siempre devuelva esta llave pública, sin
# pegarle a red ni depender de credenciales reales.
_CLAVE_PRIVADA_PRUEBA = ec.generate_private_key(ec.SECP256R1())
_CLAVE_PRIVADA_PEM = _CLAVE_PRIVADA_PRUEBA.private_bytes(
    encoding=serialization.Encoding.PEM,
    format=serialization.PrivateFormat.PKCS8,
    encryption_algorithm=serialization.NoEncryption(),
)
_CLAVE_PUBLICA_PEM = _CLAVE_PRIVADA_PRUEBA.public_key().public_bytes(
    encoding=serialization.Encoding.PEM,
    format=serialization.PublicFormat.SubjectPublicKeyInfo,
)
dependencias._clave_publica_para = lambda token: _CLAVE_PUBLICA_PEM

engine = create_engine(configuracion.database_url)

try:
    with engine.connect():
        pass
except OperationalError:
    pytest.skip(
        "Estas pruebas de integración requieren el Postgres local corriendo "
        "(cd infra/docker && docker compose up -d) con las migraciones aplicadas.",
        allow_module_level=True,
    )


def _generar_token(
    usuario_id: uuid.UUID,
    *,
    exp_segundos: int = 3600,
    clave_privada: bytes | None = None,
) -> str:
    ahora = int(time.time())
    payload = {
        "sub": str(usuario_id),
        "aud": "authenticated",
        "iat": ahora,
        "exp": ahora + exp_segundos,
    }
    return jwt.encode(payload, clave_privada or _CLAVE_PRIVADA_PEM, algorithm="ES256")


@pytest.fixture
def cliente_api():
    return TestClient(app)


@pytest.fixture
def usuario_id():
    id_ = uuid.uuid4()
    with engine.begin() as conexion:
        conexion.execute(
            text("INSERT INTO usuarios (id, nombre, rol) VALUES (:id, 'Usuario Test', 'cajero')"),
            {"id": id_},
        )
    return id_


@pytest.fixture
def usuario_jefa_id():
    id_ = uuid.uuid4()
    with engine.begin() as conexion:
        conexion.execute(
            text("INSERT INTO usuarios (id, nombre, rol) VALUES (:id, 'Jefa Test', 'jefa')"),
            {"id": id_},
        )
    return id_


@pytest.fixture
def encabezados(usuario_id):
    return {"Authorization": f"Bearer {_generar_token(usuario_id)}"}


@pytest.fixture
def encabezados_jefa(usuario_jefa_id):
    return {"Authorization": f"Bearer {_generar_token(usuario_jefa_id)}"}


@pytest.fixture
def proveedor_id():
    id_ = uuid.uuid4()
    with engine.begin() as conexion:
        conexion.execute(
            text("INSERT INTO proveedores (id, nombre) VALUES (:id, 'Proveedor Test')"), {"id": id_}
        )
    return id_


@pytest.fixture
def cliente_id():
    id_ = uuid.uuid4()
    with engine.begin() as conexion:
        conexion.execute(text("INSERT INTO clientes (id, nombre) VALUES (:id, 'Cliente Test')"), {"id": id_})
    return id_


@pytest.fixture
def sku():
    return f"TEST-{uuid.uuid4().hex[:8].upper()}"


@pytest.fixture
def producto(sku):
    """Se crea con SQL directo (no vía la API) para no acoplar estos tests al
    endpoint de creación de productos, que se prueba aparte en test_productos.py."""
    with engine.begin() as conexion:
        conexion.execute(
            text("INSERT INTO productos (sku, nombre, precio) VALUES (:sku, 'Producto Test', 10.00)"),
            {"sku": sku},
        )
    return sku
