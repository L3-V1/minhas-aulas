---
titulo: "Fase 2 do Roadmap 01: migração para Astro e Trilhas públicas"
data: 2026-12-21
status: implementado-com-pendencias
implementado_em: 2026-12-21
tipo: phase
numero: "02"
pai: roadmaps/roadmap-01
triagem: ok
---

# Fase 2 do Roadmap 01: migração para Astro e Trilhas públicas

## Contexto

A Fase 1 terminou: o worker gera Animações e a primeira (`conteudo/animacoes/mru-introducao.json`, estado `publicada`, `drive_id` preenchido) já está no Drive. Hoje o site é estático (`index.html` + `js/main.js` montando tudo de `dados/aulas.js` no navegador) e o GitHub Pages publica a raiz da `main` em modo legacy, em `https://l3-v1.github.io/minhas-aulas/`.

Esta fase reconstrói o site em Astro dentro de `site/`, com a landing visualmente idêntica, e acrescenta as páginas públicas de Trilha e Tópico lendo `conteudo/`. O conteúdo passa a ser validado no build (Zod), em vez de quebrar no navegador por uma vírgula esquecida.

Decisões desta fase: Trilha de exemplo **1ª série > Cinemática > MRU**; eu escrevo a Apostila de MRU e ela entra **publicada** (o Professor revisa depois); a landing ganha só o item **Trilhas** no menu; **o Levi** troca a fonte do Pages para Actions e dá o push (eu deixo tudo commitado localmente e passo os comandos).

Ambiente: node 24, npm 11, Chromium do Playwright já em `~/.cache/ms-playwright`.

## Modelo de conteúdo (`conteudo/`)

```
conteudo/
  professor.yaml                 bloco PROFESSOR de dados/aulas.js (YAML para manter os comentários "RASCUNHO")
  aulas/<slug>.md                só frontmatter: titulo, descricao, imagem (./img/<arquivo>), video, ordem
  aulas/img/*.jpg                imagens movidas de img/aulas/
  trilhas/1-serie/trilha.md      titulo, descricao, ordem
  trilhas/1-serie/cinematica/modulo.md        titulo, descricao, ordem
  trilhas/1-serie/cinematica/mru.md           titulo, resumo, ordem, apostila (pedida|rascunho|publicada),
                                              aulas: [slugs], animacoes_citadas: [ids]; corpo = Apostila
  animacoes/<id>.json            + campo novo topico_id: "1-serie/cinematica/mru"
```

- **Aula em destaque** = maior `ordem` (substitui "última da lista"; as cinco Aulas recebem `ordem` 1 a 5 na ordem atual).
- **Animação → Tópico:** `topico_id` é o dono (o glossário diz que pertence a um único Tópico); outros Tópicos citam por `animacoes_citadas`. O worker já preserva campos desconhecidos (`extras` em `worker/worker/animacao.py`), então não precisa mudar.
- **Visibilidade derivada**, sem flag extra: um Tópico aparece se tem Apostila `publicada` ou pelo menos uma Animação `publicada`; Módulo e Trilha aparecem se têm algum Tópico visível. Animações só entram com `estado: publicada`.

## Estrutura do `site/`

```
site/
  astro.config.mjs     site https://l3-v1.github.io, base /minhas-aulas, remark-math + rehype-katex,
                       vite.server.fs.allow ['..'] (o conteúdo fica fora de site/)
  src/content.config.ts  collections com glob()/file() apontando para ../conteudo
  src/estilos/styles.css  css/styles.css movido quase inteiro
  src/layouts/Base.astro  <head>, fontes Google, :root gerado de worker/tema/tokens.json, Menu, rodapé
  src/components/  Menu, Capa (inclui o SVG do esquema), Sobre, Contato, CartaoAula, DestaqueAula,
                   EmbedAnimacao, CartaoTopico
  src/lib/conteudo.ts   consultas: aulas ordenadas, tópicos visíveis, animações de um tópico
  src/pages/index.astro
  src/pages/trilhas/index.astro, [trilha]/index.astro, [trilha]/[modulo]/[topico]/index.astro,
            [trilha]/[modulo]/[topico]/imprimir.astro, pdfs.json.ts (manifesto para o script de PDF)
  scripts/gerar-pdfs.mjs
```

