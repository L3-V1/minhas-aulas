---
titulo: "Velocidade média"
resumo: "Quanto um corpo se desloca por unidade de tempo: v = Δs/Δt, conversão entre km/h e m/s e a diferença entre velocidade média e velocidade em cada instante."
ordem: 2
apostila: rascunho
orientacao_apostila: "Use como exemplo uma viagem de ônibus escolar com paradas, para mostrar que a velocidade média não é a velocidade marcada no velocímetro."
aulas: []
animacoes_citadas: []
---

## Uma viagem de ônibus escolar

Pense no ônibus escolar que leva você para a escola. Ele sai do ponto final, anda um pouco, para no ponto para pegar alunos, anda de novo, para num semáforo, pega trânsito perto da escola e finalmente chega.

Durante o caminho, o motorista olha o **velocímetro**, aquele mostrador no painel. Às vezes ele marca 50 km/h, às vezes 20 km/h, e nas paradas marca zero. Então qual foi "a velocidade" do ônibus na viagem?

Não existe um único número no velocímetro que responda isso. Para descrever a viagem inteira, usamos a **velocidade média**.

## O que é velocidade média

A velocidade média diz **quanto um corpo se desloca, em média, a cada unidade de tempo**. Ela é a razão entre o deslocamento e o intervalo de tempo gasto:

$$
v_m = \frac{\Delta s}{\Delta t} = \frac{s - s_0}{t - t_0}
$$

- $v_m$: a velocidade média;
- $\Delta s$: o deslocamento, a diferença entre a posição final $s$ e a inicial $s_0$;
- $\Delta t$: o intervalo de tempo, a diferença entre o instante final $t$ e o inicial $t_0$.

No SI, o deslocamento é medido em metros (m), o tempo em segundos (s) e a velocidade em **metros por segundo (m/s)**. No dia a dia, porém, é muito comum usar quilômetros por hora (km/h), que é a unidade do velocímetro.

Um detalhe importante: o $\Delta t$ é o tempo **total**, contando também o tempo em que o corpo ficou parado.

## Exemplo resolvido: a viagem do ônibus

O ônibus escolar sai do km 4 de uma estrada reta e chega à escola, que fica no km 22. A viagem tem três trechos em movimento e duas paradas:

| Etapa            | Distância (km) | Tempo (min) | Velocímetro            |
| ---------------- | -------------- | ----------- | ---------------------- |
| Trecho 1         | 6              | 9           | entre 30 e 50 km/h     |
| Parada no ponto  | 0              | 3           | 0 km/h                 |
| Trecho 2         | 8              | 12          | entre 30 e 50 km/h     |
| Parada no ponto  | 0              | 4           | 0 km/h                 |
| Trecho 3         | 4              | 12          | entre 0 e 30 km/h      |
| **Total**        | **18**         | **40**      |                        |

**Passo 1: o deslocamento.**

$$
\Delta s = s - s_0 = 22\,\text{km} - 4\,\text{km} = 18\,\text{km}
$$

**Passo 2: o intervalo de tempo.** Somamos tudo, inclusive as paradas:

$$
\Delta t = 9 + 3 + 12 + 4 + 12 = 40\,\text{min}
$$

Como queremos a resposta em km/h, passamos os minutos para horas. Uma hora tem 60 minutos:

$$
\Delta t = \frac{40}{60}\,\text{h} = \frac{2}{3}\,\text{h}
$$

**Passo 3: a velocidade média.**

$$
v_m = \frac{\Delta s}{\Delta t} = \frac{18\,\text{km}}{\frac{2}{3}\,\text{h}} = 18 \cdot \frac{3}{2}\,\text{km/h} = 27\,\text{km/h}
$$

Repare: em nenhum momento o velocímetro precisou marcar exatamente 27 km/h para que esse fosse o resultado. O ônibus chegou a 50 km/h em alguns trechos e ficou parado em outros. A velocidade média de 27 km/h significa apenas isto: **se o ônibus andasse sempre com a mesma velocidade, ele precisaria de 27 km/h para fazer os mesmos 18 km nos mesmos 40 minutos**.

### E se não contássemos as paradas?

Sem as paradas, o tempo em movimento seria $9 + 12 + 12 = 33\,\text{min}$, e a conta daria um valor maior. Mas isso não é a velocidade média da viagem: quem esperou o ônibus na escola esperou os 40 minutos inteiros. As paradas fazem parte da viagem e **diminuem** a velocidade média.

## Convertendo km/h em m/s

