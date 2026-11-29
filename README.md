# PSX Shorts

Motor de vídeos curtos (9:16) em 3D com visual de PlayStation 1 / terror lo-fi.
Cada vídeo é um **episódio**: um arquivo TypeScript com dados (mundo, entidades, cenas, áudio). O motor não muda entre vídeos.

## Comandos

```powershell
npm install
npm run dev                          # player em http://localhost:5173 (com áudio, se gerado)
npm run make -- portal-brasil        # tudo: narração → áudio → MP4 em out/
```

Passo a passo, se preferir:

```powershell
npm run voice -- portal-brasil       # narração com voz de IA (cache: só refaz falas alteradas)
npm run audio -- portal-brasil       # efeitos + trilha + voz → public/generated/<id>/mix.wav
npm run render -- portal-brasil      # MP4 quadro a quadro (+ --from/--to/--out/--crf)
npm run typecheck
npm test
```

## QA e preview rápido

Ache problemas **antes** do render completo:

```powershell
npm run qa -- piloto-selva-vs-caravelas            # 3 quadros por beat (início/meio/fim)
npm run qa -- piloto-selva-vs-caravelas --stills 1 --beats 3,5-7
```

Gera em `out/qa/<id>/`:

- `contact.png` — mosaico com todos os beats (índice, tempo, título, legenda e problemas; borda vermelha = erro, amarela = aviso);
- `beat-NN.png` — os quadros de cada beat em tamanho maior; `frames/` — os JPEGs crus;
- `report.json` (para scripts) e `report.md` (para ler).

O que ele acusa:

| problema | como mede | gravidade |
|---|---|---|
| quadro quase preto / escuro | luminância média do centro do quadro 3D (sem HUD nem máscara) < 0,04 / < 0,10 | erro / aviso |
| quadro uniforme / sem contraste | desvio da luminância < 0,02 / < 0,04 | erro / aviso |
| câmera dentro de malha ou encostada | 26 raios curtos a partir da câmera + raio alvo → câmera | erro (< 0,12 m) / aviso (< 0,3 m) |
| alvo tapado | raio câmera → alvo; obstáculo a menos de 3 m | aviso (mais longe: só no JSON) |
| luneta/binóculo ilegível | um único objeto cobre ≥ 75% do centro, em beat com `overlay` | aviso |
| âncora que não existe | resolve cada âncora citada na câmera e nas ações | erro |
| legenda longa demais | ~17 caracteres/s contra o tempo em que ela fica na tela | aviso |
| beat narrado sem voz | `voice.json` sem a fala ou arquivo faltando | erro |
| loudness do `mix.wav` | filtro `ebur128` do ffmpeg; alvo −14 ±1 LUFS, pico ≤ −1 dBTP | aviso |

Sai com código 1 se houver **erro** (avisos não falham). Em POV (`pos` é uma âncora, ex. `"selva.m2.eyes"`) a proximidade de malhas é esperada e não é acusada.
Na página `?render=1`, `window.__studio.cameraReport(t)` devolve o mesmo relatório de câmera para depurar à mão.

Para iterar numa cena sem renderizar tudo:

```powershell
npm run preview -- piloto-selva-vs-caravelas --beat 12      # metade da resolução, 15 fps → out/preview/
npm run render  -- piloto-selva-vs-caravelas --beats 3,5-7  # qualidade final, só esses beats (com o áudio recortado)
```

## Voz

- Padrão: **Edge TTS** (grátis, sem chave), voz `pt-BR-AntonioNeural`. Outras: `pt-BR-FranciscaNeural`, `pt-BR-ThalitaMultilingualNeural`.
- **ElevenLabs**: no episódio, `audio: { provider: 'elevenlabs', voice: '<voice id>' }`, e copie `.env.example` para `.env` com sua chave.
- Cada beat **estica sozinho** para caber a fala. A legenda aparece no ritmo da voz e some quando ela termina.
- **Elenco:** `audio.cast: { baiano: { voice: '...' } }` e no beat `speaker: 'baiano'`. Pode misturar Edge e ElevenLabs (`provider`).
- **Clima:** `mood: 'calm' | 'tense' | 'urgent' | 'whisper' | 'epic'` varia velocidade, tom e volume da fala.
- **Testar vozes:** `npm run voices` gera a mesma fala em várias vozes grátis em `out/vozes/`.
- Legenda `"NOME: fala"` mostra o nome do personagem em destaque.

## Áudio sem arquivos

Todos os efeitos, o ambiente e a trilha são **sintetizados em código** (sem samples, sem licença):

