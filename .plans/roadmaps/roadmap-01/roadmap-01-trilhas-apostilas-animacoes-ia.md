---
titulo: Roadmap da nova versão do "Minhas Aulas" (Trilhas, Apostilas e Animações por IA)
data: 2026-12-21
status: aprovado
tipo: roadmap
numero: "01"
triagem: ok
---

# Roadmap: Trilhas de estudo com Apostilas e Animações geradas por IA

## Contexto

Hoje o site é um portfólio estático (`index.html`, `js/main.js`, `css/styles.css`, `dados/aulas.js`) publicado no GitHub Pages, sem build. A nova versão mantém a landing page e o portfólio de **Aulas** e acrescenta **Trilhas** (Trilha → Módulo → Tópico) com **Apostila** e **Animações** de Física geradas por IA, montadas pelo Levi e pelo Professor num painel de administração.

Restrição central: custo zero além da assinatura do Claude que já existe. Por isso a geração roda num worker no PC do Levi com `claude -p` ([ADR 0001](../docs/adr/0001-geracao-de-animacoes-num-worker-local.md)) e o repositório faz papel de banco de dados ([ADR 0002](../docs/adr/0002-repositorio-git-como-banco-de-dados.md)). O vocabulário está em `GLOSSARY.md`.

Decisões já fechadas na sabatina: site público sem login; Astro no GitHub Pages; Apostila rascunhada pelo Claude e revisada pelo Professor (página + PDF); Animações de 1 a 3 min em Manim, visual de caderno de laboratório, narração por TTS local; fluxo Roteiro aprovado → render → rascunho privado no Google Drive do Levi → aprovação → publicação; ajuste por comentário corrige só o vídeo; login no painel com GitHub via Cloudflare Worker gratuito; worker como serviço systemd. Ordem: prova do worker primeiro.

Ambiente verificado: `claude`, `node` 24, `python3` 3.12 e `ffmpeg` instalados; Manim ainda não.

## Estrutura alvo do repositório

```
conteudo/            fonte da verdade, lida pelo site e pelo worker
  aulas/             uma Aula por arquivo (migra dados/aulas.js)
  trilhas/<trilha>/  trilha.md, <modulo>/modulo.md, <modulo>/<topico>.md (Apostila no corpo)
  animacoes/<id>.json  Animação: tópico, estado, Roteiro, comentários, link do Drive
site/                Astro (landing, portfólio, Trilhas, /painel)
worker/              Python: fila, Claude headless, Manim, TTS, Drive
oauth/               Cloudflare Worker da troca OAuth do GitHub
docs/adr/, GLOSSARY.md
```

---

## Fase 1: Prova do worker (linha de comando)

**Objetivo:** gerar uma Animação de MRU de ponta a ponta com um comando, sem site nem fila. É o maior risco técnico.

1. **Ambiente** `worker/` com `uv`: `manim`, `manim-voiceover`, Piper (voz `pt_BR-faber-medium`; alternativa Kokoro), `google-api-python-client`. LaTeX mínimo para `MathTex` (`texlive-latex-extra` ou TinyTeX).
2. **Tema caderno** (`worker/tema/caderno.py`): fundo `--papel #FBFCF8`, grade `--quadriculado #C9DCEB`, tinta `#1F3A8A`, destaque `#C8322B`, marca-texto `#FFE45C`, fonte Kalam para `Text`. Os valores vêm de `css/styles.css:1-18`; mantê-los num só lugar (JSON de tokens) quando o site migrar.
3. **Serviço de voz** para `manim-voiceover` usando Piper, com cache por hash da fala. As falas sincronizam a animação (`with self.voiceover(...)`), sem cálculo manual de tempo.
4. **Etapa Roteiro:** `claude -p --output-format json` com prompt versionado em `worker/prompts/roteiro.md` (tópico, objetivo, público, 1 a 3 min) → JSON validado (cenas com fala + descrição visual).
5. **Etapa Animação:** `claude -p` agêntico num diretório de trabalho isolado por Animação, com ferramentas restritas (`--allowedTools "Read,Write,Edit,Bash(manim:*)"`), prompt `worker/prompts/animacao.md` + Roteiro + tema. O Claude escreve a cena, renderiza e corrige os próprios erros; limite de tentativas e de tempo.
6. **Etapa Ajuste:** mesmo diretório + código anterior + comentário → nova renderização mantendo o Roteiro.
7. **Upload** para pasta privada "Rascunhos" no Drive do Levi (OAuth de app desktop, token salvo localmente); ao publicar, move para "Publicadas" e libera "qualquer pessoa com o link". Pasta de rascunhos compartilhada com o Professor.
8. **Limite de uso:** detectar a mensagem/código de limite do `claude -p` e devolver "pausado até X" em vez de falhar.

CLI: `python -m worker roteiro|animar|ajustar|publicar <arquivo>`.

**Pronto quando:** uma Animação de MRU de 1 a 3 min, narrada em pt-BR, no visual de caderno, está no Drive; um ajuste por comentário funciona; o consumo da assinatura por Animação foi anotado.

## Fase 2: Migração para Astro e Trilhas públicas

**Objetivo:** o site atual reconstruído em Astro, igual visualmente, mais as páginas de Trilha e Tópico lendo `conteudo/`.

