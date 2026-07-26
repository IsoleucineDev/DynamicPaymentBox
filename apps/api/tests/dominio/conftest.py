from uuid import uuid4

import pytest

from src.dominio import Origen


@pytest.fixture
def usuario_id():
    return uuid4()


@pytest.fixture
def cliente_id():
    return uuid4()


@pytest.fixture
def proveedor_id():
    return uuid4()


@pytest.fixture
def origen():
    return Origen.LOCAL
