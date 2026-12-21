# Minhas Aulas

Site do professor Sidnei Ribeiro de Moraes (Física, E. E. Prof. Primo Ferreira): o portfólio com os vídeos das aulas e experimentos e as **Trilhas** de estudo, com Apostilas e Animações. Publicado no GitHub Pages em <https://l3-v1.github.io/minhas-aulas/>.

## Como o site é montado

O site é feito em [Astro](https://astro.build) e fica em `site/`. Os textos, as Aulas e as Trilhas ficam em `conteudo/`, em arquivos simples. A cada push na `main`, o GitHub Actions (`.github/workflows/deploy.yml`) monta o site, gera o PDF de cada Apostila e publica no Pages. Leva uns dois minutos.

Se algum arquivo de `conteudo/` tiver um erro (um campo faltando, um link incompleto), a montagem falha e o site publicado continua como estava. A mensagem do erro aparece na aba **Actions** do GitHub, com o nome do arquivo e do campo.

## Pastas

```
conteudo/
  professor.yaml          textos da capa, do Sobre e do Contato
  aulas/<nome>.md         uma Aula por arquivo
  aulas/img/              as imagens das Aulas
  trilhas/<trilha>/trilha.md                  uma Trilha (ex.: 1-serie)
  trilhas/<trilha>/<modulo>/modulo.md         um Módulo dela (ex.: cinematica)
  trilhas/<trilha>/<modulo>/<topico>.md       um Tópico, com a Apostila no corpo
  animacoes/<id>.json     as Animações geradas pelo worker
site/                     o site em Astro (páginas, componentes, estilos, painel)
oauth/                    o Cloudflare Worker do login do painel
worker/                   o gerador de Animações (ver worker/README.md)
```

As cores e fontes do caderno ficam em `worker/tema/tokens.json` e valem tanto para o site quanto para as Animações.

## Painel (guia do Professor)

O painel fica em <https://l3-v1.github.io/minhas-aulas/painel/> (não aparece no menu do site). Por ele dá para fazer tudo sem editar arquivos: cada ação grava um commit no repositório em nome de quem está logado.

1. **Entrar.** Clique em **Entrar com GitHub** e autorize o "Minhas Aulas painel" na primeira vez. Só entra quem é colaborador do repositório; outra conta vê "Esta conta não tem permissão para editar o site". O login dura até você clicar em **Sair**.
2. **Criar um Tópico.** Na aba **Trilhas**, use **+ Nova Trilha**, **+ Novo Módulo** e **+ Novo Tópico** (título e resumo). As setas ↑ ↓ mudam a ordem. O endereço do Tópico no site sai do título na criação e não muda depois.
3. **Pedir a Apostila.** Abra o Tópico, escreva (se quiser) uma orientação e clique em **Pedir rascunho ao Claude**. O worker escreve o rascunho no próximo ciclo; ele aparece no editor com o estado `rascunho`. Revise o texto, veja a pré-visualização ao lado (com as fórmulas) e clique em **Publicar**. **Despublicar** tira do site e volta a rascunho.
4. **Pedir uma Animação.** No Tópico (ou na aba **Animações**), **+ Pedir Animação**: assunto, objetivo, público e duração (1 a 3 min).
5. **Aprovar o Roteiro.** Quando o estado virar "Roteiro para revisar", abra a Animação: edite o título e as cenas (fala e visual), acompanhe a duração estimada e clique em **Aprovar Roteiro**. **Gerar de novo** pede outro Roteiro.
6. **Aprovar o vídeo.** Quando virar "vídeo para revisar", o rascunho aparece na página (ele está na pasta Rascunhos do Drive do Levi, compartilhada com você). **Aprovar e publicar** põe no site; **Pedir ajuste** manda um comentário para refazer só o vídeo; **Descartar** encerra.
7. **Cadastrar uma Aula.** Na aba **Aulas**, **+ Cadastrar Aula**: título, descrição, link do vídeo (no Drive, compartilhado como "Qualquer pessoa com o link") e imagem. A Aula nova fica por último e vira a Aula em destaque.
8. **Fila.** A aba **Fila** mostra o que o worker ainda vai fazer, do mais antigo para o mais novo, e avisa quando o PC do Levi parece desligado.

Duas coisas para lembrar: a geração de Apostilas e Animações roda no PC do Levi e só anda com ele ligado; e, depois de publicar, o site leva 1 a 2 min para atualizar. Se o painel avisar "Este item foi atualizado", outra pessoa (ou o worker) mexeu no mesmo item: recarregue a página e refaça a mudança.

Sem o painel, uma Aula também pode ser criada pelo site do GitHub: envie a imagem para `conteudo/aulas/img/` e crie `conteudo/aulas/<nome>.md` com `titulo`, `descricao`, `imagem: ./img/<nome>.jpg`, `video` e `ordem` (maior que a das outras).

## Painel: configuração (para o Levi)

O painel é uma página estática; o login usa um GitHub App e um Cloudflare Worker gratuito (`oauth/`) que troca o código do GitHub pelo token, porque o segredo do App não pode ir para o navegador ([ADR 0003](docs/adr/0003-login-do-painel-com-github-app.md)).

1. **GitHub App.** Em <https://github.com/settings/apps/new>: nome "Minhas Aulas painel"; Homepage `https://l3-v1.github.io/minhas-aulas/`; Callback URLs `https://l3-v1.github.io/minhas-aulas/painel/` e `http://localhost:4321/minhas-aulas/painel/`; marque **Expire user authorization tokens**; desmarque **Webhook → Active**; permissões de repositório **Contents: Read and write** (Metadata: Read-only vem junto); "Only on this account". Depois de criar, anote o **Client ID** e gere um **client secret**.
2. **Instalar o App** (página do App → Install App) só nos repositórios `minhas-aulas` e `minhas-aulas-teste`.
3. **Worker OAuth.** Em `oauth/`, troque `CLIENT_ID` em `wrangler.toml` pelo Client ID e publique:

   ```bash
   cd oauth && npm install && npx wrangler login
   ```

   ```bash
   npx wrangler secret put CLIENT_SECRET
   ```

   ```bash
   npx wrangler deploy
   ```

   O endereço publicado (`https://minhas-aulas-oauth.<conta>.workers.dev`) é o `PUBLIC_OAUTH_URL`. `npm test` em `oauth/` roda os testes do Worker.
4. **Variáveis do build.** Para o site publicado:

   ```bash
   gh variable set PAINEL_CLIENT_ID --body "<Client ID>"
   ```

   ```bash
   gh variable set PAINEL_OAUTH_URL --body "https://minhas-aulas-oauth.<conta>.workers.dev"
   ```

   Para o desenvolvimento, copie `site/.env.example` para `site/.env` e preencha (com `PUBLIC_REPO=L3-V1/minhas-aulas-teste`, o repositório de teste, uma cópia de `conteudo/`).
5. **Conta do Professor.** Ele cria uma conta em <https://github.com/signup> (e-mail dele, senha só dele, de preferência com verificação em duas etapas). Depois, em **Settings → Collaborators** do `minhas-aulas`, convide o usuário dele (papel **Write**); ele aceita o convite pelo e-mail ou em <https://github.com/notifications>. Só então o **Entrar com GitHub** do painel funciona para ele.

## Como mudar os outros textos

Todos ficam em `conteudo/professor.yaml`:

- `apresentacao`: a frase da capa.
- `sobre`: os parágrafos da seção Sobre, um item (linha começando com `-`) por parágrafo.
- `comoTrabalho`: as notas de "Como eu trabalho", cada uma com `titulo` e `texto`.
- `chamadaContato`: o convite que aparece na seção Contato.
- `email` e `foto`: o e-mail do botão de contato e, se quiser, uma foto sua.

Os textos marcados com `# RASCUNHO` foram escritos como ponto de partida: revise antes de publicar. Se apagar um desses campos, a parte correspondente some da página. Se um texto tiver dois-pontos (`:`), coloque-o entre aspas.

## Trilhas, Apostilas e Animações

Um Tópico aparece no site quando tem a Apostila publicada (`apostila: publicada`) ou pelo menos uma Animação publicada; Módulos e Trilhas aparecem quando têm algum Tópico visível. Uma Animação entra no Tópico indicado em `topico_id` só com `estado: publicada`. A Apostila é escrita em Markdown, com fórmulas entre `$...$` (na linha) ou `$$...$$` (em destaque), e o PDF dela é gerado na montagem.

## Rodar no computador

Precisa de Node 24. Dentro de `site/`:

```bash
npm install
```

```bash
npm run dev
```

Abre o site em <http://localhost:4321/minhas-aulas/> e recarrega a cada alteração (sem os PDFs).

```bash
npm run build
```

Monta o site em `site/dist/` e gera os PDFs das Apostilas (usa o Chromium do Playwright: `npx playwright install chromium` na primeira vez).

```bash
npm run preview
```

Serve o que o `build` montou, como vai ficar no ar. `npm run check` confere os tipos e `npm test` roda os testes do painel.

## Sugestão

Três das imagens atuais são ilustrações geradas por IA (uma delas tem um balão com texto em japonês). Trocar por fotos reais das aulas deixaria o portfólio mais fiel ao trabalho: basta enviar a nova imagem com o mesmo nome da antiga.
