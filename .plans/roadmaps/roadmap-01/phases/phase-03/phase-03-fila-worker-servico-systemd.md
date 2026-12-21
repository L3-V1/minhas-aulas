---
titulo: "Fase 3 do Roadmap 01: fila no repositório e worker como serviço"
data: 2026-12-21
status: implementado-com-pendencias
implementado_em: 2026-12-21
tipo: phase
numero: "03"
pai: roadmaps/roadmap-01
triagem: ok
---

# Fase 3 do Roadmap 01: fila no repositório e worker como serviço

## Contexto

Fases 1 e 2 prontas: a CLI (`worker/worker/__main__.py`) roda cada etapa à mão (`roteiro`, `animar`, `ajustar`, `publicar`) sobre `conteudo/animacoes/<id>.json`, e o site Astro lê `conteudo/` e mostra só o que está `publicada`. Falta o worker trabalhar sozinho: ler o estado dos arquivos, executar a etapa certa e devolver o resultado por commit, para que a Fase 4 (painel) só precise gravar arquivos pela API do GitHub.

Decisões (sabatina desta fase):
- **Clone dedicado** em `~/.local/share/minhas-aulas/repo` (dentro de `config.DADOS`); o checkout de dev do Levi não é tocado.
- **Estado `aprovada`** (humano) → worker publica no Drive → `publicada`. O site continua filtrando só `publicada`.
- **`descartada`**: o worker não faz nada no Drive.
- Credencial do push: o `gh auth git-credential` já configurado no `~/.gitconfig` (token no keyring; funciona com a sessão gráfica aberta). Sem linger: o serviço só roda com o Levi logado, coerente com "PC ligado".

## Máquina de estados (Animação)

| Estado | Quem muda | Ação do worker |
|---|---|---|
| `pedida` | humano | Roteiro → `roteiro_em_revisao` |
| `roteiro_em_revisao` | worker | — (humano edita/aprova) |
| `roteiro_aprovado` | humano | `producao.animar` → `produzindo` → `em_revisao` |
| `em_revisao` | worker | — (humano aprova, pede ajuste ou descarta) |
| `ajuste_pedido` | humano (acrescenta `{texto, em}` em `comentarios`) | `producao.ajustar` com o último comentário → `em_revisao` |
| `aprovada` | humano | `drive.publicar` → `publicada` |
| `publicada`, `descartada` | — | — |
| `pausada` | worker (limite) | campos `pausada_ate`, `estado_anterior`; ao passar a hora, volta a `estado_anterior` e segue |
| `falhou` | worker | — (humano volta para `pedida`/`roteiro_aprovado`/`ajuste_pedido` para tentar de novo) |

Tópico: frontmatter `apostila: pedida` → worker grava o corpo → `apostila: rascunho`. Campo opcional `orientacao_apostila` (texto livre do Professor) entra no prompt.

Acionáveis: `pedida`, `roteiro_aprovado`, `ajuste_pedido`, `aprovada`, `pausada` (vencida) e Tópicos `apostila: pedida`. Ordem: mais antigo pelo último commit que tocou o arquivo (`git log -1 --format=%ct -- <arq>`), que vale para edição à mão e para o painel.

Recuperação de queda: antes de cada etapa o worker grava `estado_anterior`. Se achar uma Animação em `produzindo` sem o lock ativo (o processo morreu), volta-a para `estado_anterior`.

## Passos

1. **Estados e modelo** (`worker/worker/animacao.py`): constantes `ACIONAVEIS`, campos `estado_anterior`, `pausada_ate`; `producao.ajustar` passa a aceitar o comentário já presente em `comentarios` (usa o último; a CLI `ajustar --comentario` continua anexando e chamando a mesma função) e aceita `ajuste_pedido` como estado de entrada. `drive.publicar` aceita `aprovada`. Atualizar o `_publicar` da CLI e o glossário/README. Em `claude.rodar`, o executável vem de `MINHAS_AULAS_CLAUDE` (default `claude`), para simular o limite de uso de ponta a ponta.