- **Efeitos** (`synth.ts`): tiros, canhão, explosões, flechas, trompa, portal, rádio, riser, boom, tropel.
- **Foley automático** (`foley.ts` + `cues.ts`): passos (andar/correr, bota de conquistador), rastejar, mato roçando,
  pá cavando (no ritmo da pose `dig`), galhos cobrindo a armadilha, armadilha cedendo + queda, corpo caindo
  (+ armadura), tiro com supressor ("pft" + ferrolho), fogueira acesa (`lit`). Tudo sai das ações do roteiro,
  usando as **mesmas agendas** do vídeo (`src/engine/actions.ts`), então cai sincronizado com a imagem.
- **Ambiente** (`ambience.ts`): `audio.ambience: 'jungle' | 'town' | 'field' | 'none'` (padrão: selva se as árvores
  forem `jungle`, cidade se houver `town`, senão campo). Selva = cigarras, pássaros, araras, bugios; à noite grilos e
  sapos. Chuva fina (`audio.rain` ou `beat.ambience.rain`) e rio (automático pela distância da câmera ao `world.river`,
  ou `beat.ambience.river`). `beat.ambience.level` abaixa/zera o ambiente num beat.
- **Trilha** (`music.ts`): seções `calm | tension | action | epic | sad` escolhidas pelo `mood` + `env.music`
  (ou fixas com `beat.score`), com transições (swell antes de subir, pancada no corte, cauda ao descer), motivo
  variado por frase e padrões de percussão por compasso.
- **Mix** (`scripts/audio.ts`): a voz é a referência; efeitos, ambiente e música ficam a distâncias fixas abaixo dela
  e baixam durante a fala (ducking). Saída estéreo normalizada para **−14 LUFS** (EBU R128, `loudness.ts`) com
  limitador de pico verdadeiro (−1 dBTP, com folga para o AAC). O comando imprime a margem voz × camadas por beat.

## Estrutura

```
src/
  episodes/
    schema.ts              formato de um episódio (zod) — a "documentação viva"
    portal-brasil.ts       Portal, Parte 1 (tropas brasileiras x mundo medieval)
    medieval-vs-modern.ts  primeiro teste
  engine/
    Engine.ts              monta a cena e desenha qualquer instante t
    actions.ts             ordens por tipo de entidade + agendas de eventos (puro, sem 3D)
    timeline.ts            beats, interpolação, herança de valores
    World.ts  Hud.ts  models.ts
    entities/              Army (infantaria/cavalaria/arqueiros), Squad, Vehicle (jipe/blindado),
                           Portal, Impacts (morteiro), Tactics (mapa tático no chão), Tracers
    psx/                   vértices tremendo, textura afim, cor 15 bits, dithering, texturas procedurais
  audio/                   synth.ts (sons), foley.ts, ambience.ts, music.ts, loudness.ts (R128), cues.ts (o que toca e quando)
  ui/player.ts             player de desenvolvimento
  qa/                      estatísticas de quadro e diagnósticos de câmera (usados pelo `npm run qa`)
scripts/                   voice.ts, audio.ts, render.ts, preview.ts, qa.ts, make.ts
```

## Escrevendo um episódio

Copie `src/episodes/portal-brasil.ts`, troque o `id` e edite os `beats`. Cada beat pode ter:

| campo | o que faz |
|---|---|
| `duration` | duração mínima (estica para caber a narração) |
| `label` | título grande ("DIA 1") |
| `caption` / `narration` | legenda / texto falado (se `narration` faltar, fala a legenda) |
| `objective` | faixa "OBJETIVO: ..." (herda; `''` esconde) |
| `card` | rótulo de estratégia `{ title, text }`: `title` = categoria ("Técnica de selva · Armadilhas"), `text` = no máximo 6 palavras e diferente da legenda (a legenda continua falando). Com card, o painel de status some |
| `camera` | `from` → `to`, com `pos`, `look` (ponto ou âncora como `"cav.front"`), `fov`, `shake` |
| `env` | `night`, `fog` (negativo abre a névoa em tomadas aéreas), `music` (0..1) |
| `stats` | números livres para as barras do HUD (`ammo`, `portal`...) |
| `actions` | ordens por entidade (veja `src/engine/actions.ts`) |
| `sfx` | sons pontuais: `portal`, `explosion`, `horn`, `whoosh`, `impact`, `radio`, `riser`, `boom` |

No nível do episódio (opcionais):

```ts
hook:  { title: '5 vs 200', subtitle: 'GUERREIROS DE SELVA × PORTUGUESES', tagline: '30 DIAS NA AMAZÔNIA', duration: 3.4 },
brand: { archive: 1, intro: true, endCard: { duration: 3.5 } },   // vinheta "CENÁRIO IMPOSSÍVEL · ARQUIVO #001" + cartão final
```

