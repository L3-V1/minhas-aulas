# Worker das Animações

Gera as Animações do Minhas Aulas no PC do Levi: o Roteiro e a cena Manim são escritos pelo `claude -p` (assinatura), a narração usa Piper local e o vídeo vai para um rascunho privado no Google Drive. Decisão em [ADR 0001](../docs/adr/0001-geracao-de-animacoes-num-worker-local.md).

## Uso

Na pasta `worker/`:

```bash
uv run python -m worker roteiro ../conteudo/animacoes/mru-introducao.json
```

Revise o `roteiro` no JSON e, para aprovar, mude `estado` para `roteiro_aprovado`. Depois:

```bash
uv run python -m worker animar ../conteudo/animacoes/mru-introducao.json
```

```bash
uv run python -m worker ajustar ../conteudo/animacoes/mru-introducao.json --comentario "deixe o gráfico s×t maior"
```

```bash
uv run python -m worker publicar ../conteudo/animacoes/mru-introducao.json
```

Outros comandos: `enviar <arquivo>` reenvia ao Drive o vídeo final já renderizado (útil se o upload falhou); `drive entrar` autoriza o Drive; `drive compartilhar <email>` compartilha a pasta Rascunhos.

Os comandos acima rodam uma etapa à mão. No dia a dia quem roda as etapas é a Fila (próxima seção). Se o limite da assinatura for atingido, a CLI imprime `pausado até X` e sai com código 75, sem marcar falha; é só rodar de novo depois. `publicar` aceita uma Animação `em_revisao` ou `aprovada`.

## Fila e serviço

O worker trabalha sozinho a partir dos arquivos de `conteudo/` num clone dedicado do repositório (`~/.local/share/minhas-aulas/repo`, ou `$MINHAS_AULAS_REPO`); o checkout de desenvolvimento não é tocado. A cada 5 min o timer do systemd roda `python -m worker ciclo`, que:

1. pega a trava `worker.lock` (se outro ciclo está rodando, sai);
2. se `pausa.json` diz que o limite de uso ainda vale, sai;
3. sincroniza o clone com `origin/main` (`fetch` + `reset --hard`: nada local sobrevive);
4. devolve ao estado anterior as Animações que ficaram em `produzindo` porque o processo morreu;
5. enquanto houver item acionável, pega o mais antigo (pelo último commit que tocou o arquivo), grava `estado_anterior`, commita `produzindo` para o painel ver, roda a etapa e commita o resultado com o autor `worker`. Se o push for recusado por uma edição concorrente, o worker refaz o rebase ou, num conflito, reaplica só os campos que a etapa mudou sobre a versão remota.

Todos os commits do worker levam `[skip ci]`, menos a publicação de Animação, que é o único que muda o site público e dispara o deploy.

### Estados da Animação

| Estado | Quem muda | O que o worker faz |
|---|---|---|
| `pedida` | humano | gera o Roteiro → `roteiro_em_revisao` |
| `roteiro_em_revisao` | worker | nada (humano edita o `roteiro` e aprova) |
| `roteiro_aprovado` | humano | produz o vídeo e envia ao Drive → `produzindo` → `em_revisao` |
| `em_revisao` | worker | nada (humano assiste e aprova, pede ajuste ou descarta) |
| `ajuste_pedido` | humano, com `{"texto": ..., "em": ...}` no fim de `comentarios` | ajusta o vídeo com o último comentário → `em_revisao` |
| `aprovada` | humano | move no Drive para Publicadas e libera o link → `publicada` |
| `publicada`, `descartada` | | nada (em `descartada`, o Drive não é tocado) |
| `pausada` | worker, no limite de uso | guarda `pausada_ate` e `estado_anterior`; passada a hora, retoma a etapa |
| `falhou` | worker, com `motivo_falha` | nada; para tentar de novo, volte o `estado` para `pedida`, `roteiro_aprovado` ou `ajuste_pedido` (o `estado_anterior` diz onde parou) |

Tópico: `apostila: pedida` no frontmatter faz o worker escrever o corpo (a Apostila) e trocar para `apostila: rascunho`; o Professor revisa e muda para `publicada`. O campo opcional `orientacao_apostila` (texto livre) entra no pedido ao Claude. Se a geração falhar, fica `apostila: falhou` (o motivo vai no commit e no journal); volte para `pedida` para tentar de novo. Só a linha `apostila:` e o corpo são reescritos; o resto do frontmatter fica como está.

### Pedir pelo painel (ou à mão)

O normal é pedir, aprovar e publicar pelo painel (`/minhas-aulas/painel/`, ver o `README.md` da raiz): cada ação vira um commit na `main` pela API do GitHub, com o autor logado. À mão, é editar e dar push no checkout de desenvolvimento. Uma Animação nova:

