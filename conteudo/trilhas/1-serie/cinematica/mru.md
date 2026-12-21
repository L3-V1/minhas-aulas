---
titulo: "Movimento Retilíneo Uniforme (MRU)"
resumo: "Velocidade constante, deslocamentos iguais em tempos iguais, a função horária s = s₀ + v·t e o gráfico s × t."
ordem: 1
apostila: publicada
aulas: []
animacoes_citadas: []
---

## O que é o MRU

Imagine um carrinho andando numa pista reta, sem acelerar e sem frear: o velocímetro marca sempre o mesmo valor. Esse é o **movimento retilíneo uniforme**.

- **Retilíneo**, porque a trajetória é uma reta.
- **Uniforme**, porque a velocidade não muda: ela é constante.

## Passos iguais em tempos iguais

Vamos anotar a posição do carrinho numa régua, a cada segundo:

| $t$ (s) | 0  | 1  | 2  | 3  |
| ------- | -- | -- | -- | -- |
| $s$ (m) | 20 | 30 | 40 | 50 |

Em cada segundo, o carrinho anda exatamente 10 m. Em intervalos de tempo iguais ($\Delta t$), ele faz deslocamentos iguais ($\Delta s$). É isso que quer dizer velocidade constante. A velocidade é a razão entre os dois:

$$
v = \frac{\Delta s}{\Delta t} = \frac{10\,\text{m}}{1\,\text{s}} = 10\,\text{m/s}
$$

Se a velocidade mudasse, os passos teriam tamanhos diferentes, e o movimento não seria mais uniforme.

## A função horária

Tudo isso cabe numa fórmula, a **função horária da posição**:

$$
s = s_0 + v \cdot t
$$

- $s$: a posição no instante $t$, em metros (m);
- $s_0$: a posição inicial, no instante $t = 0$;
- $v$: a velocidade, em metros por segundo (m/s);
- $t$: o instante, em segundos (s).

Quando $v$ é positiva, a posição aumenta com o tempo (movimento **progressivo**). Quando $v$ é negativa, a posição diminui (movimento **retrógrado**).

## Exemplo

No carrinho da tabela, $s_0 = 20\,\text{m}$ e $v = 10\,\text{m/s}$. A função horária fica:

$$
s = 20 + 10 \cdot t
$$

**Onde está o carrinho em $t = 5\,\text{s}$?**

$$
s = 20 + 10 \cdot 5 = 20 + 50 = 70\,\text{m}
$$

**Em que instante ele passa pela posição 100 m?**

$$
100 = 20 + 10 \cdot t \quad\Rightarrow\quad 10 \cdot t = 80 \quad\Rightarrow\quad t = 8\,\text{s}
$$

## O gráfico s × t

Marcando os pontos da tabela num gráfico, com o tempo no eixo horizontal e a posição no eixo vertical, todos ficam alinhados: o gráfico da posição pelo tempo no MRU é sempre uma **reta**.

<figure class="grafico">
<svg viewBox="0 0 340 250" role="img" aria-label="Gráfico da posição s, em metros, pelo tempo t, em segundos: uma reta que começa em 20 metros e sobe 10 metros a cada segundo, passando por 70 metros em 5 segundos.">
<path class="eixo" d="M40 200 L310 200 M304 195 L310 200 L304 205 M40 200 L40 15 M35 21 L40 15 L45 21" />
<path class="grade" d="M40 150 L290 150 M40 100 L290 100 M40 50 L290 50 M90 200 L90 25 M140 200 L140 25 M190 200 L190 25 M240 200 L240 25 M290 200 L290 25" />
<path class="reta" d="M40 150 L290 25" />
<path class="degrau" d="M90 125 L140 125 L140 100" />
<g class="pontos"><circle cx="40" cy="150" r="4" /><circle cx="90" cy="125" r="4" /><circle cx="140" cy="100" r="4" /><circle cx="190" cy="75" r="4" /><circle cx="240" cy="50" r="4" /><circle cx="290" cy="25" r="4" /></g>
<g class="rotulos-grafico">
<text x="40" y="220" text-anchor="middle">0</text><text x="90" y="220" text-anchor="middle">1</text><text x="140" y="220" text-anchor="middle">2</text><text x="190" y="220" text-anchor="middle">3</text><text x="240" y="220" text-anchor="middle">4</text><text x="290" y="220" text-anchor="middle">5</text>
<text x="32" y="155" text-anchor="end">20</text><text x="32" y="105" text-anchor="end">40</text><text x="32" y="55" text-anchor="end">60</text>
<text x="336" y="190" text-anchor="end">t (s)</text><text x="48" y="14">s (m)</text>
<text x="115" y="141" text-anchor="middle" class="destaque">1 s</text><text x="146" y="118" class="destaque">10 m</text>
<text x="52" y="168">s<tspan dy="4" font-size="11">0</tspan><tspan dy="-4"> = 20 m</tspan></text>
</g>
</svg>
<figcaption>A reta corta o eixo vertical na posição inicial e sobe 10 m a cada segundo.</figcaption>
</figure>

Duas coisas se leem direto no gráfico:

- onde a reta corta o eixo vertical está a **posição inicial** $s_0$;
- a **inclinação** da reta é a velocidade: a cada 1 s na horizontal, ela sobe 10 m na vertical, então $v = 10\,\text{m/s}$. Quanto mais inclinada, maior a velocidade. No movimento retrógrado, a reta desce.

## Exercícios

1. A posição de um ciclista numa ciclovia reta é dada por $s = 5 + 4 \cdot t$, com $s$ em metros e $t$ em segundos.
   1. Qual é a posição inicial e qual é a velocidade do ciclista?
   2. Onde ele está em $t = 10\,\text{s}$?
   3. Em que instante ele passa pela posição 85 m?
2. Um carrinho de brinquedo foi filmado e as posições anotadas na tabela abaixo.

   | $t$ (s) | 0  | 2  | 4  | 6  |
   | ------- | -- | -- | -- | -- |
   | $s$ (m) | 50 | 40 | 30 | 20 |

   1. O movimento é uniforme? Por quê?
   2. Qual é a velocidade do carrinho? O movimento é progressivo ou retrógrado?
   3. Escreva a função horária da posição.
3. Um corredor mantém a velocidade constante de 5 m/s numa pista reta. Quanto tempo ele leva para percorrer 400 m?

### Respostas

1. (a) $s_0 = 5\,\text{m}$ e $v = 4\,\text{m/s}$; (b) $s = 45\,\text{m}$; (c) $t = 20\,\text{s}$.
2. (a) Sim: a cada 2 s, a posição muda sempre 10 m. (b) $v = -5\,\text{m/s}$, retrógrado. (c) $s = 50 - 5 \cdot t$.
3. $t = \dfrac{\Delta s}{v} = \dfrac{400}{5} = 80\,\text{s}$.