## Passos

1. **Projeto Astro** em `site/` (Astro 5, TypeScript estrito, `npm create astro` mínimo). Dependências: `remark-math`, `rehype-katex`, `katex`, `playwright` (dev). `.gitignore` na raiz para `site/node_modules`, `site/dist`, `site/.astro`.

2. **Tokens num só lugar.** `Base.astro` importa `worker/tema/tokens.json` e escreve `:root { --papel: …; --marca-texto: … }` (chave `marca_texto` → `--marca-texto`) e as pilhas de fonte (`"Kalam", "Comic Sans MS", cursive`). Tirar as linhas 2-10 de `styles.css`; trocar os `rgb(251 252 248 / .96)` e `rgb(31 58 138 / …)` fixos por `color-mix()` sobre `--papel`/`--tinta`. Atualizar o `_fonte` de `tokens.json`.

3. **Migração do conteúdo.** `dados/aulas.js` → `conteudo/professor.yaml` + cinco `conteudo/aulas/*.md`; `img/aulas/` → `conteudo/aulas/img/` (`git mv`). Schemas Zod em `content.config.ts`: Aula (com `image()` para otimizar as fotos; `video` é URL), Professor (campos opcionais como hoje: sem `sobre`/`comoTrabalho` a seção some, sem e-mail o botão some), Trilha, Módulo, Tópico, Animação (`passthrough`, valida só o que o site usa: `id`, `topico_id`, `estado`, `roteiro.titulo`, `drive_id`). Tópico/Módulo/Trilha saem do caminho do arquivo (`1-serie/cinematica/mru`).

4. **Landing portada** (`index.astro`), mesmo HTML de `index.html`, agora renderizado no build:
   - `montarProfessor`/`montarSobre`/`montarContato` → `Capa`, `Sobre`, `Contato`, com as mesmas regras de esconder seção e item de menu quando o campo está vazio.
   - `criarCartao`/`criarDestaque` → `CartaoAula`/`DestaqueAula` (`<Image>` com `width` 800, `loading="lazy"`, texto "Aula mais recente", "abre o Google Drive em nova aba"). Sem Aulas: "Nenhuma aula publicada ainda. Volte em breve."
   - `marcarMenu` vira um `<script>` do componente `Menu`, só ativo na landing. Menu: Início, Sobre, Aulas, **Trilhas** (`/minhas-aulas/trilhas/`), Contato; nas páginas internas os itens de seção apontam para `…/minhas-aulas/#sobre` etc. e "Trilhas" fica com `aria-current`.
   - Sai o `<noscript>` e o aviso de erro de `dados/aulas.js` (o build falha com mensagem do Zod no lugar).
   - Todo link interno usa `import.meta.env.BASE_URL`.

5. **Páginas de Trilhas** no mesmo visual de caderno (h2 com traço vermelho, anotações em Kalam):
   - `/trilhas/`: lista as Trilhas visíveis com descrição.
   - `/trilhas/1-serie/`: Módulos em ordem, cada um com a lista de Tópicos (título + resumo, notas numeradas como "Como eu trabalho").
   - `/trilhas/1-serie/cinematica/mru/`: trilha de navegação (Trilha › Módulo), Apostila (Markdown + KaTeX, CSS do KaTeX só nesta página), "Baixar PDF", **Animações** (iframe `https://drive.google.com/file/d/<drive_id>/preview`, 16:9, título do Roteiro), **Animações citadas** (mesmo embed, com link para o Tópico dono), **Aulas relacionadas** (reaproveita `CartaoAula`). Blocos vazios não aparecem.

