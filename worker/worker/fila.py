"""Fila no repositório: um ciclo lê os estados em conteudo/, roda a etapa certa e devolve por commit.

Um item por vez, o mais antigo pelo último commit que tocou o arquivo. Rodado pelo timer do
systemd (`python -m worker ciclo`); a trava em DADOS/worker.lock impede dois ciclos juntos.
"""

from __future__ import annotations

import fcntl
import json
import logging
from contextlib import contextmanager
from datetime import datetime, timedelta
from pathlib import Path
from typing import Callable

from worker import config, git
from worker.animacao import ACIONAVEIS, Animacao
from worker.claude import LimitePausado
from worker.topico import Topico

log = logging.getLogger(__name__)

# Mensagem do commit que fecha cada etapa. Só a publicação muda o site público.
MENSAGENS = {
    "pedida": "chore(conteudo): roteiro de {id} [skip ci]",
    "roteiro_aprovado": "chore(conteudo): animação de {id} em revisão [skip ci]",
    "ajuste_pedido": "chore(conteudo): ajuste de {id} em revisão [skip ci]",
    "aprovada": "chore(conteudo): publica a animação {id}",
}


class _Pausar(Exception):
    """Limite de uso: encerra o ciclo."""


def etapas_padrao() -> dict[str, Callable]:
    from worker import apostila, drive, producao, roteiro

    return {
        "pedida": lambda anim, arq: roteiro.gerar(anim),
        "roteiro_aprovado": lambda anim, arq: producao.animar(anim, arq),
        "ajuste_pedido": lambda anim, arq: producao.ajustar(anim, arq),
        "aprovada": lambda anim, arq: drive.publicar(anim),
        "apostila": lambda topico: apostila.gerar(topico),
    }


@contextmanager
def _trava():
    arq = config.trava()
    arq.parent.mkdir(parents=True, exist_ok=True)
    with arq.open("w") as f:
        try:
            fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            yield False
            return
        yield True


def _pausado_ate(agora: datetime) -> datetime | None:
    arq = config.pausa()
    if not arq.exists():
        return None
    ate = datetime.fromisoformat(json.loads(arq.read_text(encoding="utf-8"))["ate"])
    return ate if ate > agora else None