```json
{
  "id": "mru-grafico-velocidade",
  "topico_id": "1-serie/cinematica/mru",
  "topico": "Gráfico v × t no MRU",
  "objetivo": "Ler a velocidade constante no gráfico v × t e o deslocamento como área.",
  "publico": "Alunos da 1ª série do ensino médio",
  "duracao_alvo": "2 min",
  "estado": "pedida"
}
```

em `conteudo/animacoes/mru-grafico-velocidade.json`. Para aprovar, pedir ajuste ou publicar, mude `estado` (e, no ajuste, acrescente o comentário em `comentarios`) e dê push.

### Instalar o serviço

1. Clone dedicado (usa a credencial do `gh auth git-credential` já configurada no `~/.gitconfig`):

   ```bash
   git clone https://github.com/L3-V1/minhas-aulas.git ~/.local/share/minhas-aulas/repo
   ```

2. Dependências no clone (a primeira vez compila o `manimpango`):

   ```bash
   cd ~/.local/share/minhas-aulas/repo/worker && uv sync
   ```

3. Um ciclo em primeiro plano, para conferir:

   ```bash
   cd ~/.local/share/minhas-aulas/repo/worker && uv run python -m worker ciclo
   ```

4. Units do systemd do usuário:

   ```bash
   mkdir -p ~/.config/systemd/user && cp ~/.local/share/minhas-aulas/repo/worker/systemd/minhas-aulas-worker.* ~/.config/systemd/user/
   ```

   ```bash
   systemctl --user daemon-reload && systemctl --user enable --now minhas-aulas-worker.timer
   ```

Sem `loginctl enable-linger`: o serviço só roda com o Levi logado na sessão gráfica (o token do `gh` fica no chaveiro dela), coerente com "PC ligado".

### Acompanhar e parar

```bash
journalctl --user -u minhas-aulas-worker -f
```

```bash
systemctl --user list-timers minhas-aulas-worker.timer
```

```bash
systemctl --user disable --now minhas-aulas-worker.timer
```

Para testar sem enviar nada: `uv run python -m worker ciclo --uma-vez --sem-push` (só o item mais antigo; commita no clone sem sincronizar nem dar push). Para simular o limite de uso, aponte `MINHAS_AULAS_CLAUDE` para um script que imprime `tests/fixtures/claude_limite_resets.json`.

Saídas fora do repositório, em `~/.local/share/minhas-aulas/` (ou `$MINHAS_AULAS_DADOS`):

- `trabalho/<id>/`: `cena.py`, cópia do tema, mídia do Manim e logs (`animar.log`, `ajustar.log`, `render-final.log`).
- `voz-cache/`: áudios da narração, por hash do texto.
- `vozes/`: modelo do Piper.
- `consumo.jsonl`: uma linha por chamada ao Claude (etapa, turnos, tokens, custo equivalente, duração).
- `drive-token.json` e `drive.json` (IDs das pastas).
- `repo/`: o clone dedicado da Fila; `worker.lock` e `pausa.json` (até quando o limite de uso vale).

## Instalação

Ubuntu 24.04 com `uv`, `claude`, `ffmpeg` e `libcairo2-dev`.

1. Pango para compilar o `manimpango` (não há wheel para Linux):

   ```bash
   sudo apt install libpango1.0-dev
   ```

2. Dependências Python:

   ```bash
   uv sync
   ```

3. LaTeX mínimo (TinyTeX, sem sudo; instala em `~/.TinyTeX` e cria links em `~/.local/bin`):

   ```bash
   curl -sL https://yihui.org/tinytex/install-bin-unix.sh | sh
   ```

   ```bash
   tlmgr install standalone preview doublestroke relsize fundus-calligra wasysym physics dvisvgm babel-portuges babel-english cbfonts-fd amsmath
   ```

   O template padrão do Manim carrega `babel` com `english`, por isso o `babel-english`.

4. Voz `pt_BR-faber-medium` do Piper:

   ```bash
   mkdir -p ~/.local/share/minhas-aulas/vozes && cd ~/.local/share/minhas-aulas/vozes && curl -LO https://huggingface.co/rhasspy/piper-voices/resolve/main/pt/pt_BR/faber/medium/pt_BR-faber-medium.onnx && curl -LO https://huggingface.co/rhasspy/piper-voices/resolve/main/pt/pt_BR/faber/medium/pt_BR-faber-medium.onnx.json
   ```

5. Fonte Kalam: já está em `fontes/` (licença OFL em `fontes/OFL.txt`).

6. Teste de fumaça (fundo de caderno, Kalam, fórmula e voz):

   ```bash
   uv run manim -ql tema/teste_fumaca.py Fumaca
   ```

Testes: `uv run pytest`.

## Google Drive (uma vez)

