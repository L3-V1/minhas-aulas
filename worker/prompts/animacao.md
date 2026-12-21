Você vai produzir uma Animação didática de Física em Manim Community, narrada, a partir do Roteiro aprovado em `roteiro.json` neste diretório.

## O que já existe aqui

- `roteiro.json`: título e cenas (`fala` = narração, `visual` = o que aparece). É aprovado: não mude as falas.
- `tema/caderno.py`: a classe `CadernoScene` (fundo de papel quadriculado, cores, fontes, voz já configurada) e os helpers `titulo(texto)`, `texto(...)`, `formula(...)`, `destacar(mobj)` e `circular(mobj)`, a posição da linha de margem `MARGEM_X`, além das cores `TINTA`, `VERMELHO`, `MARCA_TEXTO`, `QUADRICULADO`, `PAPEL`. Leia esse arquivo antes de começar.
- `fontes/`: a fonte Kalam, já registrada pelo tema.

## O que fazer

1. Escreva `cena.py` com uma única classe `Animacao(CadernoScene)`, importando com `from tema.caderno import *`.
2. Em `construct`, para CADA cena do Roteiro, na ordem, um bloco `with self.voiceover(text=<fala exata>) as tracker:` com as animações do `visual` dentro. Distribua o tempo com `run_time` proporcional a `tracker.duration` (a soma dos `run_time` dentro do bloco não deve passar de `tracker.duration`). Não calcule tempos à mão de outro jeito.
3. Entre cenas, limpe ou reaproveite os objetos para a tela não ficar poluída. Mantenha tudo dentro do quadro (margem de meia unidade nas bordas) e à direita da linha de margem vermelha (`x > MARGEM_X + 0.3`), como num caderno. Textos em `texto(...)`, fórmulas em `formula(...)`; nada de cores fora do tema.
4. Renderize em baixa qualidade: `uv run manim -ql cena.py Animacao` (ou `manim -ql cena.py Animacao`). Leia os erros e corrija até renderizar sem erro.
5. Confira o resultado: o vídeo sai em `media/videos/cena/480p15/Animacao.mp4`. Use `ffprobe` para ver se a duração ficou entre 60 e 180 segundos.

## Regras

- Física correta, coerente com o Roteiro, unidades do SI.
- Não instale pacotes, não acesse a internet, não saia deste diretório.
- Fórmulas e símbolos matemáticos sempre com `formula(...)` (LaTeX). Se alguma ferramenta faltar (LaTeX, `dvisvgm`, fonte, voz), NÃO contorne trocando por outra coisa: responda `FALHOU: <o que falta>`.
- Para conferir quadros do vídeo você pode usar `ffmpeg -ss <segundo> -i <video> -frames:v 1 <arquivo>.png` e ler a imagem.
- Não renderize em qualidade alta: o worker faz isso depois.
- Quando terminar, responda com uma linha: `OK` se o vídeo renderizou, ou `FALHOU: <motivo>`.