class _Ciclo:
    def __init__(self, repo: Path, etapas: dict, agora: datetime, sem_push: bool):
        self.repo, self.etapas, self.agora, self.sem_push = repo, etapas, agora, sem_push
        self.feitos: set[Path] = set()

    # -- gravação --------------------------------------------------------------

    def _enviar(self, arq: Path, aplicar: Callable[[], None], mensagem: str) -> None:
        """Grava (aplicar), commita e envia; num conflito, aplica de novo sobre a versão remota."""
        def gravar():
            aplicar()
            git.commitar(self.repo, [arq], mensagem)

        gravar()
        if not self.sem_push:
            git.enviar(self.repo, refazer=gravar)

    def _gravar_animacao(self, arq: Path, antes: dict, anim: Animacao, mensagem: str) -> dict:
        """Envia só os campos que mudaram desde `antes`, sobre a versão do HEAD (que, depois de um
        conflito, é a remota). Assim uma edição humana em outro campo não se perde."""
        depois = anim.para_dict()
        mudancas = {k: v for k, v in depois.items() if antes.get(k) != v}

        def aplicar():
            texto = git.em_head(self.repo, arq)
            base = json.loads(texto) if texto else antes
            Animacao.de_dict({**base, **mudancas}).salvar(arq)

        self._enviar(arq, aplicar, mensagem)
        return json.loads(arq.read_text(encoding="utf-8"))

    # -- itens -----------------------------------------------------------------

    def _acionavel(self, arq: Path) -> bool:
        if arq.suffix == ".json":
            anim = Animacao.carregar(arq)
            if anim.estado == "pausada":
                return not anim.pausada_ate or datetime.fromisoformat(anim.pausada_ate) <= self.agora
            return anim.estado in ACIONAVEIS
        return Topico.carregar(arq, raiz=self._trilhas()).apostila == "pedida"

    def _trilhas(self) -> Path:
        return self.repo / "conteudo/trilhas"

    def _arquivos(self) -> list[Path]:
        animacoes = sorted((self.repo / "conteudo/animacoes").glob("*.json"))
        topicos = sorted(p for p in self._trilhas().glob("*/*/*.md") if p.name != "modulo.md")
        return animacoes + topicos

    def proximo(self) -> Path | None:
        candidatos = []
        for arq in self._arquivos():
            if arq in self.feitos:
                continue
            try:
                if not self._acionavel(arq):
                    continue
            except Exception as e:  # arquivo malformado: não trava a fila
                log.warning("ignorando %s: %s", arq.name, e)
                continue
            quando = git.ultimo_commit(self.repo, arq) or int(self.agora.timestamp())
            candidatos.append((quando, str(arq), arq))
        return min(candidatos)[2] if candidatos else None

    def recuperar_orfaos(self) -> None:
        """Com a trava na mão, uma Animação em `produzindo` é de um processo que morreu."""
        for arq in sorted((self.repo / "conteudo/animacoes").glob("*.json")):
            anim = Animacao.carregar(arq)
            if anim.estado != "produzindo":
                continue
            antes = anim.para_dict()
            if anim.estado_anterior:
                anim.estado = anim.estado_anterior
            else:
                anim.estado, anim.motivo_falha = "falhou", "interrompida sem estado anterior conhecido"
            log.info("%s: interrompida em produzindo, volta para %s", anim.id, anim.estado)
            self._gravar_animacao(arq, antes, anim, f"chore(conteudo): retoma {anim.id} após interrupção [skip ci]")

    def processar(self, arq: Path) -> None:
        self.feitos.add(arq)
        if arq.suffix == ".json":
            self._processar_animacao(arq)
        else:
            self._processar_topico(arq)

    def _processar_animacao(self, arq: Path) -> None:
        anim = Animacao.carregar(arq)
        etapa = anim.estado_anterior if anim.estado == "pausada" else anim.estado
        antes = anim.para_dict()
        if etapa not in MENSAGENS:
            anim.estado, anim.motivo_falha = "falhou", f"estado anterior desconhecido: {etapa!r}"
            self._gravar_animacao(arq, antes, anim, f"chore(conteudo): {anim.id} falhou [skip ci]")
            return

        log.info("%s: etapa %s", anim.id, etapa)
        anim.estado_anterior, anim.estado, anim.pausada_ate = etapa, "produzindo", None
        antes = self._gravar_animacao(arq, antes, anim, f"chore(conteudo): produzindo {anim.id} [skip ci]")
        try:
            self.etapas[etapa](anim, arq)
        except LimitePausado as e:
            ate = e.ate or self.agora + timedelta(seconds=config.PAUSA_SEM_HORARIO_S)
            anim.estado, anim.pausada_ate = "pausada", ate.isoformat(timespec="seconds")
            log.info("%s: limite de uso, pausado até %s", anim.id, anim.pausada_ate)
            self._gravar_animacao(arq, antes, anim,
                                  f"chore(conteudo): {anim.id} pausada até {ate:%d/%m %H:%M} [skip ci]")
            self._pausar(ate)
        except (Exception, SystemExit) as e:  # FalhaProducao, RoteiroInvalido, ErroClaude, Drive...
            anim.estado, anim.motivo_falha = "falhou", str(e) or type(e).__name__
            log.error("%s: falhou na etapa %s: %s", anim.id, etapa, anim.motivo_falha)
            self._gravar_animacao(arq, antes, anim, f"chore(conteudo): {anim.id} falhou [skip ci]")
        else:
            anim.estado_anterior, anim.motivo_falha = None, None
            log.info("%s: %s", anim.id, anim.estado)
            self._gravar_animacao(arq, antes, anim, MENSAGENS[etapa].format(id=anim.id))

    def _processar_topico(self, arq: Path) -> None:
        topico = Topico.carregar(arq, raiz=self._trilhas())
        log.info("%s: etapa apostila", topico.id)
        try:
            self.etapas["apostila"](topico)
        except LimitePausado as e:  # a etapa só grava no sucesso: não há o que desfazer
            self._pausar(e.ate or self.agora + timedelta(seconds=config.PAUSA_SEM_HORARIO_S))
        except (Exception, SystemExit) as e:
            log.error("%s: apostila falhou: %s", topico.id, e)
            mudar = {"apostila": "falhou", "corpo": None}
            mensagem = f"chore(conteudo): apostila de {topico.id} falhou [skip ci]\n\n{e}"
        else:
            mudar = {"apostila": topico.apostila, "corpo": topico.corpo}
            mensagem = f"chore(conteudo): rascunho da apostila de {topico.id} [skip ci]"

        def aplicar():
            atual = Topico.carregar(arq, raiz=self._trilhas())
            atual.apostila = mudar["apostila"]
            if mudar["corpo"] is not None:
                atual.corpo = mudar["corpo"]
            atual.salvar()

        # A etapa já gravou o arquivo; num conflito, o aplicar reaplica sobre a versão remota.
        self._enviar(arq, aplicar, mensagem)

    def _pausar(self, ate: datetime) -> None:
        arq = config.pausa()
        arq.parent.mkdir(parents=True, exist_ok=True)
        arq.write_text(json.dumps({"ate": ate.isoformat(timespec="seconds")}) + "\n", encoding="utf-8")
        raise _Pausar(ate)


def ciclo(*, uma_vez: bool = False, sem_push: bool = False, etapas: dict | None = None,
          agora: datetime | None = None) -> int:
    """Um ciclo da fila. Sai 0 também quando outro ciclo está rodando ou o worker está pausado."""
    agora = agora or datetime.now().astimezone()
    with _trava() as minha:
        if not minha:
            log.info("outro ciclo em andamento; saindo")
            return 0
        if ate := _pausado_ate(agora):
            log.info("pausado até %s (limite de uso)", ate.strftime("%d/%m %H:%M"))
            return 0

        repo = config.repo_fila()
        c = _Ciclo(repo, etapas or etapas_padrao(), agora, sem_push)
        # Com --sem-push nada é sincronizado: o reset --hard apagaria os commits locais.
        if not sem_push:
            git.sincronizar(repo)
        try:
            c.recuperar_orfaos()
            while arq := c.proximo():
                c.processar(arq)
                if uma_vez:
                    break
                if not sem_push:
                    git.sincronizar(repo)
        except _Pausar:
            return 0
        if not c.feitos:
            log.info("nada a fazer")
        return 0