2. **Tópico em Python** (`worker/worker/topico.py`): ler frontmatter + corpo sem reformatar o arquivo (separar pelo `---`, ler com PyYAML, trocar só a linha `apostila:` por regex e substituir o corpo), escrita atômica igual a `Animacao.salvar`. Dependência nova: `pyyaml`.

3. **Etapa Apostila** (`worker/worker/apostila.py` + `worker/prompts/apostila.md`): `claude.rodar` sem ferramentas (como `roteiro.gerar`), entradas: título, resumo, Módulo/Trilha (dos `modulo.md`/`trilha.md` pais), `orientacao_apostila`, e o corpo de `conteudo/trilhas/1-serie/cinematica/mru.md` como exemplo de estilo (títulos `##`, LaTeX `$...$`/`$$...$$`, exemplo numérico, sem travessões). Validação leve: não vazio, começa com `##`, delimitadores `$$` pareados; uma nova tentativa com o erro, como no Roteiro. `registrar_consumo` com etapa `apostila` e id = id do Tópico.

4. **Git** (`worker/worker/git.py`): wrapper fino de `subprocess` sobre o clone (`config.REPO_FILA`, default `DADOS/"repo"`, sobrescrevível por `MINHAS_AULAS_REPO`):
   - `sincronizar()`: `git fetch` + `git reset --hard origin/main` (o clone é só do worker; nada local deve sobreviver a não ser o commit em curso).
   - `commitar(arquivos, mensagem)`: autor `worker <worker@minhas-aulas.invalid>` via `-c user.name/-c user.email`, `Co-Authored-By` não se aplica. Mensagens no padrão do repo, ex. `chore(conteudo): roteiro de mru-introducao`. Commits que não mudam o site público levam `[skip ci]`; só a publicação de Animação dispara o deploy (Apostila `rascunho` não aparece no site).
   - `enviar()`: `git push`; se rejeitado, `pull --rebase`; se houver conflito, `rebase --abort`, `reset --hard origin/main` e **reaplica o diff do worker** (campos que a etapa mudou, comparando antes/depois) sobre a versão remota, novo commit, até 3 tentativas. Assim uma edição humana concorrente em outro campo não se perde.

5. **Laço** (`worker/worker/fila.py`, comando `python -m worker ciclo`):
   1. `fcntl.flock` não bloqueante em `DADOS/worker.lock`; ocupado → sai 0.
   2. Se `DADOS/pausa.json` tem `ate` no futuro → loga "pausado até X" e sai 0.
   3. `git.sincronizar()`; recuperar `produzindo` órfãos; reativar `pausada` vencidas.
   4. Enquanto houver item acionável (um por vez, mais antigo primeiro): gravar `estado_anterior`, commitar o estado intermediário (`produzindo`) para o painel ver, executar a etapa reaproveitando `roteiro.gerar`, `producao.animar/ajustar`, `drive.publicar`, `apostila.gerar`; gravar e enviar. Re-sincronizar entre itens.
   5. `LimitePausado`: item → `pausada` (com `pausada_ate`, `estado_anterior`), grava `pausa.json`, commit/push, encerra o ciclo. Sem horário conhecido: pausa de 1 h.
   6. `FalhaProducao`/`RoteiroInvalido`/`ErroClaude`: item → `falhou` com `motivo_falha`, segue para o próximo.
   - Opção `--uma-vez` (só o primeiro item) e `--sem-push` para testes manuais.

