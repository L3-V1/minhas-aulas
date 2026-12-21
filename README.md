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
site/                     o site em Astro (páginas, componentes, estilos)
worker/                   o gerador de Animações (ver worker/README.md)
```

As cores e fontes do caderno ficam em `worker/tema/tokens.json` e valem tanto para o site quanto para as Animações.

## Como adicionar uma Aula

Provisório: na Fase 4 isso passa a ser feito pelo painel do site. Por enquanto, tudo pelo site do GitHub, sem instalar nada.

1. **Envie a imagem.** Abra a pasta `conteudo/aulas/img`, clique em **Add file → Upload files**, escolha a imagem e confirme em **Commit changes**. Use um nome sem espaços e sem acentos, por exemplo `motor-eletrico.jpg`. O site reduz e otimiza a imagem sozinho.
2. **Crie o arquivo da Aula.** Na pasta `conteudo/aulas`, clique em **Add file → Create new file**, dê o nome `motor-eletrico.md` e cole:

   ```yaml
   ---
   titulo: "Motor elétrico"
   descricao: "Uma frase curta sobre a aula."
   imagem: ./img/motor-eletrico.jpg
   video: "https://drive.google.com/file/d/.../view"
   ordem: 6
   ---
   ```

   No Google Drive, o vídeo precisa estar compartilhado como "Qualquer pessoa com o link".
3. **Salve** em **Commit changes**.

A Aula com a **maior `ordem`** aparece em destaque, como a mais recente. Por isso, dê à Aula nova um número maior que o de todas as outras.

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

Serve o que o `build` montou, como vai ficar no ar. `npm run check` confere os tipos.

## Sugestão

Três das imagens atuais são ilustrações geradas por IA (uma delas tem um balão com texto em japonês). Trocar por fotos reais das aulas deixaria o portfólio mais fiel ao trabalho: basta enviar a nova imagem com o mesmo nome da antiga.
