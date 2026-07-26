import uuid


def test_crear_y_listar_proveedor(cliente_api, encabezados):
    respuesta = cliente_api.post(
        "/proveedores", json={"nombre": "Textiles del Norte", "contacto": "555-9876"}, headers=encabezados
    )
    assert respuesta.status_code == 201
    proveedor = respuesta.json()
    assert proveedor["nombre"] == "Textiles del Norte"
    assert proveedor["contacto"] == "555-9876"

    listado = cliente_api.get("/proveedores").json()
    assert any(p["id"] == proveedor["id"] for p in listado)


def test_crear_proveedor_sin_contacto(cliente_api, encabezados):
    respuesta = cliente_api.post("/proveedores", json={"nombre": "Proveedor X"}, headers=encabezados)
    assert respuesta.status_code == 201
    assert respuesta.json()["contacto"] is None


def test_crear_proveedor_con_id_repetido_es_idempotente(cliente_api, encabezados):
    proveedor_id = str(uuid.uuid4())
    payload = {"id": proveedor_id, "nombre": "Proveedor Y"}

    primera = cliente_api.post("/proveedores", json=payload, headers=encabezados)
    segunda = cliente_api.post("/proveedores", json=payload, headers=encabezados)

    assert primera.status_code == 201
    assert segunda.status_code == 201
    assert primera.json() == segunda.json()


def test_crear_proveedor_sin_header_authorization_da_401(cliente_api):
    respuesta = cliente_api.post("/proveedores", json={"nombre": "Proveedor Z"})
    assert respuesta.status_code == 401
