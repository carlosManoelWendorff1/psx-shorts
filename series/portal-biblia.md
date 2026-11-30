# PORTAL — Bíblia da Série

> Um círculo de luz se acende em Ouro Preto e 40 pessoas são levadas para um reino onde toda magia cobra entropia.
> Um pelotão do Exército atravessa para resgatá-las, antes que elas virem combustível.

Quadro com a versão viva: https://claude.ai/artifact/6vuRnxZksGHnJEP86y5VQE

## Tom
Terror PSX (névoa, fita VHS, silêncio antes do ataque) com humor militar leve: **uma piada do Sgt. Baiano por episódio**, nunca na hora do susto.
Cada Short tem ≤ 60 s e segue a fórmula **ameaça → estratégia → custo ou virada → gancho**.

## O mundo: Alquimia Entrópica

**Lei da Cinza:** nada se cria, tudo se paga. Toda ordem criada gera desordem em volta.

| magia (ordem) | preço (desordem em volta) |
|---|---|
| gelo, muralha de gelo | o entorno esquenta e pega fogo |
| fogo, explosão | geada e frio mortal ao redor |
| cura | plantas e animais próximos apodrecem |
| construção, escudo | pedra e metal viram cinza |

- O reino usou tanta magia por séculos que virou **Terras Cinzentas**. Falta "ordem" para pagar.
- Gente de outro mundo é **ordem nova**. Velmor abriu o portal para colher pessoas, que viram **baterias de ordem** na Torre de Cinza.
- **Círculos de transmutação:** desenhados no chão ou no ar, com símbolos alquímicos reais (triângulos dos 4 elementos, enxofre, sal, mercúrio, ouroboros). Brilham em violeta, e a cinza ou a geada se espalham em volta conforme o preço.

### Regras que viram estratégia
1. **Círculo quebrado = magia desfeita** (tiro, cratera de morteiro, lama, um veículo passando por cima).
2. **Ativar um círculo leva alguns segundos**: é a janela de ataque.
3. **Escudo alquímico** absorve impacto e esquenta; com fogo contínuo ele racha.
4. **Gelo mágico rouba calor** do entorno: geada e névoa denunciam o alquimista.
5. **Para eles, pólvora é "ordem pronta"**: energia química sem círculo. Por isso querem a munição do pelotão.
6. **A virada do Dr. Lúcio:** os alquimistas de lá pagam o preço com vida. Lúcio entende termodinâmica e percebe que dá para **pagar com calor e química** (combustível, tochas, gelo). Isso o torna o alquimista mais perigoso do reino.

## Personagens
- **Ten. Rafaela Moura**: comandante do pelotão. Pensa como engenheira e decide rápido.
- **Sgt. Edvaldo "Baiano"**: morteiro. Veterano, faz a piada do episódio.
- **Cabo Ítalo "Pixel"**: drone e rádio. Os olhos do pelotão.
- **Dr. Lúcio Andrade**: professor de química, um dos 40 sequestrados. Com a Ísis, vira o alquimista do pelotão.
- **Ísis**: desertora da Torre de Cinza. Paga a magia com anos de vida e ensina os círculos ao Lúcio.
- **Arquialquimista Velmor**: abriu o portal. Quer ordem nova, e depois quer o Brasil.

## Temporada 1 (8 episódios)
1. **O Portal:** Ouro Preto, noite. Um círculo acende na praça e cavaleiros levam 40 pessoas. O pelotão decide atravessar.
2. **Do outro lado:** ataque da cavalaria; perímetro e fogo cruzado. *(protótipo pronto: `portal-brasil`)*
3. **Quebre o círculo:** o primeiro alquimista congela o rio e a floresta apodrece. O morteiro quebra o círculo, e eles descobrem a regra.
4. **A Torre de Cinza:** o drone do Pixel acha os 40 presos em círculos, como baterias. Lúcio conhece a Ísis.
5. **O que faltava:** Ísis mostra os círculos e Lúcio faz a primeira transmutação pagando com fogo, não com vida.
6. **Escudo quente:** assalto à Torre. Fogo contínuo racha o escudo e os civis são libertados.
7. **Ordem pronta:** Velmor rouba munição, e a pólvora mantém o portal aberto para invadir o Brasil.
8. **O Gradiente:** os civis atravessam e Lúcio fecha o portal por dentro para salvar o Brasil. **O pelotão fica preso** (gancho da temporada 2).

## EP1 — O Portal (produzido: `portal-ep01-o-portal`, 46 s)

| # | cena | narração | estratégia/HUD |
|---|---|---|---|
| 1 | Ouro Preto à noite, ladeira de pedra, igreja barroca, névoa | "Ouro Preto. Uma noite qualquer de inverno." | — |
| 2 | Na praça, símbolos violeta se acendem no chão | "Até que a praça começou a brilhar." | som de portal |
| 3 | O círculo vira portal; a trompa de guerra soa | (trompa) | boom |
| 4 | Cavaleiros saem do portal e arrastam pessoas | "Cavaleiros. Armaduras. Saindo de outro mundo." | contador: 40 levados |
| 5 | Close no Dr. Lúcio sendo puxado | "Quarenta pessoas foram levadas. Entre elas, um professor de química." | — |
| 6 | Viaturas e blindado chegam; o portal continua aberto | "Seis horas depois, o Exército chegou." | DIA 0, checkpoint |
| 7 | Mapa tático da praça: perímetro, rota até o portal | "Estratégia: cercar a praça e mandar um pelotão pelo portal." | card de estratégia |
| 8 | Baiano olhando o portal | "Baiano: — Tenente, isso aí não tá no manual." | piada do episódio |
| 9 | Rafaela entra primeiro; a luz engole o pelotão | "A tenente Rafaela foi a primeira a atravessar." | — |
| 10 | Do outro lado: céu cinza, cinza caindo como neve | "Do outro lado, alguém já esperava por eles." | gancho |

### O que o motor precisa para o EP1
- Cenário de cidade colonial: casarões, igreja barroca, ladeira de pedra, postes amarelos.
- Círculo de transmutação animado no chão (acende, gira e vira portal).
- Civis (multidão) sendo arrastados até o portal.
- Viaturas chegando; partículas de cinza caindo no mundo do outro lado.