Para usar o SI, precisamos converter. Lembre que $1\,\text{km} = 1000\,\text{m}$ e $1\,\text{h} = 3600\,\text{s}$:

$$
1\,\text{km/h} = \frac{1000\,\text{m}}{3600\,\text{s}} = \frac{1}{3{,}6}\,\text{m/s}
$$

Daí vem a regra prática:

- de **km/h para m/s**: divida por 3,6;
- de **m/s para km/h**: multiplique por 3,6.

No exemplo do ônibus:

$$
v_m = \frac{27}{3{,}6}\,\text{m/s} = 7{,}5\,\text{m/s}
$$

Ou seja, em média, o ônibus avançou 7,5 metros a cada segundo de viagem.

| km/h | m/s  |
| ---- | ---- |
| 18   | 5    |
| 36   | 10   |
| 54   | 15   |
| 72   | 20   |
| 108  | 30   |

## Velocidade média e velocidade em cada instante

O número que aparece no velocímetro é a **velocidade instantânea**: a velocidade do ônibus naquele exato momento. Ela muda o tempo todo, quando o motorista acelera, freia ou para.

A velocidade média, ao contrário, olha para um intervalo de tempo inteiro e resume tudo num único número.

| Velocidade média                         | Velocidade instantânea                 |
| ---------------------------------------- | -------------------------------------- |
| Vale para um intervalo de tempo          | Vale para um instante                  |
| Calculada com $\Delta s / \Delta t$      | Lida no velocímetro                    |
| Não diz o que aconteceu no meio do caminho | Muda a cada momento da viagem        |

Dá para pensar na velocidade instantânea como uma velocidade média calculada num intervalo de tempo **muito curto**, tão curto que a velocidade quase não tem tempo de mudar. Por isso o velocímetro consegue mostrar um valor "na hora".

Só em um caso as duas coincidem sempre: no **movimento uniforme**, em que a velocidade não muda. Aí o velocímetro marcaria o tempo todo o mesmo valor, e ele seria igual à velocidade média.

## Exercícios

1. Uma ciclista percorre 3 km numa ciclovia reta em 10 minutos. Qual é a sua velocidade média em m/s e em km/h?
2. Faça as conversões:
   1. 72 km/h para m/s;
   2. 15 m/s para km/h.
3. Um carro percorre 120 km em 1,5 h, para 30 minutos num posto e depois percorre mais 60 km em 1 h.
   1. Qual foi a velocidade média no primeiro trecho?
   2. Qual foi a velocidade média na viagem toda?
   3. É possível que, em algum momento, o velocímetro tenha marcado mais de 80 km/h? Explique.
4. Um ônibus escolar precisa percorrer 30 km em 40 minutos para chegar no horário. Nos primeiros 20 minutos, por causa do trânsito, ele andou só 10 km. Qual deve ser a velocidade média no restante do caminho, em km/h, para não atrasar?
5. Um aluno viaja 60 km: a primeira metade do caminho a 30 km/h e a segunda metade a 60 km/h, nos dois casos com velocidade constante. Um colega diz que a velocidade média foi 45 km/h. Ele está certo? Calcule.

### Respostas

1. $\Delta s = 3000\,\text{m}$ e $\Delta t = 600\,\text{s}$, então $v_m = \dfrac{3000}{600} = 5\,\text{m/s} = 18\,\text{km/h}$.
2. (a) $\dfrac{72}{3{,}6} = 20\,\text{m/s}$; (b) $15 \cdot 3{,}6 = 54\,\text{km/h}$.
3. (a) $v_m = \dfrac{120}{1{,}5} = 80\,\text{km/h}$. (b) $\Delta s = 180\,\text{km}$ e $\Delta t = 1{,}5 + 0{,}5 + 1 = 3\,\text{h}$, então $v_m = 60\,\text{km/h}$. (c) Sim: 80 km/h é só a média do primeiro trecho; o carro pode ter andado mais rápido em alguns momentos e mais devagar em outros.
4. Faltam $20\,\text{km}$ em $20\,\text{min} = \dfrac{1}{3}\,\text{h}$, então $v_m = 20 \cdot 3 = 60\,\text{km/h}$.
5. Não. A primeira metade (30 km a 30 km/h) leva 1 h, e a segunda (30 km a 60 km/h) leva 0,5 h. Então $v_m = \dfrac{60\,\text{km}}{1{,}5\,\text{h}} = 40\,\text{km/h}$. A média não é 45 km/h porque o aluno passou mais tempo no trecho mais lento.
