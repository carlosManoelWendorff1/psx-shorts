# PSX Shorts — regras para agentes

Motor de vídeos curtos 3D estilo PSX. Episódios são dados em `src/episodes/*.ts`; vídeo final com `npm run make -- <id>`. Leia o README.md para a estrutura.

## Direção (o dono pediu para manter em todo episódio)

- **A câmera mostra de perto o que a narração cita.** Falou de arcabuz → close no arcabuz; camuflagem → rosto pintado; caravela → vela/proa; animal → o animal. Use âncoras de detalhe com `orbit` e fov estreito (28–36):
  `{ look: 'sentinela.hero.weapon', orbit: { dist: 2.6, yaw: 215, height: 0.4 }, fov: 32 }`.
  Âncoras: exércitos `x.hero`, `x.hero.head`, `x.hero.weapon`; esquadrões `x.m0`, `x.m0.head`, `x.m0.weapon`; navios `x.sail`, `x.bow`; fauna `x.arara|macaco|jacare|capivara|onca`.
  Para closes de uma tropa em formação, crie um soldado isolado (army 1×1) como "rosto" da tropa.
  Depure posições com `window.__studio.anchor('alvo', t)` na página `?render=1`.
- Planos abertos só para estabelecer o lugar e para o mapa tático.
- **Duração: o tempo que precisar para ficar claro** (o dono aprovou um piloto de 2min14). Não acelerar nem cortar explicação importante; corte só enrolação.
- **Mostrar ações, não só falar delas:** personagens se movem e fazem o que a narração descreve (rastejar, cavar armadilha, observar, mirar...). Use `pose`/`poses` e `move` dos esquadrões.
- Modelos com detalhe e **olhos**; animais reconhecíveis. Câmera nunca colada/entrando em modelos.
- Legenda sem caixa (contorno, palavra por palavra, some quando a fala termina). Painel de status só em checkpoints (beats com `label`).
- PSX leve (padrões do schema). Legibilidade primeiro.
- Personagens caricatos (`look.head` ~1.4–1.5) com traços: fixos por pessoa (`people`) ou sorteados (`look`).
- Cenários fiéis à realidade (ex.: Amazônia = mata muito fechada, com animais).
- Efeitos sonoros sempre abaixo da voz.

## Vozes

- Narrador: TTS local (Chatterbox, `tools/tts-local`) com referência `vozes-sinteticas/narrador-B-william.wav`, `exaggeration: 0.4`.
- **Nunca** clonar vozes de pessoas reais sem autorização (ex.: áudios baixados da internet). Só referências sintéticas ou gravações consentidas.
