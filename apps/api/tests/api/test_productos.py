import uuid

from tests.api.conftest import _generar_token


def test_crear_y_obtener_producto(cliente_api, encabezados_jefa, sku):
    respuesta = cliente_api.post(
        "/productos",
        json={"sku": sku, "nombre": "Playera", "precio": "199.90", "stock_minimo": 2},
        headers=encabezados_jefa,
    )
    assert respuesta.status_code == 201
    cuerpo = respuesta.json()
    assert cuerpo["sku"] == sku
    assert cuerpo["saldo"] == {"stock_disponible": 0, "en_pedido": 0, "apartado": 0}

    respuesta = cliente_api.get(f"/productos/{sku}")
    assert respuesta.status_code == 200
    assert respuesta.json()["nombre"] == "Playera"


def test_crear_producto_duplicado_da_409(cliente_api, encabezados_jefa, sku):
    payload = {"sku": sku, "nombre": "Playera", "precio": "199.90"}
    cliente_api.post("/productos", json=payload, headers=encabezados_jefa)
    respuesta = cliente_api.post("/productos", json=payload, headers=encabezados_jefa)
    assert respuesta.status_code == 409


def test_obtener_producto_inexistente_da_404(cliente_api):
    respuesta = cliente_api.get("/productos/NO-EXISTE-XYZ")
    assert respuesta.status_code == 404


def test_crear_producto_sin_header_authorization_da_401(cliente_api, sku):
    respuesta = cliente_api.post("/productos", json={"sku": sku, "nombre": "Playera", "precio": "199.90"})
    assert respuesta.status_code == 401


def test_crear_producto_con_usuario_inexistente_da_401(cliente_api, sku):
    token = _generar_token(uuid.uuid4())
    respuesta = cliente_api.post(
        "/productos",
        json={"sku": sku, "nombre": "Playera", "precio": "199.90"},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert respuesta.status_code == 401


def test_crear_producto_con_token_firma_invalida_da_401(cliente_api, usuario_id, sku):
    token = _generar_token(usuario_id, clave="otra-clave-distinta-de-al-menos-32-bytes-de-largo")
    respuesta = cliente_api.post(
        "/productos",
        json={"sku": sku, "nombre": "Playera", "precio": "199.90"},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert respuesta.status_code == 401


def test_crear_producto_con_token_expirado_da_401(cliente_api, usuario_id, sku):
    token = _generar_token(usuario_id, exp_segundos=-10)
    respuesta = cliente_api.post(
        "/productos",
        json={"sku": sku, "nombre": "Playera", "precio": "199.90"},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert respuesta.status_code == 401


def test_crear_producto_con_rol_cajero_da_403(cliente_api, encabezados, sku):
    respuesta = cliente_api.post(
        "/productos",
        json={"sku": sku, "nombre": "Playera", "precio": "199.90"},
        headers=encabezados,
    )
    assert respuesta.status_code == 403
