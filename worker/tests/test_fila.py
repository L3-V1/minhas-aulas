import fcntl
import json
import os
import subprocess
from datetime import datetime, timedelta
from pathlib import Path

import pytest

from worker import config, fila
from worker.animacao import Animacao
from worker.claude import LimitePausado
from worker.producao import FalhaProducao
from worker.topico import Topico

from conftest import TEXTO_TOPICO

AGORA = datetime(2026, 12, 21, 10, 0).astimezone()


def git(repo, *args, data=None):
    env = dict(os.environ)
    if data:
        env["GIT_AUTHOR_DATE"] = env["GIT_COMMITTER_DATE"] = data
    return subprocess.run(["git", "-C", str(repo), *args], check=True, capture_output=True, text=True,
                          env=env).stdout


class Repos:
    """Um remoto bare, o clone do worker (config.repo_fila) e um clone 'humano'."""

    def __init__(self, tmp_path, monkeypatch):
        self.remoto = tmp_path / "remoto.git"
        subprocess.run(["git", "init", "--quiet", "--bare", "-b", "main", str(self.remoto)], check=True)
        self.humano = tmp_path / "humano"
        subprocess.run(["git", "clone", "--quiet", str(self.remoto), str(self.humano)], check=True,
                       capture_output=True)
        git(self.humano, "symbolic-ref", "HEAD", "refs/heads/main")
        (self.humano / "conteudo/animacoes").mkdir(parents=True)
        pasta = self.humano / "conteudo/trilhas/1-serie/cinematica"
        pasta.mkdir(parents=True)
        (pasta / "modulo.md").write_text('---\ntitulo: "Cinemática"\nordem: 1\n---\n', encoding="utf-8")
        (pasta.parent / "trilha.md").write_text('---\ntitulo: "1ª série"\ndescricao: "d"\nordem: 1\n---\n',
                                                encoding="utf-8")
        self.commit_humano("estrutura", "2026-12-01T08:00:00")
        self.worker = tmp_path / "worker-clone"
        subprocess.run(["git", "clone", "--quiet", str(self.remoto), str(self.worker)], check=True,
                       capture_output=True)
        monkeypatch.setenv("MINHAS_AULAS_REPO", str(self.worker))

    def commit_humano(self, mensagem, data):
        git(self.humano, "add", "-A")
        git(self.humano, "-c", "user.name=Levi", "-c", "user.email=l@x", "commit", "--quiet", "-m", mensagem,
            data=data)
        git(self.humano, "pull", "--quiet", "--rebase", "origin", "main") if self._tem_remoto() else None
        git(self.humano, "push", "--quiet", "origin", "main")

    def _tem_remoto(self):
        return bool(git(self.remoto, "branch", "--list", "main").strip())

    def pedir(self, id, data, **campos):
        arq = self.humano / f"conteudo/animacoes/{id}.json"
        dados = {"id": id, "topico": "MRU", **campos}
        arq.write_text(json.dumps(dados, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        self.commit_humano(f"pede {id}", data)

    def pedir_topico(self, data, nome="velocidade-media"):
        arq = self.humano / f"conteudo/trilhas/1-serie/cinematica/{nome}.md"
        arq.write_text(TEXTO_TOPICO, encoding="utf-8")
        self.commit_humano(f"pede apostila {nome}", data)

    def remoto_json(self, id):
        return json.loads(git(self.remoto, "show", f"main:conteudo/animacoes/{id}.json"))

    def remoto_texto(self, caminho):
        return git(self.remoto, "show", f"main:{caminho}")

    def log(self):
        return git(self.remoto, "log", "main", "--format=%an|%s").strip().splitlines()


@pytest.fixture
def repos(tmp_path, monkeypatch):
    return Repos(tmp_path, monkeypatch)


class Etapas:
    """Etapas falsas: registram a ordem e fazem a transição que a etapa real faria."""

    def __init__(self, erros=None, durante=None):
        self.ordem = []
        self.erros = erros or {}
        self.durante = durante or {}

    def _rodar(self, chave, alvo):
        self.ordem.append((chave, getattr(alvo, "id", None)))
        if acao := self.durante.pop(chave, None):
            acao()
        if erro := self.erros.pop(chave, None):
            raise erro

    def tabela(self):
        def roteiro(anim, arq):
            self._rodar("pedida", anim)
            anim.roteiro = {"titulo": "T", "cenas": [{"fala": "f", "visual": "v"}]}
            anim.estado = "roteiro_em_revisao"

        def animar(anim, arq):
            self._rodar("roteiro_aprovado", anim)
            anim.drive_link = "https://drive/x"
            anim.estado = "em_revisao"
            anim.salvar(arq)

        def ajustar(anim, arq):
            self._rodar("ajuste_pedido", anim)
            anim.estado = "em_revisao"

        def publicar(anim, arq):
            self._rodar("aprovada", anim)
            anim.estado = "publicada"

        def apostila(top):
            self._rodar("apostila", top)
            top.corpo = "## Novo\n"
            top.apostila = "rascunho"
            top.salvar()

        return {"pedida": roteiro, "roteiro_aprovado": animar, "ajuste_pedido": ajustar, "aprovada": publicar,
                "apostila": apostila}


def test_cada_transicao_na_ordem_do_mais_antigo(repos):
    repos.pedir("d", "2026-12-10T08:00:00", estado="aprovada", drive_id="x")
    repos.pedir("a", "2026-12-02T08:00:00", estado="pedida")
    repos.pedir("e", "2026-12-01T09:00:00", estado="em_revisao")
    repos.pedir("c", "2026-12-04T08:00:00", estado="ajuste_pedido", comentarios=[{"texto": "maior", "em": "x"}])
    repos.pedir("b", "2026-12-03T08:00:00", estado="roteiro_aprovado")
    repos.pedir_topico("2026-12-05T08:00:00")
    etapas = Etapas()

    assert fila.ciclo(etapas=etapas.tabela(), agora=AGORA) == 0

    assert etapas.ordem == [("pedida", "a"), ("roteiro_aprovado", "b"), ("ajuste_pedido", "c"),
                            ("apostila", "1-serie/cinematica/velocidade-media"), ("aprovada", "d")]
    estados = {i: repos.remoto_json(i)["estado"] for i in "abcde"}
    assert estados == {"a": "roteiro_em_revisao", "b": "em_revisao", "c": "em_revisao", "d": "publicada",
                       "e": "em_revisao"}
    assert repos.remoto_json("b")["drive_link"] == "https://drive/x"
    assert repos.remoto_json("a")["estado_anterior"] is None
    topico = repos.remoto_texto("conteudo/trilhas/1-serie/cinematica/velocidade-media.md")
    assert "apostila: rascunho\n" in topico and topico.endswith("## Novo\n")

    do_worker = [s for a, s in (linha.split("|", 1) for linha in repos.log()) if a == "worker"]
    assert do_worker and all("[skip ci]" in s for s in do_worker if "publica" not in s)
    assert [s for s in do_worker if "[skip ci]" not in s] == ["chore(conteudo): publica a animação d"]
    assert "chore(conteudo): produzindo b [skip ci]" in do_worker


def test_uma_vez_processa_so_o_mais_antigo(repos):
    repos.pedir("novo", "2026-12-09T08:00:00", estado="pedida")
    repos.pedir("velho", "2026-12-02T08:00:00", estado="pedida")
    etapas = Etapas()
    fila.ciclo(etapas=etapas.tabela(), agora=AGORA, uma_vez=True)
    assert etapas.ordem == [("pedida", "velho")]
    assert repos.remoto_json("novo")["estado"] == "pedida"


def test_falha_marca_falhou_e_segue(repos):
    repos.pedir("a", "2026-12-02T08:00:00", estado="roteiro_aprovado")
    repos.pedir("b", "2026-12-03T08:00:00", estado="pedida")
    etapas = Etapas(erros={"roteiro_aprovado": FalhaProducao("render final falhou")})
    fila.ciclo(etapas=etapas.tabela(), agora=AGORA)
    a = repos.remoto_json("a")
    assert a["estado"] == "falhou" and "render final" in a["motivo_falha"]
    assert a["estado_anterior"] == "roteiro_aprovado"
    assert repos.remoto_json("b")["estado"] == "roteiro_em_revisao"


def test_limite_pausa_e_retoma_depois_da_hora(repos):
    repos.pedir("a", "2026-12-02T08:00:00", estado="roteiro_aprovado")
    repos.pedir("b", "2026-12-03T08:00:00", estado="pedida")
    ate = AGORA + timedelta(hours=2)
    etapas = Etapas(erros={"roteiro_aprovado": LimitePausado(ate, "usage limit")})
    fila.ciclo(etapas=etapas.tabela(), agora=AGORA)

    a = repos.remoto_json("a")
    assert a["estado"] == "pausada" and a["estado_anterior"] == "roteiro_aprovado"
    assert datetime.fromisoformat(a["pausada_ate"]) == ate
    assert repos.remoto_json("b")["estado"] == "pedida"  # o ciclo encerrou
    assert datetime.fromisoformat(json.loads(config.pausa().read_text())["ate"]) == ate

    # Antes da hora: nem olha a fila.
    fila.ciclo(etapas=etapas.tabela(), agora=AGORA + timedelta(hours=1))
    assert etapas.ordem == [("roteiro_aprovado", "a")]

    # Depois da hora: volta ao estado anterior e segue (b é mais antigo: o commit da pausa tocou a).
    fila.ciclo(etapas=etapas.tabela(), agora=AGORA + timedelta(hours=3))
    assert etapas.ordem[1:] == [("pedida", "b"), ("roteiro_aprovado", "a")]
    a = repos.remoto_json("a")
    assert a["estado"] == "em_revisao" and a["pausada_ate"] is None


def test_limite_sem_horario_pausa_uma_hora(repos):
    repos.pedir("a", "2026-12-02T08:00:00", estado="pedida")
    fila.ciclo(etapas=Etapas(erros={"pedida": LimitePausado(None, "limit")}).tabela(), agora=AGORA)
    assert datetime.fromisoformat(repos.remoto_json("a")["pausada_ate"]) == AGORA + timedelta(hours=1)


def test_produzindo_orfao_volta_ao_estado_anterior(repos):
    repos.pedir("a", "2026-12-02T08:00:00", estado="produzindo", estado_anterior="roteiro_aprovado")
    etapas = Etapas()
    fila.ciclo(etapas=etapas.tabela(), agora=AGORA)
    assert etapas.ordem == [("roteiro_aprovado", "a")]
    assert repos.remoto_json("a")["estado"] == "em_revisao"
    assert any("retoma a" in linha for linha in repos.log())


def test_trava_ocupada_sai_sem_fazer_nada(repos):
    repos.pedir("a", "2026-12-02T08:00:00", estado="pedida")
    config.trava().parent.mkdir(parents=True, exist_ok=True)
    with config.trava().open("w") as f:
        fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
        etapas = Etapas()
        assert fila.ciclo(etapas=etapas.tabela(), agora=AGORA) == 0
    assert etapas.ordem == []


def test_edicao_humana_concorrente_em_outro_campo_nao_se_perde(repos):
    repos.pedir("a", "2026-12-02T08:00:00", estado="pedida", objetivo="antigo")

    def humano_edita():
        git(repos.humano, "pull", "--quiet", "origin", "main")
        arq = repos.humano / "conteudo/animacoes/a.json"
        anim = Animacao.carregar(arq)
        anim.objetivo = "novo objetivo do Professor"
        anim.salvar(arq)  # muda também atualizado_em: conflito de texto garantido
        repos.commit_humano("edita objetivo", "2026-12-21T09:00:00")

    etapas = Etapas(durante={"pedida": humano_edita})
    fila.ciclo(etapas=etapas.tabela(), agora=AGORA)
    a = repos.remoto_json("a")
    assert a["objetivo"] == "novo objetivo do Professor"
    assert a["estado"] == "roteiro_em_revisao" and a["roteiro"]["titulo"] == "T"


def test_sem_push_nao_envia(repos):
    repos.pedir("a", "2026-12-02T08:00:00", estado="pedida")
    git(repos.worker, "pull", "--quiet", "origin", "main")
    fila.ciclo(etapas=Etapas().tabela(), agora=AGORA, sem_push=True)
    assert repos.remoto_json("a")["estado"] == "pedida"
    assert json.loads((repos.worker / "conteudo/animacoes/a.json").read_text())["estado"] == "roteiro_em_revisao"


def test_cli_ciclo_chama_a_fila(monkeypatch):
    from worker import __main__ as cli

    chamado = {}
    monkeypatch.setattr(fila, "ciclo", lambda **kw: chamado.update(kw) or 0)
    assert cli.main(["ciclo", "--uma-vez", "--sem-push"]) == 0
    assert chamado == {"uma_vez": True, "sem_push": True}


def test_conflito_de_texto_reaplica_as_mudancas_do_worker(repos, caplog):
    # duracao_alvo fica na linha logo acima de estado: o rebase conflita com certeza.
    repos.pedir("a", "2026-12-02T08:00:00", estado="pedida", duracao_alvo="2 min")

    def humano_edita():
        git(repos.humano, "pull", "--quiet", "origin", "main")
        arq = repos.humano / "conteudo/animacoes/a.json"
        dados = json.loads(arq.read_text())
        dados["duracao_alvo"] = "3 min"
        arq.write_text(json.dumps(dados, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        repos.commit_humano("muda duração", "2026-12-21T09:00:00")

    caplog.set_level("INFO")
    fila.ciclo(etapas=Etapas(durante={"pedida": humano_edita}).tabela(), agora=AGORA)
    assert "reaplicando" in caplog.text
    a = repos.remoto_json("a")
    assert a["duracao_alvo"] == "3 min"
    assert a["estado"] == "roteiro_em_revisao" and a["roteiro"]["titulo"] == "T"
    assert repos.log()[0].startswith("worker|chore(conteudo): roteiro de a")
