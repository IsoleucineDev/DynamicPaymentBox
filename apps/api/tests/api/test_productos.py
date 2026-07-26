import uuid


def test_crear_y_obtener_producto(cliente_api, encabezados, sku):
    respuesta = cliente_api.post(
        "/productos",
        json={"sku": sku, "nombre": "Playera", "precio": "199.90", "stock_minimo": 2},
        headers=encabezados,
    )
    assert respuesta.status_code == 201
    cuerpo = respuesta.json()
    assert cuerpo["sku"] == sku
    assert cuerpo["saldo"] == {"stock_disponible": 0, "en_pedido": 0, "apartado": 0}

    respuesta = cliente_api.get(f"/productos/{sku}")
    assert respuesta.status_code == 200
    assert respuesta.json()["nombre"] == "Playera"


def test_crear_producto_duplicado_da_409(cliente_api, encabezados, sku):
    payload = {"sku": sku, "nombre": "Playera", "precio": "199.90"}
    cliente_api.post("/productos", json=payload, headers=encabezados)
    respuesta = cliente_api.post("/productos", json=payload, headers=encabezados)
    assert respuesta.status_code == 409


def test_obtener_producto_inexistente_da_404(cliente_api):
    respuesta = cliente_api.get("/productos/NO-EXISTE-XYZ")
    assert respuesta.status_code == 404


def test_crear_producto_sin_header_usuario_da_422(cliente_api, sku):
    respuesta = cliente_api.post("/productos", json={"sku": sku, "nombre": "Playera", "precio": "199.90"})
    assert respuesta.status_code == 422


def test_crear_producto_con_usuario_inexistente_da_401(cliente_api, sku):
    respuesta = cliente_api.post(
        "/productos",
        json={"sku": sku, "nombre": "Playera", "precio": "199.90"},
        headers={"X-Usuario-Id": str(uuid.uuid4())},
    )
    assert respuesta.status_code == 401