1. Projeto `site/` em Astro; deploy no GitHub Pages por GitHub Actions (substitui a publicação direta da raiz).
2. Landing page e portfólio portados: `css/styles.css` reaproveitado quase inteiro; as funções de `js/main.js` (`montarSobre`, `montarContato`, `criarCartao`, `criarDestaque`, `marcarMenu`) viram componentes Astro; a regra da **Aula em destaque** (última da lista) se mantém.
3. Content collections com schema (Zod) para Aulas, Trilhas, Módulos, Tópicos e Animações; migração de `dados/aulas.js` para `conteudo/aulas/`.
4. Páginas: `/trilhas`, `/trilhas/<trilha>`, `/trilhas/<trilha>/<modulo>/<topico>` com Apostila (Markdown + `remark-math`/`rehype-katex`), Animações publicadas (embed do Drive), Animações citadas e Aulas relacionadas. Só aparece o que está publicado.
5. PDF da Apostila gerado no build: página de impressão do Tópico + Playwright no Actions, link "Baixar PDF".
6. Uma Trilha de exemplo (Cinemática → MRU) com a Animação da Fase 1.
7. Remover `index.html`, `js/`, `dados/` antigos; atualizar `README.md`.

**Pronto quando:** o site publicado tem a landing idêntica e a Trilha de exemplo navegável, com fórmulas, PDF e a Animação.

## Fase 3: Fila no repositório e worker como serviço

**Objetivo:** o worker trabalha sozinho a partir de arquivos em `conteudo/`.

1. **Estados da Animação** em `conteudo/animacoes/<id>.json`: `pedida → roteiro_em_revisao → roteiro_aprovado → produzindo → em_revisao → (ajuste_pedido → produzindo) → publicada | descartada`, mais `pausada` (limite de uso) e `falhou` (com motivo). Pedido de rascunho de Apostila: campo no Tópico (`apostila: pedida → rascunho → publicada`).
2. Laço do worker: `git pull` → pega o item mais antigo em estado acionável → executa a etapa da Fase 1 → grava o resultado e o novo estado → commit e push com autor "worker". Um item por vez; trava por arquivo de lock.
3. Etapa de rascunho de Apostila (`worker/prompts/apostila.md`): Markdown com LaTeX gravado no Tópico em estado `rascunho`.
4. `systemd --user`: serviço + timer (ex.: a cada 5 min); logs no journal; retomada automática depois de `pausada`.

**Pronto quando:** editar um JSON à mão para `pedida` e dar push faz, sem intervenção, o Roteiro aparecer no repo; aprovar à mão faz o vídeo chegar ao Drive e o estado virar `em_revisao`.

## Fase 4: Painel de administração

**Objetivo:** o Professor faz tudo pelo navegador, sem editar arquivos.

1. **OAuth:** GitHub OAuth App + Cloudflare Worker (`oauth/`) que troca o `code` pelo token; o painel guarda o token no navegador e confere se o usuário tem permissão de escrita no repositório. Conta GitHub para o Professor, adicionada como colaborador.
2. Rota `/painel` no Astro, client-side, falando direto com a API REST do GitHub (ler e gravar arquivos de `conteudo/` em commits).
3. Telas:
   - **Trilhas:** criar e ordenar Trilhas, Módulos e Tópicos; vincular Aulas e citar Animações.
   - **Apostila:** editor Markdown com pré-visualização KaTeX; "Pedir rascunho ao Claude"; publicar.
   - **Animações:** pedir (tópico + descrição); revisar e editar o Roteiro; aprovar; assistir ao rascunho (embed do Drive); aprovar, pedir ajuste com comentário ou descartar.
   - **Aulas:** cadastrar Aula do portfólio (substitui o passo a passo do README).
   - **Fila:** estado de cada item, se o worker está pausado e até quando.
4. Avisos claros de que a geração depende do PC do Levi ligado e de que o site leva 1 a 2 min para se atualizar após publicar.

**Pronto quando:** o Professor, do computador dele, cria um Tópico, pede rascunho de Apostila e uma Animação, aprova Roteiro e vídeo, e ambos aparecem no site.

## Fase 5: Conteúdo real e entrega

1. Montar com o Professor a primeira Trilha real (ex.: 1ª série) e produzir as primeiras Animações; ajustar os prompts com o que der errado.
2. README novo em duas partes: guia do Professor (painel) e guia técnico do Levi (worker, Drive, OAuth, deploy).
3. Revisar `GLOSSARY.md` e registrar ADRs que surgirem (ex.: Astro e PDF no build, se houver trade-off real).

## Riscos a acompanhar

- **Qualidade da física gerada:** mitigada pela aprovação do Roteiro e do vídeo; registrar erros recorrentes nos prompts.
- **Limite da assinatura:** medir na Fase 1; a fila absorve a espera.
- **Voz pt-BR:** se o Piper soar mal, testar Kokoro antes da Fase 3.
- **Drive:** limites de reprodução em vídeos muito acessados; se acontecer, reavaliar a hospedagem.
- **Termos de uso:** o worker atende só vocês dois, no PC do Levi; não expor a geração a terceiros.

## Verificação

- Fase 1: rodar a CLI para um Tópico de MRU e assistir ao vídeo no Drive; repetir com um comentário de ajuste.
- Fase 2: `npm run build` e `npm run preview` em `site/`; comparar a landing com a versão atual no navegador (desktop e mobile); conferir fórmulas, PDF e embed; deploy pelo Actions.
- Fase 3: ciclo completo dirigido só por commits em `conteudo/animacoes/`; simular limite de uso e confirmar `pausada` e retomada; `journalctl --user -u` para os logs.
- Fase 4: login com uma conta colaboradora e uma não colaboradora (deve ser recusada); fluxo completo do Professor no navegador.
- Ao fim de cada fase: atualizar `GLOSSARY.md` e ADRs se o modelo mudar.