O HUD segue sozinho a regra de **no máximo 2 camadas de texto**: o slot do topo (título grande → card *ou* painel) e a legenda embaixo, nada nos 400 px de baixo (interface das plataformas). Cards longos ou repetindo a legenda geram aviso `[HUD]` no console (`src/engine/hudLint.ts`).

Exemplos de ações:

```ts
actions: {
  cav:    { speed: 5, killsPerSec: 70 },                       // avança e cai sob fogo
  arc:    { volley: { target: 'squad', spread: 9 } },           // chuva de flechas
  squad:  { firing: true, target: 'cav.front', rate: 6 },
  apc:    { firing: true, target: 'inf.front', headlights: true },
  mortar: { target: 'arc.center', rate: 1.5, spread: 14 },
  portal: { open: [1, 0.5], unstable: 0.8 },
  map:    { show: ['perimeter', 'fireL', 'killzone'] },         // desenhos táticos
}
```

## Animação (esqueleto)

`src/engine/anim/`: esqueleto só com matemática (`skeleton.ts`), poses e clipes (`poses.ts`), corpos por osso (`bodies.ts`).

- Braço = ombro → cotovelo → mão, com **IK**: a mão direita vai ao punho da arma e a esquerda ao guarda-mão (ou ao binóculo, à pá, à vareta). Fora de uso, a arma fica **nas costas**.
- Passadas andam pela **distância** percorrida (o pé de apoio não patina); deitado, o corpo segue a inclinação do terreno.
- Poses (squad `pose`/`poses`; army `pose`): `idle`, `lookAround`, `walk`, `patrol`, `march`, `run`, `crouch`, `aim`, `crouchAim`, `prone`, `proneAim`, `crawl`, `binoculars`, `proneBinoculars`, `dig`, `sit`, `signal`, `signalStop`, `signalAdvance`, `signalDown`, `reload` (arcabuz: ~6 s com vareta), `startled`, `deathBack`, `deathKnees`, `deathSide`.
- Portugueses (`unit: 'conquistador'`) são articulados por padrão (`rigged: false` volta ao modelo rígido). Mortes variam sozinhas; `stagger` desencontra recargas.
- Conferir: `npm run render -- teste-poses` (um close por pose, passadas, portugueses e bichos).

## Combate (tiro mirado)

`src/engine/combat.ts` monta, a partir do roteiro, uma **agenda de disparos** pura e determinística: cada tiro é um evento
(`t`, atirador, alvo, acerta?, mata?, `hitAt`). O vídeo (mira, coice, clarão, bala, queda) e o áudio (um som por disparo, a queda
de cada corpo) leem os mesmos eventos.

```ts
selva: { pose: 'proneAim', firing: true, silent: true, target: 'guardas.u0.head', shooters: [2], delay: 2 }  // esse guarda cai
selva: { engage: 'patrulha', kills: 8, cadence: 1.6 }                                                      // um a um, o mais perto primeiro
pt:    { firing: true, target: 'selva.m1', shooters: [1] }   // arcabuz: ergue, atira (clarão + fumaça), recarga lenta (~1 tiro/min)
```

- A arma gira para o alvo (`aimYaw`/`aimPitch`; o corpo acompanha se o alvo sai do arco) e troca de alvo depois de cada abate.
- A bala sai da boca do cano **ao longo do cano** (risco curto; com supressor, mais apagado). Clarão e coice só no disparo.
- O alvo cai com 1 tiro (às vezes 2–3, fixo por soldado); antes do fatal, tiros de raspão (susto) ou que erram (poeira).
- Reação: tranco na direção da bala, morte pela direção do tiro (de frente → de costas; por trás → de joelhos; de lado → de lado),
  solta a arma, sangue discreto e poeira na queda; quem está perto se assusta (`startled`).
- Sem essas ordens, `firing`/`rate`/`spread` + `killsPerSec`/`kill` continuam como antes (rajada antiga).
- Conferir: `npm run render -- teste-combate`; listar a agenda: `npx tsx scripts/combat-dump.ts <episodio>`.

## Terreno: buracos e interação com o ambiente

- **Buracos de verdade** (`src/engine/env/terrain.ts`): covas de armadilha, buraco da fogueira dakota e crateras usam o mesmo sistema.
  Numa entidade: `ctx.terrain.addHole({ x, z, radius, depth, kind: 'pit' | 'crater', progress: (t) => 0..1, mound, capped })`.
  O chão é recortado na boca (shader), a cova tem paredes e fundo escuro, borda de terra solta e monte ao lado; enquanto `progress` sobe, voam torrões.
  `ctx.heightAt(x, z)` já desce dentro dos buracos (quem passa numa cratera afunda nela).
