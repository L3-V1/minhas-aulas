---
titulo: Fase 1 do Roadmap 01: prova do worker (linha de comando)
data: 2026-12-21
status: implementado
implementado_em: 2026-12-21
tipo: phase
numero: "01"
pai: roadmaps/roadmap-01
triagem: ok
---

# Fase 1 do Roadmap 01: prova do worker (linha de comando)

## Contexto

O roadmap (`.plans/roadmaps/roadmap-01/roadmap-01-trilhas-apostilas-animacoes-ia.md`) começa pela parte mais arriscada: provar que dá para gerar uma Animação de MRU de 1 a 3 min, narrada em pt-BR e no visual de caderno, usando só `claude -p` (assinatura), Manim e TTS local, e entregá-la num rascunho privado no Drive. Ainda não tem site, fila nem systemd. O resultado esperado é uma CLI `python -m worker roteiro|animar|ajustar|publicar <arquivo>` e a primeira Animação no Drive, com o consumo da assinatura anotado.

Ambiente: Ubuntu 24.04, 12 núcleos, 7 GB de RAM; já tem `uv`, `claude` 2.1, `python3` 3.12, `ffmpeg` e `libcairo2-dev`. Faltam LaTeX (vamos usar **TinyTeX**, sem sudo), Piper, a fonte Kalam e o projeto do Google Cloud (passo a passo abaixo).

## Estrutura criada

```
worker/
  pyproject.toml          uv; python 3.12
  worker/__main__.py      CLI (argparse): roteiro | animar | ajustar | publicar
  worker/config.py        caminhos (raiz do repo, ~/.local/share/minhas-aulas/), limites
  worker/animacao.py      ler/gravar conteudo/animacoes/<id>.json (dataclass simples)
  worker/claude.py        chamada ao claude -p, parse do JSON, detecção de limite
  worker/roteiro.py       etapa Roteiro + validação (pydantic)
  worker/producao.py      etapas animar e ajustar (diretório de trabalho, tentativas)
  worker/voz.py           PiperService para manim-voiceover, cache por hash
  worker/drive.py         OAuth desktop, upload, mover, permissões
  tema/tokens.json        cores e fontes (fonte única; o site lê na Fase 2)
  tema/caderno.py         CadernoScene: fundo, grade, padrões de Text/MathTex
  prompts/roteiro.md, prompts/animacao.md, prompts/ajuste.md
  fontes/Kalam-*.ttf      fonte (OFL), registrada via manimpango.register_font
  README.md               instalação e uso (curto)
conteudo/animacoes/mru-introducao.json   o pedido de exemplo
```

Saídas pesadas ficam fora do repo: `~/.local/share/minhas-aulas/trabalho/<id>/` (cena, mídia, logs) e `.../voz-cache/`, `.../drive-token.json`. `worker/.gitignore` cobre `.venv`, `media/`, `__pycache__`, `client_secret*.json`.

## Passos

1. **Ambiente**
   - `uv init --package worker`; dependências: `manim`, `manim-voiceover`, `piper-tts`, `pydantic`, `google-api-python-client`, `google-auth-oauthlib`.
   - TinyTeX: `curl -sL https://yihui.org/tinytex/install-bin-unix.sh | sh`, depois `tlmgr install standalone preview doublestroke relsize fundus-calligra wasysym physics dvisvgm babel-portuges amsmath`. Documentar no README do worker.
   - Voz `pt_BR-faber-medium` (`.onnx` + `.json`) baixada do repositório oficial do Piper no Hugging Face para `~/.local/share/minhas-aulas/vozes/` (vou pedir sua confirmação antes do download).
   - Kalam (Google Fonts, OFL) em `worker/fontes/`.
   - Teste de fumaça: uma cena com `Text("Olá", font="Kalam")` e `MathTex(r"s = s_0 + v t")` renderiza em `-ql`.

2. **Tema caderno** (`tema/tokens.json` + `tema/caderno.py`)
   - Tokens tirados de `css/styles.css:1-18`: papel `#FBFCF8`, quadriculado `#C9DCEB`, tinta `#1F3A8A`, vermelho `#C8322B`, marca-texto `#FFE45C`, fita `#E9DFC0`, fontes Kalam/Atkinson.
   - `CadernoScene(VoiceoverScene)`: `camera.background_color` = papel, `NumberPlane` sem eixos com linhas no quadriculado, `Text`/`MathTex` com cor tinta por padrão, helpers `destacar(mobj)` (retângulo marca-texto atrás) e `titulo(texto)`. 1080p30 na versão final.

3. **Voz** (`worker/voz.py`)
   - `PiperService(SpeechService)` do manim-voiceover: sintetiza com `piper.PiperVoice` para WAV → MP3 via ffmpeg; o cache do próprio `SpeechService` já usa hash do texto + config, apontado para `voz-cache/`.
   - Cenas usam `with self.voiceover(text=...) as tracker:` e `run_time=tracker.duration`.

4. **Chamada ao Claude** (`worker/claude.py`)
   - `rodar(prompt, cwd, allowed_tools=None, timeout)` → `subprocess.run(["claude","-p",prompt,"--output-format","json", ...])`; lê `result`, `is_error`, `total_cost_usd`, `num_turns`, `duration_ms`, `usage` e devolve um objeto.
   - Limite de uso: se `is_error` e o texto casar com "usage limit"/"limit reached|resets" (padrão a confirmar provocando o erro ou lendo a saída real), levanta `LimitePausado(ate=datetime)`; a CLI imprime "pausado até X" e sai com código 75, sem marcar falha.
   - Cada chamada grava uma linha em `~/.local/share/minhas-aulas/consumo.jsonl` (etapa, id, turnos, tokens, custo equivalente, duração) para medir a assinatura.

