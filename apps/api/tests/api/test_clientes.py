import uuid


def test_crear_y_listar_cliente(cliente_api, encabezados):
    respuesta = cliente_api.post(
        "/clientes", json={"nombre": "María Pérez", "telefono": "555-1234"}, headers=encabezados
    )
    assert respuesta.status_code == 201
    cliente = respuesta.json()
    assert cliente["nombre"] == "María Pérez"
    assert cliente["telefono"] == "555-1234"

    listado = cliente_api.get("/clientes").json()
    assert any(c["id"] == cliente["id"] for c in listado)


def test_crear_cliente_sin_telefono(cliente_api, encabezados):
    respuesta = cliente_api.post("/clientes", json={"nombre": "Juan"}, headers=encabezados)
    assert respuesta.status_code == 201
    assert respuesta.json()["telefono"] is None


def test_crear_cliente_respeta_id_del_cliente_offline(cliente_api, encabezados):
    cliente_id = str(uuid.uuid4())
    respuesta = cliente_api.post(
        "/clientes", json={"id": cliente_id, "nombre": "Ana"}, headers=encabezados
    )
    assert respuesta.status_code == 201
    assert respuesta.json()["id"] == cliente_id


def test_crear_cliente_con_id_repetido_es_idempotente(cliente_api, encabezados):
    cliente_id = str(uuid.uuid4())
    payload = {"id": cliente_id, "nombre": "Ana"}

    primera = cliente_api.post("/clientes", json=payload, headers=encabezados)
    segunda = cliente_api.post("/clientes", json=payload, headers=encabezados)

    assert primera.status_code == 201
    assert segunda.status_code == 201
    assert primera.json() == segunda.json()


def test_crear_cliente_sin_header_authorization_da_401(cliente_api):
    respuesta = cliente_api.post("/clientes", json={"nombre": "Ana"})
    assert respuesta.status_code == 401