- Ordens: armadilhas `dug` / `covered` / `sprung` (âncora `traps.0.pit` = fundo da cova); fogueira `lit` e `dug` (opcional; sem `dug` o buraco já está pronto; âncora `fogo.pit`).
- **Ambiente** (`src/engine/env/Env.ts`): mato e samambaias dobram quando alguém passa, poeira nos passos (mais forte em chão de terra/areia), ondas e respingos na água.
  Esquadrões e exércitos pequenos (até 16) entram sozinhos. Outras entidades podem chamar, no `update`: `ctx.env.actor(id, x, z, vx, vz)`, `ctx.env.disturb(x, z, força, raio)`, `ctx.env.splash(x, z, t0, tamanho)`.
- Teste visual: `npm run render -- teste-terreno`.

## Ilha, forte, galeão e botes (Arquivo #002)

- **Ilha:** `world.island: { radius, height, beach, cove: { angle, width, depth }, plateaus: [{ x, z, radius }], palms, rocks }`.
  Mar com ondas, água rasa clara, espuma indo e voltando na beira, areia molhada, palmeiras inclinadas e pedras nos cabos.
  `heightAt` segue a forma da ilha; `env.isWater` vale para o mar (respingos, balas caindo na água). Forma pura em `env/islandShape.ts`.
- **Forte:** `{ kind: 'fort', pos, rotY, size }` — muralhas com ameias e brechas, portão (+z), guaritas, torre com escada. Âncoras `x.gate`, `x.tower`, `x.wall`, `x.center`, `x.cannon`.
- **Galeão:** `{ kind: 'ship', model: 'galleon' }`. Ordens: `broadside: { target, side?, at?, guns?, interval?, spread? }`, `fire: 0..1`, `sink: 0..1`, `explode: s`, `lanterns`.
  Âncoras `x.flag`, `x.deck`, `x.cannons`, `x.magazine`, `x.stern`, `x.sail`, `x.bow`. Agendas em `engine/navalActions.ts` (o áudio usa as mesmas, `audio/shipCues.ts`).
- **Botes:** `{ kind: 'boat', model: 'rowboat' | 'inflatable', pos, seats }`, ordem `to: [x, z]` (herda a posição), `rowing`, `hidden`. Âncoras `x.bow`, `x.stern`, `x.seat0..N`, `x.motor`.
- **Fogo/explosões reutilizáveis:** `engine/fx/FireFx.ts` (`flame`, `smokeColumn`, `embers`, `gunSmoke`, `shellImpact`, `blast`).
- Ambiente sonoro `sea` (padrão com ilha): ondas, gaivotas, madeira rangendo perto de navios, grilos à noite. Teste: `npm run render -- teste-ilha`.

## Câmera (macros)

Em vez de números à mão, use as macros de `src/engine/camera/macros.ts`:

```ts
import { closeup, crane, detail, full, group, overShoulder, pov, wide } from '../engine/camera/macros';

camera: { from: closeup('selva.m3', { side: 40 }), to: group('selva') }          // enquadra pela altura do personagem
camera: { from: pov('selva.m0', 'guardas.u1', { kind: 'binoculars' }), to: ... }  // POV: binoculars | scope | eyes
camera: { from: detail('sentinela.hero.weapon', 1.1), to: full('sentinela.hero') }
camera: crane('selva', { yaw: 20 })                                                // grua final sempre olhando o assunto
```

- **Desvio de obstáculos:** a câmera não atravessa árvores, mato, paliçada nem personagens (aproxima, contorna ou sobe). Desligue num beat com `camera.avoid: false`.
- **POV:** ignora o corpo do dono e o mato logo à frente; `fit` ajusta o zoom para o alvo caber no quadro.
- **Exposição:** `camera.from/to.exposure` (por plano) e `env.exposure` (por cena). A noite sem visão noturna ganha "luar de cinema" automático (`env.moon`, 0..1, padrão 1).
- Depuração: `window.__studio.camera(t)` mostra posição, direção, fov e obstáculos no eixo da lente.

## Novo tipo de entidade

1. Schema em `src/episodes/schema.ts` (adicione ao `EntityDef`) e as ordens em `src/engine/actions.ts`.
2. Classe que implementa `Entity` em `src/engine/entities/`. O `update(f)` deve depender **só de `f.t`**.
3. Registre em `src/engine/entities/index.ts`. Se ela faz barulho, adicione as cues em `src/audio/cues.ts`.
