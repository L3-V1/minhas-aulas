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


TEXTO_TOPICO = """---
titulo: "Velocidade média"
resumo: "Quanto se anda por unidade de tempo."
ordem: 2
apostila: pedida  # pedido do Professor
orientacao_apostila: "Use o exemplo do ônibus escolar."
aulas: []
animacoes_citadas: []
---

Corpo antigo.
"""


def _criar_topico(tmp_path, texto=TEXTO_TOPICO):
    pasta = tmp_path / "trilhas/1-serie/cinematica"
    pasta.mkdir(parents=True)
    (pasta / "modulo.md").write_text('---\ntitulo: "Cinemática"\nordem: 1\n---\n', encoding="utf-8")
    (pasta.parent / "trilha.md").write_text('---\ntitulo: "1ª série"\ndescricao: "d"\nordem: 1\n---\n',
                                            encoding="utf-8")
    arq = pasta / "velocidade-media.md"
    arq.write_text(texto, encoding="utf-8")
    return arq


@pytest.fixture
def criar_topico():
    return _criar_topico
