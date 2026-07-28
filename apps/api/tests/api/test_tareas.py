import uuid


def test_crear_y_listar_tarea(cliente_api, encabezados_jefa, usuario_id):
    respuesta = cliente_api.post(
        "/tareas",
        json={
            "tipo": "operativa",
            "descripcion": "Llamar al cliente cuando llegue su pedido",
            "asignado_a": str(usuario_id),
            "fecha": "2026-08-01",
        },
        headers=encabezados_jefa,
    )
    assert respuesta.status_code == 201
    tarea = respuesta.json()
    assert tarea["tipo"] == "operativa"
    assert tarea["asignado_a"] == str(usuario_id)
    assert tarea["completada"] is False
    assert tarea["completada_en"] is None

    listado = cliente_api.get("/tareas", params={"asignado_a": str(usuario_id)}).json()
    assert any(t["id"] == tarea["id"] for t in listado)


def test_crear_tarea_con_rol_cajero_da_403(cliente_api, encabezados, usuario_id):
    respuesta = cliente_api.post(
        "/tareas",
        json={
            "tipo": "inventario",
            "descripcion": "Surtir el aparador",
            "asignado_a": str(usuario_id),
            "fecha": "2026-08-01",
        },
        headers=encabezados,
    )
    assert respuesta.status_code == 403


def test_crear_tarea_con_id_repetido_es_idempotente(cliente_api, encabezados_jefa, usuario_id):
    tarea_id = str(uuid.uuid4())
    payload = {
        "id": tarea_id,
        "tipo": "operativa",
        "descripcion": "Tarea de prueba",
        "asignado_a": str(usuario_id),
        "fecha": "2026-08-01",
    }
    primera = cliente_api.post("/tareas", json=payload, headers=encabezados_jefa)
    segunda = cliente_api.post("/tareas", json=payload, headers=encabezados_jefa)

    assert primera.status_code == 201
    assert segunda.status_code == 201
    assert primera.json() == segunda.json()


def test_completar_tarea(cliente_api, encabezados, encabezados_jefa, usuario_id):
    tarea = cliente_api.post(
        "/tareas",
        json={
            "tipo": "operativa",
            "descripcion": "Tarea de prueba",
            "asignado_a": str(usuario_id),
            "fecha": "2026-08-01",
        },
        headers=encabezados_jefa,
    ).json()

    respuesta = cliente_api.post(f"/tareas/{tarea['id']}/completar", headers=encabezados)
    assert respuesta.status_code == 200
    cuerpo = respuesta.json()
    assert cuerpo["completada"] is True
    assert cuerpo["completada_en"] is not None


def test_completar_tarea_inexistente_da_404(cliente_api, encabezados):
    respuesta = cliente_api.post(f"/tareas/{uuid.uuid4()}/completar", headers=encabezados)
    assert respuesta.status_code == 404


def test_listar_tareas_filtra_por_asignado(cliente_api, encabezados_jefa, usuario_id, usuario_jefa_id):
    cliente_api.post(
        "/tareas",
        json={
            "tipo": "operativa",
            "descripcion": "Para el cajero",
            "asignado_a": str(usuario_id),
            "fecha": "2026-08-01",
        },
        headers=encabezados_jefa,
    )
    cliente_api.post(
        "/tareas",
        json={
            "tipo": "operativa",
            "descripcion": "Para la jefa",
            "asignado_a": str(usuario_jefa_id),
            "fecha": "2026-08-01",
        },
        headers=encabezados_jefa,
    )

    listado = cliente_api.get("/tareas", params={"asignado_a": str(usuario_id)}).json()
    assert all(t["asignado_a"] == str(usuario_id) for t in listado)
    assert any(t["descripcion"] == "Para el cajero" for t in listado)
    assert not any(t["descripcion"] == "Para la jefa" for t in listado)
