"""CLI do worker: python -m worker roteiro|animar|ajustar|enviar|publicar <arquivo> | ciclo | drive entrar|compartilhar."""

from __future__ import annotations

import argparse
import logging
import sys
from pathlib import Path

from worker import config
from worker.animacao import Animacao
from worker.claude import ErroClaude, LimitePausado


def _roteiro(args) -> None:
    from worker import roteiro

    anim = Animacao.carregar(args.arquivo)
    r = roteiro.gerar(anim)
    anim.salvar(args.arquivo)
    print(f"Roteiro '{r.titulo}': {len(r.cenas)} cenas, ~{r.duracao_estimada_s():.0f} s.")
    print(f"Revise {args.arquivo} e, para aprovar, mude 'estado' para \"roteiro_aprovado\".")


def _animar(args) -> None:
    from worker import producao

    anim = Animacao.carregar(args.arquivo)
    producao.animar(anim, args.arquivo)
    print(f"Animação em revisão: {anim.drive_link}")


def _ajustar(args) -> None:
    from worker import producao

    anim = Animacao.carregar(args.arquivo)
    producao.ajustar(anim, args.arquivo, args.comentario)
    print(f"Ajuste enviado (mesmo link): {anim.drive_link}")


def _enviar(args) -> None:
    from worker import drive

    anim = Animacao.carregar(args.arquivo)
    if not anim.video_local or not Path(anim.video_local).exists():
        raise SystemExit("não há vídeo final; rode animar")
    drive.enviar_video(anim, Path(anim.video_local))
    anim.estado = "em_revisao"
    anim.salvar(args.arquivo)
    print(f"Enviado: {anim.drive_link}")


def _publicar(args) -> None:
    from worker import drive

    anim = Animacao.carregar(args.arquivo)
    if anim.estado not in ("em_revisao", "aprovada"):
        raise SystemExit(f"estado '{anim.estado}': só dá para publicar uma Animação em revisão ou aprovada")
    drive.publicar(anim)
    anim.salvar(args.arquivo)
    print(f"Publicada: {anim.drive_link}")


def _ciclo(args) -> int:
    from worker import fila

    return fila.ciclo(uma_vez=args.uma_vez, sem_push=args.sem_push)


def _drive(args) -> None:
    from worker import drive

    if args.acao == "entrar":
        ids = drive.garantir_pastas(drive.servico())
        print(f"Drive conectado. Pastas: {ids}")
    else:
        drive.compartilhar_rascunhos(args.email)
        print(f"Rascunhos compartilhada com {args.email}.")


def analisador() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog="python -m worker", description="Gera Animações do Minhas Aulas.")
    sub = p.add_subparsers(dest="comando", required=True)
    for nome, func, ajuda in (
        ("roteiro", _roteiro, "gera o Roteiro (estado roteiro_em_revisao)"),
        ("animar", _animar, "produz o vídeo de um Roteiro aprovado e envia ao Drive"),
        ("enviar", _enviar, "reenvia ao Drive o vídeo final já renderizado"),
        ("publicar", _publicar, "move para Publicadas e libera o link"),
    ):
        s = sub.add_parser(nome, help=ajuda)
        s.add_argument("arquivo", type=Path)
        s.set_defaults(func=func)
    s = sub.add_parser("ajustar", help="ajusta o vídeo a partir de um comentário, sem mudar o Roteiro")
    s.add_argument("arquivo", type=Path)
    s.add_argument("--comentario", required=True)
    s.set_defaults(func=_ajustar)
    s = sub.add_parser("ciclo", help="um ciclo da fila: roda as etapas pedidas em conteudo/ e envia por commit")
    s.add_argument("--uma-vez", action="store_true", help="processa só o item mais antigo")
    s.add_argument("--sem-push", action="store_true", help="commita no clone sem sincronizar nem enviar")
    s.set_defaults(func=_ciclo)
    s = sub.add_parser("drive", help="autoriza o Drive ou compartilha Rascunhos")
    dsub = s.add_subparsers(dest="acao", required=True)
    dsub.add_parser("entrar").set_defaults(func=_drive)
    c = dsub.add_parser("compartilhar")
    c.add_argument("email")
    c.set_defaults(func=_drive)
    return p


def main(argv: list[str] | None = None) -> int:
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    args = analisador().parse_args(argv)
    try:
        codigo = args.func(args)
    except LimitePausado as e:
        print(str(e))
        return config.CODIGO_PAUSADO
    except ErroClaude as e:
        print(f"erro do claude: {e}", file=sys.stderr)
        return 1
    except Exception as e:  # FalhaProducao, RoteiroInvalido...
        if type(e).__name__ in ("FalhaProducao", "RoteiroInvalido"):
            print(f"falhou: {e}", file=sys.stderr)
            return 1
        raise
    return codigo or 0


if __name__ == "__main__":
    sys.exit(main())