1. Em [console.cloud.google.com](https://console.cloud.google.com), crie o projeto **minhas-aulas**.
2. **APIs e serviços → Biblioteca**: ative a **Google Drive API**.
3. **Tela de consentimento OAuth**: tipo **Externo**; preencha nome do app e e-mail; em **Usuários de teste**, adicione o seu Gmail.
4. **Credenciais → Criar credenciais → ID do cliente OAuth**, tipo **App para computador**. Baixe o JSON e salve como `~/.config/minhas-aulas/client_secret.json`.
5. Autorize: `uv run python -m worker drive entrar`. Abre o navegador; o token fica em `~/.local/share/minhas-aulas/drive-token.json`. São criadas as pastas `Minhas Aulas/Rascunhos` e `Minhas Aulas/Publicadas`.
6. Compartilhe os rascunhos com o Professor: `uv run python -m worker drive compartilhar <email>`.

O escopo é `drive.file`: o app só vê os arquivos que ele mesmo criou. Em modo teste, o refresh token expira em 7 dias (aí o navegador abre de novo). Para evitar isso, em **Tela de consentimento → Publicar app**; para uso próprio, não precisa de verificação do Google.

## Como funciona

- **Roteiro** (`worker/roteiro.py`, `prompts/roteiro.md`): `claude -p` sem ferramentas e sem plugins/MCP do usuário (contexto de ~3 mil tokens em vez de ~54 mil). A resposta é validada (pydantic, 1 a 3 min a 150 palavras/min); se vier inválida, uma nova tentativa com o erro.
- **Animação** (`worker/producao.py`, `prompts/animacao.md`): `claude -p` agêntico em `trabalho/<id>/`, com `Read/Write/Edit` e `Bash` só para `manim`, até 40 turnos e 25 min. O Claude escreve `cena.py` (uma `CadernoScene`, um `voiceover` por cena) e renderiza em `-ql`. O worker confere a prévia (existe, falas idênticas ao Roteiro, 54 a 198 s), renderiza a versão final em 1080p30 e envia ao Drive. Até 2 rodadas, a segunda com `--resume` e o problema encontrado.
- **Ajuste**: mesmo diretório, `--resume` da sessão anterior (ou sessão nova, se expirou) e o comentário; o Roteiro não muda; o arquivo no Drive ganha nova revisão, com o mesmo link.
- **Apostila** (`worker/apostila.py`, `prompts/apostila.md`): `claude -p` sem ferramentas, com título, resumo, Módulo, Trilha, `orientacao_apostila` e a Apostila de MRU como exemplo de estilo. Validação leve (não vazia, começa com `##`, `$$` pareados) e uma nova tentativa com o erro.
- **Fila** (`worker/fila.py`, `worker/git.py`, `worker/topico.py`): o ciclo descrito em "Fila e serviço".
- **Tema** (`tema/caderno.py`, `tema/tokens.json`): cores e fontes do site; `CadernoScene`, `titulo`, `texto`, `formula`, `destacar`, `circular`.

## Consumo medido

Primeira Animação (MRU, 7 cenas, 113 s), em 21/12/2026, modelo Opus 5.5 pela assinatura. O "custo equivalente" é o `total_cost_usd` do `claude -p`: o preço de API que a assinatura absorve, útil para comparar etapas e acompanhar o limite.

| Etapa | Turnos | Tokens de saída | Cache lido | Custo equivalente | Tempo do Claude |
|---|---|---|---|---|---|
| Roteiro | 1 | 2,8 mil | 0,6 mil | US$ 0,09 | 24 s |
| Animação | 30 | 14,4 mil | 403 mil | US$ 0,60 | 2 min 48 s |
| Ajuste ("deixe o gráfico s×t maior") | 10 | 2,0 mil | 231 mil | US$ 0,73 | 43 s |
| **Total por Animação com um ajuste** | 41 | 19,2 mil | 635 mil | **US$ 1,42** | ~4 min |

O render final em 1080p30 (feito pelo worker, sem turnos) leva cerca de 2 a 3 min.

Primeiro ciclo real da Fila, em 21/12/2026: a Animação `mru-grafico-velocidade` (7 cenas, 106 s) custou US$ 0,08 no Roteiro e US$ 0,64 na Animação (30 turnos, uma rodada; ciclo de 4 min 25 s com render e envio).

| Etapa | Turnos | Tokens de saída | Cache lido | Custo equivalente | Tempo do Claude |
|---|---|---|---|---|---|
| Apostila (Velocidade média, ~1.270 palavras) | 1 | 4,3 mil | 2,6 mil | US$ 0,12 | 38 s |

Notas:

- Uma primeira tentativa de Animação gastou mais US$ 1,43 (2 rodadas, 45 turnos) porque o `dvisvgm` não estava no PATH do Claude; corrigido (o worker passa o PATH do venv e do TinyTeX para o `claude -p`).
- O Ajuste com `--resume` relê o contexto da sessão anterior, por isso o cache lido é alto mesmo com poucos turnos.
- O Roteiro sem ferramentas, plugins nem MCP custa cerca de um quinto de uma chamada com o contexto padrão do Claude Code.
