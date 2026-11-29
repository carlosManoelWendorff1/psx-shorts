# Plano — PSX Shorts

## Correções pedidas (próxima rodada de código)

- [x] **Efeitos sonoros altos demais.** A voz virou a referência do mix; efeitos e música são limitados separadamente e baixam durante a fala (`audio.volume`: sfx 0.4, música 0.35).
- [x] **A interface ocupa muito da tela.** Tudo menor; o título "DIA X" some depois de ~2,5 s.
- [x] **Informações só em checkpoints.** O painel de munição, inimigos e portal aparece só em beats com título ou `checkpoint: true` (e some com `checkpoint: false`).
- [x] Duração: portal-brasil agora tem 57 s.
- [x] Arquivo final menor: `--crf 26` padrão (66 MB, era 142 MB).

## Próximas funcionalidades (vêm da história)

- [x] Cidade colonial (`town`): casarões, igreja barroca, calçamento, postes.
- [x] Civis (`crowd`): fogem e são arrastados para o portal.
- [x] Círculo de transmutação (`circle`), cinza caindo (`env.ash`), mundo dessaturado (`env.desat`), voz por personagem (`beat.voice`).
- [ ] Soldados que se movem: avanço em linha reta pronto (`advance`); falta abrigar e recuar em escalões.
- [ ] Alquimistas inimigos e efeitos de "custo entrópico": área que apodrece, congela ou vira cinza quando a magia é usada.
- [ ] Escudo alquímico que esquenta até rachar (estratégia: fogo contínuo).
- [ ] Drone de reconhecimento (câmera do drone com visual de visão térmica).
- [ ] Criaturas (ex.: golem de cinza).

## História

O mundo, as regras da magia, os personagens e o arco de episódios ficam no **quadro branco** (artefato interativo).
Quando algo estiver decidido lá, copiamos para `HISTORIA.md` aqui no projeto.
