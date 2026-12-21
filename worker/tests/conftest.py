from pathlib import Path

import pytest

FIXTURES = Path(__file__).parent / "fixtures"


@pytest.fixture
def fixture_texto():
    return lambda nome: (FIXTURES / nome).read_text(encoding="utf-8")


@pytest.fixture(autouse=True)
def dados_temporarios(tmp_path, monkeypatch):
    """Nenhum teste escreve em ~/.local/share/minhas-aulas."""
    from worker import config

    monkeypatch.setattr(config, "DADOS", tmp_path / "dados")
    return tmp_path / "dados"