6. **PDF da Apostila.** `imprimir.astro` mostra só título + Apostila com `@media print` (A4, sem menu, grade suave). `pdfs.json.ts` lista os Tópicos com Apostila publicada. `scripts/gerar-pdfs.mjs`: sobe `astro preview`, lê o manifesto, abre cada página de impressão no Chromium, espera `document.fonts.ready`, `page.pdf()` em `dist/trilhas/<…>/apostila.pdf`, derruba o servidor. Script `build` = `astro build && node scripts/gerar-pdfs.mjs`.

7. **Trilha de exemplo.** `trilha.md` (1ª série), `cinematica/modulo.md`, `cinematica/mru.md` com Apostila curta de MRU que eu escrevo (definição, Δs igual em Δt igual, `s = s_0 + v t`, exemplo numérico, gráfico s × t, 2 a 3 exercícios), coerente com o Roteiro da Animação; `topico_id` em `mru-introducao.json`; `aulas: []` (nenhuma Aula atual é de MRU). Conferir que o embed do Drive abre numa aba anônima.

8. **Deploy por Actions.** `.github/workflows/deploy.yml`: push na `main` + `workflow_dispatch`; `actions/checkout`, `setup-node` 24 com cache de `site/package-lock.json`, `npm ci`, `npx playwright install --with-deps chromium`, `npm run build`, `actions/upload-pages-artifact` (`site/dist`), `actions/deploy-pages`; `permissions: pages: write, id-token: write`; `concurrency: pages`.

9. **Limpeza e docs.** Remover `index.html`, `js/`, `dados/`, `css/` (o CSS agora vive em `site/`). Atualizar `README.md`: como o site é montado, como adicionar uma Aula por arquivo em `conteudo/aulas/` (provisório até o painel da Fase 4), comandos `npm run dev|build|preview`. Atualizar a referência a `css/styles.css` em `worker/tema/tokens.json` e no roadmap. `GLOSSARY.md` só se surgir termo novo.

10. **Commits locais** por etapa (projeto + tokens; migração do conteúdo + landing; Trilhas + PDF; workflow; limpeza), sem push. No fim, marcar a Fase 2 como implementada no roadmap e passar ao Levi os dois comandos de publicação:
    - `gh api -X PUT repos/L3-V1/minhas-aulas/pages -f build_type=workflow`
    - `git push origin main`
    (A ordem importa: trocar a fonte antes do push, senão o legacy publica a raiz já sem `index.html`.)

## Verificação

- `npm run build` em `site/` sem erros e com `dist/trilhas/1-serie/cinematica/mru/apostila.pdf` gerado; um frontmatter quebrado de propósito (ex.: Aula sem `video`) faz o build falhar com mensagem legível.
- **Comparação da landing:** antes de apagar os arquivos antigos, servir a versão atual (`python3 -m http.server` na raiz) e a nova (`npm run preview`), tirar capturas lado a lado no navegador do app em desktop e mobile (375 px) e conferir capa, esquema animado, Sobre, galeria, destaque, Contato e o grifo do menu ao rolar.
- Trilha de exemplo navegável a partir do menu: fórmulas KaTeX renderizadas, "Baixar PDF" baixa o PDF com fontes certas, embed da Animação toca, blocos vazios não aparecem.
- Mudar `estado` da Animação para `em_revisao` localmente faz ela sumir do Tópico (e reverter).
- `uv run pytest` no `worker/` continua passando (o campo `topico_id` novo não quebra a leitura).
- Depois do push feito pelo Levi: o workflow do Actions passa e `https://l3-v1.github.io/minhas-aulas/` e `/trilhas/1-serie/cinematica/mru/` respondem com o site novo.

## Pendências

- Publicação e conferência no ar: trocar a fonte do Pages para Actions (`gh api -X PUT repos/L3-V1/minhas-aulas/pages -f build_type=workflow`) e só depois `git push origin main`; conferir o workflow verde e `https://l3-v1.github.io/minhas-aulas/` e `/trilhas/1-serie/cinematica/mru/` no ar. Fica com o Levi, como decidido no plano.