6. **systemd --user** (`worker/systemd/minhas-aulas-worker.service` + `.timer`): `Type=oneshot`, `WorkingDirectory=%h/.local/share/minhas-aulas/repo/worker`, `ExecStart=uv run python -m worker ciclo` (o `uv run` sincroniza dependências quando o `uv.lock` mudar no pull), `Environment=PATH=...` com `~/.local/bin` e TinyTeX, `TimeoutStartSec=2h`. Timer `OnBootSec=2min`, `OnUnitActiveSec=5min`, `Persistent=true`. Logs no journal (o `logging` já vai para stderr). Comando auxiliar `python -m worker instalar-servico`: clona o repo se faltar, copia as units para `~/.config/systemd/user/`, `daemon-reload`, `enable --now` do timer (ou passo a passo no README; preferir o README se o comando ficar mais complexo que o texto).

7. **Docs**: `worker/README.md` (seção "Fila e serviço": estados, como pedir à mão, `journalctl --user -u minhas-aulas-worker -f`, como parar), `GLOSSARY.md` se algum termo novo surgir (ex.: Fila), atualizar a tabela de estados do README. Schema do site: `apostila` já aceita `pedida|rascunho|publicada`; acrescentar `orientacao_apostila` opcional em `site/src/content.config.ts`.

## Testes (`worker/tests/`, padrão atual: Claude falso injetado, `DADOS` em `tmp_path`)

- `test_fila.py`: repositório git temporário com um remoto bare (`git init --bare`) e um clone; cobre escolha do mais antigo, cada transição acionável com etapas falsas, `pausada` + retomada após a hora, recuperação de `produzindo` órfão, lock ocupado, conflito de push com edição humana em outro campo (o diff é reaplicado).
- `test_topico.py`: troca de `apostila` e corpo sem mexer no resto do frontmatter.
- `test_apostila.py`: prompt montado, validação e nova tentativa.
- Ajustar `test_producao.py`/`test_cli.py` para `ajuste_pedido` e `aprovada`.

## Verificação

1. `uv run pytest` em `worker/`.
2. Ciclo real no clone dedicado (após push desta fase): criar à mão `conteudo/animacoes/mru-grafico-velocidade.json` em `pedida`, push do checkout de dev; rodar `python -m worker ciclo` uma vez em primeiro plano e ver o Roteiro chegar em commit do autor `worker`; mudar para `roteiro_aprovado`, push, e ver `produzindo` → `em_revisao` com o link do Drive; `ajuste_pedido` com comentário; `aprovada` → `publicada` e o deploy do Actions rodando só nesse commit.
3. Tópico de teste com `apostila: pedida` → corpo gerado e `rascunho`.
4. Limite simulado: `MINHAS_AULAS_CLAUDE=<script falso>` (ou monkeypatch num teste de integração) que imprime a fixture `claude_limite_resets.json`; conferir `pausada`, `pausa.json` e retomada.
5. Instalar o timer, `systemctl --user list-timers`, `journalctl --user -u minhas-aulas-worker` mostrando os ciclos de 5 min sem trabalho.
6. Atualizar o frontmatter do roadmap/fase e registrar consumo da Apostila no README.

## Arquivos

Novos: `worker/worker/{fila,git,topico,apostila}.py`, `worker/prompts/apostila.md`, `worker/systemd/*.{service,timer}`, `worker/tests/test_{fila,topico,apostila}.py`.
Alterados: `worker/worker/{__main__,animacao,producao,drive,config}.py`, `worker/pyproject.toml` (+pyyaml), `worker/README.md`, `GLOSSARY.md`, `site/src/content.config.ts`.

## Pendências

- Ciclo real no clone dedicado (verificação 2 e 3: Roteiro, vídeo no Drive, ajuste, publicação com deploy do Actions, Apostila com o Claude de verdade): depende do push desta fase, que a implementação não faz; o mesmo fluxo foi validado com o Claude falso (`MINHAS_AULAS_CLAUDE`) contra um remoto bare local.
- Instalar o timer e conferir `systemctl --user list-timers` e o `journalctl` (verificação 5): depende do clone dedicado com o código desta fase, ou seja, do push; os passos estão no `worker/README.md` e as units passam no `systemd-analyze --user verify`.
- Registrar no README o consumo medido da Apostila (verificação 6): só sai de uma geração real.
