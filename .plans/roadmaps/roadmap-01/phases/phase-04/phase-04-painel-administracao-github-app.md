---
titulo: "Fase 4 do Roadmap 01: painel de administração"
data: 2026-12-21
status: implementado-com-pendencias
implementado_em: 2026-12-21
tipo: phase
numero: "04"
pai: roadmaps/roadmap-01
triagem: ok
---

# Fase 4 do Roadmap 01: painel de administração

## Contexto

Fases 1 a 3 prontas: o site Astro (`site/`) lê `conteudo/` e mostra só o publicado; o worker (`worker/worker/fila.py`) roda a cada 5 min no PC do Levi e avança Animações e Apostilas lendo os estados dos arquivos e commitando como `worker`. Hoje, pedir, aprovar ou publicar exige editar JSON/Markdown e dar push. A Fase 4 dá ao Professor um painel no navegador que faz essas edições por commits na API do GitHub ([ADR 0002](../docs/adr/0002-repositorio-git-como-banco-de-dados.md)), sem servidor além de um Cloudflare Worker gratuito para o OAuth.

Decisões desta fase:
- **GitHub App** (não OAuth App): token de usuário limitado ao repositório onde o App está instalado e à permissão `Contents: read/write` (+ `Metadata: read`), expira em 8 h; o Cloudflare Worker troca o `code` e faz o refresh. Registrar como ADR 0003.
- **Preact** como ilha `client:only` em `/painel/`.
- **Repo de teste**: o painel lê o repositório de `PUBLIC_REPO` (default `L3-V1/minhas-aulas`); no desenvolvimento aponta para `L3-V1/minhas-aulas-teste` (cópia de `conteudo/`, App instalado nele também).
- Conta GitHub do Professor ainda não existe: passo a passo no README; o Levi cria o convite.

## Passos

### 1. Login (`oauth/` + GitHub App)

- **GitHub App** "Minhas Aulas painel" (configuração manual, documentada): callback `https://l3-v1.github.io/minhas-aulas/painel/` e `http://localhost:4321/minhas-aulas/painel/`; "Expire user authorization tokens" ligado; sem webhook; instalado só em `minhas-aulas` e `minhas-aulas-teste`.
- **Cloudflare Worker** `oauth/` (`wrangler`, TypeScript, sem dependências): `POST /token {code}` e `POST /refresh {refresh_token}` → repassa para `https://github.com/login/oauth/access_token` com `client_id`/`client_secret` (secrets do wrangler) e devolve o JSON. CORS só para as duas origens do callback; rejeita outras. `wrangler.toml`, `npx wrangler deploy`, `wrangler secret put CLIENT_SECRET`.
- **No navegador** (`site/src/painel/auth.ts`): botão "Entrar com GitHub" → `github.com/login/oauth/authorize?client_id&state` (state aleatório em `sessionStorage`, conferido na volta); troca o `code` no Worker; guarda `{access, refresh, expira}` em `localStorage`; renova sozinho antes de expirar e num 401. Depois do login, `GET /repos/{repo}`: sem `permissions.push` (ou 404 por o App não estar instalado/o usuário não ter acesso) → tela "Esta conta não tem permissão para editar o site" e apaga o token. "Sair" apaga tudo.
- Página `/painel/` com `<meta name="robots" content="noindex">`, CSP restritiva (só `api.github.com`, o Worker, fontes, Drive em `frame-src`) e fora do menu público.

### 2. Camada de dados (`site/src/painel/github.ts`, `conteudo.ts`)

