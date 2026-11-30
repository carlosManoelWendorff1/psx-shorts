# Como fazer um episódio

Cada vídeo mora numa pasta em `historias/<id>/`, com tudo junto. Episódios de teste do motor ficam em `laboratorio/<id>/`.

```
historias/arquivo-002-bope-vs-piratas/
  roteiro.md       premissa, os dois lados, beats e narração (o que o Carlos aprova)
  episodio.ts      cenário + atores + beats (dados para o motor)
  capa.ts          enquadramento e textos da capa
  publicacao.md    título, descrição, comentário fixado e hashtags
```

## Passo a passo

```powershell
npm run novo -- arquivo-003-algum-nome         # cria a pasta com os modelos
npm run voice -- arquivo-003-algum-nome        # narração (só refaz as falas alteradas)
npm run audio -- arquivo-003-algum-nome        # efeitos + ambiente + trilha + voz, −14 LUFS
npm run qa -- arquivo-003-algum-nome           # mosaico de quadros e problemas, ANTES do render
npm run make -- arquivo-003-algum-nome         # voz → áudio → MP4
npm run pacote -- arquivo-003-algum-nome       # out/<id>/: video.mp4, capa.png, publicacao.md
```

1. **Roteiro** (`roteiro.md`): premissa, os dois lados (armas, força, fraqueza), tabela de beats com o que aparece e a narração. Só segue depois de aprovado.
2. **Antes de escrever o episódio**, leia o [catálogo](CATALOGO.md). Se faltar algo (personagem, prédio, pose), crie no motor, de forma genérica, e teste num episódio do `laboratorio/`.
3. **Episódio** (`episodio.ts`): mundo, entidades e beats. Use as macros de câmera e as âncoras.
4. **QA** até 0 erros. Olhe o `contact.png` e os `beat-NN.png` de verdade: o QA não vê tudo (direção errada, pose estranha, personagem flutuando).
5. **Render**, **capa** (`npm run brand -- capa-<id>`) e **pacote**.

## Regras de direção (pedidas pelo dono do canal)

- **A câmera mostra de perto o que a narração cita.** Falou de arma → close na arma; de camuflagem → rosto pintado; de navio → vela/proa; de animal → o animal. Âncoras de detalhe com `orbit` e fov estreito (28–36).
- **Mostrar ações, não só falar delas:** personagens fazem o que a narração descreve (rastejar, cavar, mirar, escalar, plantar a carga).
- Planos abertos só para estabelecer o lugar e para o mapa tático.
- **Duração: o tempo que precisar para ficar claro** (pilotos de 2 a 2min40 foram aprovados). Corte só enrolação.
- Falas com respiro: se uma frase lista várias coisas, divida em duas falas/beats ("Primeiro, mapear." / "Onde ficam as sentinelas... ").
- Legenda sem caixa, palavra por palavra. Painel de status só em checkpoints (beats com `label` ou `checkpoint: true`).
- Personagens caricatos (`look.head` ~1.4–1.5), com olhos e traços próprios; animais reconhecíveis. Câmera nunca dentro de modelos.
- Cenários fiéis (Amazônia = mata muito fechada, com bichos). Efeitos sempre abaixo da voz.
- **Marcas reais:** pode citar o nome (ex.: "Bope"), mas nada de brasão/insígnia oficial; só texto genérico na farda (`patch`).

## Vozes

- Narrador padrão: voz do Carlos (`vozes-proprias/narrador-carlos.wav`, fora do git) com `fx: { pitch: -1.5, warmth: 4, tempo: 1.15 }`; já vem no `npm run novo`.
- `audio.fx.tempo` acelera a fala sem mudar o tom e o silêncio nas pontas de cada fala é cortado. A fala lenta foi a principal crítica do público.
- Outras vozes consentidas: `vozes-proprias/narradora-esposa.wav`. Sintética: `vozes-sinteticas/narrador-B-william.wav`.
- **Nunca** clonar vozes de pessoas reais sem autorização. Só referências sintéticas ou gravações consentidas.

## Armadilhas conhecidas (aprendidas nos episódios)

- **`env` herda entre beats.** `night`, `nv` (visão noturna) e `fog` continuam valendo até alguém mudar. Em todo beat, diga `night`, `nv` e `fog` explicitamente.
- **Visão noturna (`nv: 1`) deixa tudo verde e pouco legível.** Use só em POV (binóculo, mira) e cenas curtas; à noite comum o "luar de cinema" já ilumina.
- **Exército com `spots`**: a âncora do soldado é `x.u0`, `x.u0.head`, `x.u0.weapon` (não `x.hero`, que é de exército 1×1 em formação).
- **Altura de navio**: o modelo afunda pelo calado. O convés do galeão fica em y ≈ 3,1 (não use a âncora `deck` como chão). Piratas no convés: `elevation: 3.1`.
- **Nadar, torre, casco:** esquadrão com `absolute: true` (y de `pos` é absoluto). Mar: y ≈ −0,45 para nadar.
- **Embarcados:** exército `ride: 'bote'` (remadores) e esquadrão `ride: 'bote'` (sentados na borda, olhando para dentro).
- **`group()` gira junto com o esquadrão** (yaw relativo). Para enquadrar por direção do mundo, use `wide(alvo, { yaw })` ou `{ look, orbit }`.
- **Câmera colada/tapada**: se o QA acusar, afaste (`dist`), mude o `yaw` ou use `avoid: false` só em closes planejados.
- Posições: confira com `window.__studio.anchor('alvo', t)` na página `?render=1` (servidor `npm run dev`).