5. **Etapa Roteiro** (`python -m worker roteiro conteudo/animacoes/mru-introducao.json`)
   - Entrada: `topico`, `objetivo`, `publico`, `duracao_alvo` do JSON.
   - `prompts/roteiro.md` (versionado, com `{{placeholders}}`) pede JSON: `titulo`, `cenas[]` com `fala` (pt-BR, falada) e `visual` (o que aparece), soma estimada 1 a 3 min (~150 palavras/min).
   - Extrai o JSON da resposta, valida com pydantic; se inválido, uma nova tentativa com o erro. Grava em `roteiro` e estado `roteiro_em_revisao`. Aprovação nesta fase: editar o JSON à mão para `roteiro_aprovado`.

6. **Etapa Animação** (`animar`)
   - Diretório `trabalho/<id>/` com cópias de `tema/`, `fontes/`, `voz.py` e `roteiro.json`.
   - `claude -p` com `prompts/animacao.md` + Roteiro, `cwd` no diretório, `--allowedTools "Read,Write,Edit,Bash(manim:*),Bash(uv run manim:*)"`, `--permission-mode acceptEdits`, `--max-turns 40`, timeout 25 min. Instruções: escrever `cena.py` com uma `CadernoScene`, uma `voiceover` por cena do Roteiro, renderizar em `-ql`, ler os erros e corrigir até passar.
   - Depois que o Claude termina, o worker confere que existe o MP4 em `-ql`, renderiza a versão final em `-qh` ele mesmo (sem gastar turnos), confere a duração com `ffprobe` (60 a 180 s, tolerância) e grava `video_local`, `sessao_claude` (session_id) e estado `produzindo → em_revisao` após o upload.
   - Até 2 rodadas: se não sair vídeo, roda de novo com `--resume <session_id>` e o log do erro; depois disso estado `falhou` com motivo.

7. **Etapa Ajuste** (`ajustar <arquivo> --comentario "..."`)
   - Mesmo diretório; `prompts/ajuste.md` + comentário + "não mude o Roteiro". Prefere `--resume` da sessão anterior; se expirada, começa nova sessão lendo `cena.py`. Mesmo pós-processamento; o comentário vai para `comentarios[]` com data. Sobrescreve o arquivo no Drive (nova revisão, mesmo link).

8. **Drive** (`worker/drive.py`)
   - Passo a passo no README (feito por você, uma vez): console.cloud.google.com → criar projeto "minhas-aulas" → ativar Google Drive API → tela de consentimento "Externo", modo teste, você como usuário de teste → Credenciais → ID do cliente OAuth tipo **App para computador** → baixar JSON para `~/.config/minhas-aulas/client_secret.json`. Escopo `drive.file` (só arquivos criados pelo app).
   - Primeira execução abre o navegador (`InstalledAppFlow.run_local_server`); token em `~/.local/share/minhas-aulas/drive-token.json`. Obs.: em modo teste o refresh token expira em 7 dias; publicar o app (sem verificação, uso próprio) evita isso. Fica anotado.
   - Cria (se não existir) as pastas "Minhas Aulas/Rascunhos" e "Minhas Aulas/Publicadas"; IDs em `~/.local/share/minhas-aulas/drive.json`. Compartilhar "Rascunhos" com o Professor: comando `python -m worker drive compartilhar <email>` (você roda, confirmando o e-mail).
   - Upload resumível do MP4 para Rascunhos; grava `drive_id` e `drive_link` no JSON.
   - `publicar`: move para Publicadas, permissão `anyone/reader`, estado `publicada`.

9. **JSON da Animação** (`conteudo/animacoes/mru-introducao.json`), formato mínimo que a Fase 3 vai estender:
   `id, topico, objetivo, publico, duracao_alvo, estado, roteiro, comentarios[], drive_id, drive_link, tentativas, motivo_falha, atualizado_em`. Escrita atômica (tmp + rename), JSON com indentação 2 e UTF-8 para diffs legíveis.

10. **Registro**: atualizar `GLOSSARY.md` só se surgir termo novo; anotar consumo medido no README do worker e marcar a Fase 1 como concluída no roadmap.

## Verificação

- `uv run manim -ql` do teste de fumaça: fundo de caderno, Kalam e fórmula visíveis.
- `uv run python -m worker roteiro conteudo/animacoes/mru-introducao.json` → JSON com `roteiro` válido e estado `roteiro_em_revisao`; ler e aprovar à mão.
- `animar` → MP4 1080p de 1 a 3 min no Drive em Rascunhos; assistir: narração pt-BR sincronizada, visual de caderno, física correta.
- `ajustar --comentario "deixe o gráfico s×t maior"` → mesmo link no Drive com o vídeo novo, Roteiro inalterado.
- `publicar` → link abre numa aba anônima.
- Limite de uso: testar `claude.py` com uma saída simulada de limite (fixture) e confirmar "pausado até X" e código 75.
- `consumo.jsonl` com as três etapas; resumo do consumo anotado no README.

Commits por passo (ambiente+tema, voz, roteiro, animação, drive), só quando você pedir.
