# Minhas Aulas

Site do professor de Física: um portfólio público com os vídeos das atividades feitas com os alunos e, a partir da nova versão, material de estudo de Física com apostilas e animações geradas por IA.

## Linguagem

**Professor**:
O autor do portfólio, Sidnei Ribeiro de Moraes, professor de Física da E. E. Prof. Primo Ferreira.
_Evite_: autor, dono

**Aula**:
Uma atividade real feita com os alunos e registrada em vídeo. O título nomeia o contexto em que ela aconteceu (uma feira, um itinerário) e a descrição conta o experimento feito.
_Evite_: experimento, projeto, vídeo, videoaula

**Aula em destaque**:
A Aula mais recente do portfólio, apresentada com mais espaço que as demais.
_Evite_: aula principal, aula fixada

### Material de estudo

**Trilha**:
Um percurso de estudo de Física publicado no site, dividido em Módulos (ex.: "1ª série", "Preparação para o ENEM").
_Evite_: roadmap, curso, plano de estudos

**Módulo**:
Uma grande área dentro de uma Trilha, formada por Tópicos em ordem (ex.: Cinemática).
_Evite_: unidade, capítulo

**Tópico**:
O menor item de uma Trilha: um conteúdo com uma Apostila, Animações e, se houver, Aulas relacionadas (ex.: Movimento Retilíneo Uniforme).
_Evite_: lição, assunto, aula

**Animação**:
Um vídeo explicativo de um conteúdo de Física, gerado por IA, com narração em voz sintética. Pertence a um único Tópico, mas outros Tópicos podem citá-la. Nunca é uma Aula. Só vai ao site depois de aprovada pelo Levi ou pelo Professor.
_Evite_: videoaula, vídeo gerado, explicação animada

**Roteiro**:
O plano de uma Animação, com as falas da narração e a descrição de cada cena, aprovado antes de a Animação ser produzida.
_Evite_: script, prompt

**Apostila**:
O texto de estudo de um conteúdo, rascunhado pela IA e revisado pelo Professor antes de ser publicado.
_Evite_: material, resumo, PDF

**Painel**:
A página do site (`/painel/`, fora do menu) em que o Professor e o Levi, logados com o GitHub, montam as Trilhas, pedem e aprovam Apostilas e Animações e cadastram Aulas. Cada ação é um commit no repositório.
_Evite_: admin, dashboard, área restrita

**Fila**:
O conjunto de Animações e Apostilas pedidas que o worker ainda tem de produzir, lido dos estados dos arquivos em `conteudo/`. O worker atende um item por vez, o mais antigo primeiro.
_Evite_: job, tarefa, backlog
