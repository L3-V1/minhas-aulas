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

Estados nesta fase: `pedida → roteiro_em_revisao → roteiro_aprovado → produzindo → em_revisao → publicada`, ou `falhou` (com `motivo_falha`). Se o limite da assinatura for atingido, a CLI imprime `pausado até X` e sai com código 75, sem marcar falha; é só rodar de novo depois.

Saídas fora do repositório, em `~/.local/share/minhas-aulas/` (ou `$MINHAS_AULAS_DADOS`):

- `trabalho/<id>/`: `cena.py`, cópia do tema, mídia do Manim e logs (`animar.log`, `ajustar.log`, `render-final.log`).
- `voz-cache/`: áudios da narração, por hash do texto.
- `vozes/`: modelo do Piper.
- `consumo.jsonl`: uma linha por chamada ao Claude (etapa, turnos, tokens, custo equivalente, duração).
- `drive-token.json` e `drive.json` (IDs das pastas).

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

Notas:

- Uma primeira tentativa de Animação gastou mais US$ 1,43 (2 rodadas, 45 turnos) porque o `dvisvgm` não estava no PATH do Claude; corrigido (o worker passa o PATH do venv e do TinyTeX para o `claude -p`).
- O Ajuste com `--resume` relê o contexto da sessão anterior, por isso o cache lido é alto mesmo com poucos turnos.
- O Roteiro sem ferramentas, plugins nem MCP custa cerca de um quinto de uma chamada com o contexto padrão do Claude Code.