- **Leitura**: uma chamada `GET /git/trees/main?recursive=1` para listar `conteudo/`, depois blobs sob demanda (cache por `sha`). Monta a árvore Trilha → Módulo → Tópico, Aulas e Animações no navegador.
- **Escrita**: sempre um commit atômico pela Git Data API (blobs → tree sobre o `main` atual → commit → `PATCH refs/heads/main` sem force), autor = usuário logado. Se o ref andou (422, o worker commitou no meio): recarrega `main`; se os arquivos tocados não mudaram de `sha` desde a leitura, refaz a tree e tenta de novo (até 3x); se mudaram, mostra "Este item foi atualizado (pelo worker ou por outra pessoa). Recarregue para ver a versão nova", sem sobrescrever.
- **Mensagens de commit** no padrão do repo (`chore(conteudo): aprova o roteiro de mru-introducao`). `[skip ci]` quando a mudança não altera o site público: tudo em `conteudo/animacoes/` (a publicação passa pelo worker) e Tópicos cuja Apostila não está nem fica `publicada`. Publicar Apostila, editar Tópico publicado, ordenar e Aulas disparam o deploy.
- **Frontmatter sem reformatar**: biblioteca `yaml` (eemeli) com `parseDocument` → `set` → `toString`, preservando comentários como `# RASCUNHO` (mesma garantia de `worker/worker/topico.py`).
- **Validação antes de gravar**: extrair os schemas Zod de `site/src/content.config.ts` para `site/src/lib/esquemas.ts` (sem `image()`, que fica no config) e usá-los no painel e no build, para o painel nunca gravar algo que quebre o deploy. Referências (Aulas, Animações citadas, `topico_id`) só por seletores, nunca texto livre. Slugs gerados do título (sem acento, minúsculas, hífen) e imutáveis depois de criados (a URL pública e o `topico_id` dependem deles).

### 3. Telas (`site/src/painel/telas/*.tsx`)

Visual do site (`site/src/estilos/styles.css` + tokens), CSS próprio do painel em `site/src/painel/painel.css`. Navegação por abas com hash (`#trilhas`, `#animacoes`...). Feedback de sucesso/erro em toda ação ("Gravado. O site atualiza em 1 a 2 min").

- **Trilhas**: árvore editável; criar Trilha/Módulo/Tópico (título, descrição/resumo); ordenar com botões subir/descer (regrava `ordem` de todos os irmãos num só commit); excluir só o que estiver vazio (Tópico sem Animações próprias); no Tópico, vincular Aulas e citar Animações publicadas de outros Tópicos.
- **Apostila** (dentro do Tópico): editor Markdown (textarea) com pré-visualização ao lado pelo mesmo pipeline do site (`unified` + `remark-parse` + `remark-math` + `remark-rehype` + `rehype-katex` + `rehype-stringify`); "Pedir rascunho ao Claude" com campo `orientacao_apostila` → `apostila: pedida`; mostra o estado (`pedida`, `rascunho`, `publicada`, `falhou` com a mensagem do último commit do arquivo); "Publicar" / "Despublicar" (volta a `rascunho`).
- **Animações**: lista por Tópico e estado. Pedir (Tópico, título do assunto, objetivo, público, duração 1 a 3 min) → JSON `pedida` com id gerado. Em `roteiro_em_revisao`: editar título e cenas (fala + visual, adicionar/remover/reordenar), duração estimada ao vivo com a regra do worker (150 palavras/min, 60 a 180 s, `worker/worker/roteiro.py`), "Aprovar roteiro" ou "Gerar de novo" (volta a `pedida`). Em `em_revisao`: embed do Drive (`/preview`; avisa que o rascunho só abre para quem tem acesso à pasta Rascunhos), "Aprovar e publicar" (`aprovada`), "Pedir ajuste" (comentário `{texto, em}` + `ajuste_pedido`), "Descartar" (com confirmação). Em `falhou`: motivo e "Tentar de novo" (volta ao `estado_anterior`).
- **Aulas**: lista e cadastro (título, descrição, link do vídeo, imagem); a imagem é reduzida no navegador (canvas, até 1200 px, JPEG) e vai no mesmo commit que o `.md`, com `ordem` = maior + 1 (vira a Aula em destaque). Editar e reordenar as existentes.
- **Fila**: itens em estado acionável ou em andamento, do mais antigo para o mais novo (mesma regra do worker: data do último commit do arquivo, via `GET /commits?path=`), com o que o worker fará; `pausada` com "pausado até X"; hora do último commit do autor `worker`. Se há item acionável parado há mais de 15 min, aviso "O PC do Levi parece desligado: a geração continua quando ele ligar".
- **Avisos fixos**: a geração depende do PC do Levi ligado; o site leva 1 a 2 min para atualizar depois de publicar.

### 4. Integração no site

- `npx astro add preact`; dependências novas: `@astrojs/preact`, `preact`, `yaml`, `unified`, `remark-parse`, `remark-rehype`, `rehype-stringify`.
- `site/src/pages/painel/index.astro` com `<Painel client:only="preact" />`, sem `Base` com menu (layout mínimo com os tokens).
- Variáveis `PUBLIC_REPO`, `PUBLIC_GITHUB_CLIENT_ID`, `PUBLIC_OAUTH_URL` em `site/.env.example`; produção no `deploy.yml` (`env:` do passo de build).

