# 100 homens vs 1 urso

Formato: comédia curta (30–60 s). Primeiro de uma série com a mesma cena trocando os parâmetros
(armados, urso armado, urso de armadura...). O final de cada um anuncia o próximo.

## Premissa
Cem homens comuns, desarmados, contra um urso-pardo num campo aberto. A matemática diz que eles ganham;
a prática diz outra coisa.

## Os dois lados
| | 100 homens | 1 urso-pardo |
|---|---|---|
| armas | nenhuma (camiseta e coragem) | garras de 10 cm, mordida, 400 kg |
| força | número; dá para cansar o urso | força bruta, couro grosso, corre a 50 km/h |
| fraqueza | ninguém quer ser o primeiro | é um só; cansa |

## Beats
| # | rótulo | o que aparece na tela | narração |
|---|---|---|---|
| 0 | 100 vs 1 | plano aberto de lado: a multidão de um lado, o urso do outro | Cem homens desarmados contra um urso-pardo. |
| 1 | | close nos homens, gritando | Sem arma, sem plano, só coragem. |
| 2 | | close na cara do urso | Do outro lado: quatrocentos quilos de urso. |
| 3 | | close na pata | Garra de dez centímetros. |
| 4 | | o urso fica de pé e ruge, câmera baixa | E de pé, passa dos dois metros. |
| 5 | | os homens se animam | O plano dos homens é simples: |
| 6 | | a multidão corre para cima do urso | todo mundo corre junto e derruba o urso. |
| 7 | | patadas: homens voando | Os dez primeiros descobrem que o plano tinha um problema. |
| 8 | | mais homens voando, outro ângulo | Os dez seguintes descobrem o mesmo problema. |
| 9 | | close num homem; o urso ruge | Até que alguém lembra a regra de ouro: |
| 10 | | todo mundo foge | não precisa correr mais que o urso. Só mais que o cara do lado. |
| 11 | RESULTADO | o urso senta no meio dos nocauteados | Na matemática, cem homens vencem um urso. |
| 12 | | grua no urso | Na prática, o urso venceu por desistência. |
| 13 | | close no urso, satisfeito | Semana que vem: cem homens armados. Comenta aí quem ganha. |

## O que o motor precisa (novos recursos)
- Entidade `bear` (urso caricato com poses idle, walk, run, roar, swipe, sit).
- Exército `unit: 'civil'` (homem comum desarmado, camiseta colorida).
- Ordens do exército `stopAt` (a multidão para na frente do urso) e `fling` (patada arremessa).
- Sons `roar` e `punch`.
