from worker.topico import Topico

from conftest import TEXTO_TOPICO as TEXTO

def test_le_frontmatter_corpo_e_hierarquia(tmp_path, criar_topico):
    t = Topico.carregar(criar_topico(tmp_path), raiz=tmp_path / "trilhas")
    assert t.id == "1-serie/cinematica/velocidade-media"
    assert t.dados["apostila"] == "pedida"
    assert t.dados["orientacao_apostila"].startswith("Use o exemplo")
    assert t.corpo.strip() == "Corpo antigo."
    assert t.modulo == "Cinemática" and t.trilha == "1ª série"


def test_troca_apostila_e_corpo_sem_mexer_no_resto(tmp_path, criar_topico):
    arq = criar_topico(tmp_path)
    t = Topico.carregar(arq, raiz=tmp_path / "trilhas")
    t.apostila = "rascunho"
    t.corpo = "## Novo\n\nTexto com $v$.\n"
    t.salvar()
    novo = arq.read_text(encoding="utf-8")
    esperado = TEXTO.replace("apostila: pedida  # pedido do Professor", "apostila: rascunho").replace(
        "Corpo antigo.\n", "## Novo\n\nTexto com $v$.\n")
    assert novo == esperado
    assert not list(arq.parent.glob("*.tmp"))


def test_sem_mudar_corpo_so_troca_a_linha(tmp_path, criar_topico):
    arq = criar_topico(tmp_path)
    t = Topico.carregar(arq, raiz=tmp_path / "trilhas")
    t.apostila = "falhou"
    t.salvar()
    assert arq.read_text(encoding="utf-8") == TEXTO.replace("apostila: pedida  # pedido do Professor",
                                                            "apostila: falhou")