### 5. Testes

- `vitest` em `site/` para os módulos puros: edição de frontmatter preservando comentários, slug, regra de `[skip ci]`, transições de estado permitidas, duração do Roteiro, montagem do commit e o caminho de conflito (com `fetch` falso).
- Teste do Worker OAuth com `vitest` + `fetch` falso (CORS e origem recusada).

### 6. Docs

- `docs/adr/0003-login-do-painel-com-github-app.md` (por que GitHub App e não OAuth App).
- `README.md`: guia do Professor (entrar, criar Tópico, pedir Apostila e Animação, aprovar) e, para o Levi, criar o GitHub App, publicar o Worker, criar a conta do Professor e convidá-lo como colaborador (Write), instalar o App no repo.
- `worker/README.md`: trocar "Pedir à mão" por "pelo painel (ou à mão)". `GLOSSARY.md`: termo **Painel** se fizer sentido. Frontmatter de status do roadmap e desta fase.

## Arquivos

Novos: `oauth/{src/index.ts,wrangler.toml,package.json}`, `site/src/pages/painel/index.astro`, `site/src/painel/{Painel.tsx,auth.ts,github.ts,conteudo.ts,frontmatter.ts,painel.css,telas/*.tsx}`, `site/src/lib/esquemas.ts`, testes `*.test.ts`, `docs/adr/0003-*.md`, `site/.env.example`.
Alterados: `site/src/content.config.ts` (usa `esquemas.ts`), `site/astro.config.mjs`, `site/package.json`, `.github/workflows/deploy.yml`, `README.md`, `worker/README.md`, `GLOSSARY.md`.

## Verificação

1. `npm test` e `npm run build` em `site/`; `npx vitest` em `oauth/`.
2. `npm run dev` com `PUBLIC_REPO=L3-V1/minhas-aulas-teste` e o Worker publicado: login com a conta do Levi (entra) e com uma conta sem acesso ao repo (recusada, token apagado), conferido no navegador integrado.
3. No repo de teste, pelo painel: criar Tópico, ordenar, vincular Aula, cadastrar Aula com imagem; conferir os commits (`gh api repos/L3-V1/minhas-aulas-teste/commits`) e que o frontmatter manteve os comentários.
4. Conflito: editar um arquivo pelo `gh`/push enquanto o painel está aberto e gravar o mesmo item → aviso, nada sobrescrito; gravar outro item → passa.
5. Ciclo com o worker apontado para o repo de teste (`MINHAS_AULAS_REPO` num clone do teste): pedir Apostila e Animação pelo painel, ver `rascunho` e `roteiro_em_revisao` chegarem, aprovar o Roteiro, assistir ao rascunho, pedir um ajuste (cobre a pendência da Fase 3) e aprovar.
6. Troca para `L3-V1/minhas-aulas`, deploy pelo Actions e o fluxo do critério de pronto feito pelo Professor, do computador dele: cria um Tópico, pede Apostila e Animação, aprova Roteiro e vídeo, ambos aparecem no site.

## Pendências

- Criar o GitHub App "Minhas Aulas painel" e instalá-lo em `minhas-aulas` e `minhas-aulas-teste`: configuração manual do Levi no github.com (passo a passo no README).
- Criar o repositório de teste `L3-V1/minhas-aulas-teste` com a cópia de `conteudo/`: ação externa na conta do Levi, não feita sem aprovação.
- Publicar o Worker `oauth/` (`wrangler login`, `secret put CLIENT_SECRET`, `deploy`), trocar o `CLIENT_ID` em `oauth/wrangler.toml` e definir `PAINEL_CLIENT_ID`/`PAINEL_OAUTH_URL` com `gh variable set`: dependem do App e da conta Cloudflare.
- Verificação 2 a 6 (login real com conta colaboradora e não colaboradora, commits no repo de teste, conflito com push real, ciclo com o worker no repo de teste, fluxo do Professor em produção): dependem dos itens acima; a interface, os commits, o conflito e a Fila foram conferidos no navegador integrado com uma API do GitHub simulada.
- Conta GitHub do Professor e convite como colaborador (Write): depende do Professor.
