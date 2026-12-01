# Catálogo do motor

> Gerado por `npm run catalogo` a partir do código. **Não edite à mão**: mude o código (e os comentários `/** */`) e rode o comando.
> Antes de criar entidade, pose, âncora ou som novo, procure aqui se já existe.

## Entidades (`entities: [{ id, kind, ... }]`)

### `flock`
Bando de bichos instanciado (ver engine/entities/Flock.ts): hoje, gansos. Cercam, voam longe (tapa) e soterram.

| campo | tipo | o que faz |
|---|---|---|
| `species` | ganso |  |
| `count` | number = 100 |  |
| `area` | tuple | [xMin, xMax, zMin, zMax] onde começam. |
| `scale` | number = 1 |  |
| `seed` | number = 1 |  |

### `critter`
Bicho de duas pernas caricato (ver engine/entities/Critter.ts): ganso ou canguru.

| campo | tipo | o que faz |
|---|---|---|
| `species` | ganso \| canguru |  |
| `pos` | Vec3 |  |
| `facing` | number = 0 | Para onde olha no começo (graus; 0 = +z, 90 = +x). |
| `scale` | number = 1 |  |
| `color` | string? | Cor do corpo (padrão da espécie). |
| `gloves` | boolean = false | Canguru: luvas de boxe vermelhas. |

### `arena`
Lugar fechado para duelos (ver engine/entities/Arena.ts): coliseu de terra com muro e plateia, ou ringue de boxe.

| campo | tipo | o que faz |
|---|---|---|
| `pos` | Vec3 |  |
| `style` | coliseu \| ringue |  |
| `size` | number = 9 | Coliseu: raio do piso. Ringue: meia largura da lona (3 = ringue de 6 m). |
| `crowd` | number = 160 | Pessoas na plateia. |

### `bear`
Fera quadrúpede caricata (ver engine/entities/Bear.ts): urso ou lobo, com as mesmas poses.

| campo | tipo | o que faz |
|---|---|---|
| `species` | urso \| lobo | urso (pardo, padrão) ou lobo (cinza, magro, focinho comprido, orelhas pontudas). Use `color`/`muzzle` para trocar o pelo. |
| `pos` | Vec3 |  |
| `facing` | number = 0 | Para onde olha no começo (graus; 0 = +z, 90 = +x). |
| `scale` | number = 1 | Tamanho (1 = urso-pardo adulto, ~1 m no ombro). |
| `color` | string = '#5b3b23' | Cor do pelo (pardo; '#1c1a18' = urso-negro; '#e8e2d2' = polar). |
| `muzzle` | string = '#a07850' | Cor do focinho e da barriga. |

### `army`


| campo | tipo | o que faz |
|---|---|---|
| `unit` | infantry \| cavalry \| archers \| conquistador \| pirate \| civil | Tipo de soldado: infantaria/cavalaria/arqueiros medievais (rígidos), conquistador português e pirata (articulados), e `civil`: homem comum desarmado (camiseta colorida, jeans, tênis, boné às vezes), articulado. |
| `cols` | number | Colunas da formação (ignorado com `spots`). |
| `rows` | number | Fileiras da formação (ignorado com `spots`). |
| `spacing` | number? | Espaço entre soldados. Padrão: 1.4 (infantaria) / 2.4 (cavalaria). |
| `front` | Vec3 | Centro da primeira fileira. O exército olha para +z. |
| `tabard` | string = '#6e1212' | Cor principal da roupa (gibão, colete do pirata, estandarte). |
| `trim` | string = '#b8932a' | Cor de detalhe (faixa, acabamento). |
| `bannerEvery` | number = 0 | Um estandarte a cada N soldados (0 = nenhum). |
| `torchEvery` | number = 7 | Uma tocha a cada N soldados (acesa à noite). |
| `yaw` | number = 0 | Para onde os soldados olham (radianos, 0 = +z). Só visual: a marcha continua em z. |
| `look` | Look |  |
| `spots` | array? | Soldados soltos em posições fixas [x, z] ou [x, z, olhandoPara°] em vez da formação (ex.: guardas). Caem na ordem da lista. |
| `elevation` | number? | Altura absoluta dos pés (ex.: convés de um navio) em vez do chão. |
| `emergeAt` | number? | Soldados só aparecem quando passam deste z (saindo de um portal). |
| `gore` | boolean = true | Poça de sangue sob quem cai. |

**Ordens por beat** (`actions.<id>`):

| campo | tipo | o que faz |
|---|---|---|
| `speed` | number = 0 | m/s. Positivo avança (+z), negativo recua. |
| `killsPerSec` | number = 0 | Soldados que caem por segundo. |
| `kill` | number? | Exatamente N soldados caem durante este beat (na segunda metade). |
| `torches` | boolean? | Força tochas acesas/apagadas. Padrão: acesas à noite. |
| `stopAt` | number? | Linha em z que ninguém atravessa andando: quem chega para e se amontoa atrás dela, cada um a uma distância diferente (ex.: a multidão para na frente do urso). Vale para o sentido da marcha neste beat. |
| `fling` | z = 3? | Arremesso: algo forte em `from` [x, z] (a patada do urso) joga longe, `rate` por segundo, o vivo mais perto dentro de `reach` metros. Voam girando, caem de costas e ficam no chão (nocaute, sem sangue). |
| `hidden` | boolean = false | Esconde o exército inteiro neste beat (ex.: ainda não desembarcou). |
| `pose` | string? | Pose dos soldados articulados (portugueses): idle, lookAround, patrol, march, aim, reload, startled, crouch, crouchAim, signal... Sem isso: `march`/`run` quando anda, `idle` parado. Mortes são automáticas. |
| `ride` | string? | Embarcados: o soldado i senta no assento i do bote (`ride: 'bote1'`), de costas para a proa, e anda com ele. Pose padrão: `row`. |
| `stagger` | number? | Segundos de desencontro entre soldados ao começar a pose (ex.: recargas não sincronizadas). Padrão 1.2. |
| `firing` | boolean = false | Atirar (portugueses com arcabuz): `{ firing: true, target: 'selva.m1' }` — clarão, fumaça e a recarga lenta. |
| `target` | Target? |  |
| …CombatFields | | campos compartilhados |
| `volley` | z = 2.2? | Chuva de flechas (arqueiros). |

### `squad`


| campo | tipo | o que faz |
|---|---|---|
| `pos` | Vec3 | Origem do grupo. Os membros ficam no chão (y do membro = altura acima do terreno). |
| `members` | array | Posições relativas a `pos` (y = altura acima do chão). |
| `facing` | number = Math.PI | Rotação em Y (radianos). 0 = olha para +z; π = olha para -z. |
| `camo` | string = '#4b5320' |  |
| `kit` | selva \| tatico \| civil \| pelado \| boxe | Equipamento: `selva` (camuflado, chapéu/capacete, mochila), `tatico` (farda preta, colete, capacete com visão noturna, fuzil com supressor e luneta), e lutadores desarmados (comédia): `civil` (camiseta da cor `camo`), `pelado` (cueca e tarja de censura pixelada) e `boxe` (calção da cor `camo`, luvas). Lutadores usam as poses guard, jab, brawl, grapple, flex. |
| `patch` | string? | Texto de identificação na farda (kit tático): faixa nas costas e tarja no peito. Só texto, nunca brasões oficiais. |
| `defaultHidden` | boolean = false | Começa escondido; aparece em beats com `hidden: false`. |
| `absolute` | boolean = false | y absoluto (pos.y + membro.y) em vez de "acima do chão": nadando (y ≈ -0.4), no alto de torre, no casco de um navio. |
| `look` | Look |  |
| `people` | array = [] | Traços fixos por membro, na mesma ordem de `members` ("esse soldado sempre é assim"). |

**Ordens por beat** (`actions.<id>`):

| campo | tipo | o que faz |
|---|---|---|
| `ride` | string? | Embarcados: o membro i vai no assento i do bote (`ride: 'preto'`), olhando para a proa. |
| `firing` | boolean = false |  |
| `target` | Target? | Para onde atirar. Ex.: "army.front". |
| `spread` | number = 18 | Espalhamento dos tiros, em metros. |
| `rate` | number = 11 | Tiros por segundo (soma do grupo) — usado no áudio. |
| `silent` | boolean = false | Ataque silencioso: sem traçantes nem clarão (armas com supressor). |
| `hidden` | boolean? | Esconde/mostra o grupo (padrão: `defaultHidden` da entidade). |
| `advance` | Range = 0 | Metros andados para a frente durante o beat (ex.: [0, 8] = avança 8 m). |
| `pose` | string? | Pose de todos: idle, lookAround, walk, patrol, run, crouch, aim, crouchAim, prone, proneAim, crawl, binoculars, proneBinoculars, dig, sit, signal, signalStop, signalAdvance, signalDown, reload, startled, deathBack, deathKnees, deathSide (lista em engine/anim/poses.ts). Sem isso, mantém a do beat anterior. Clipes (recarga, susto, mortes) começam quando a pose começa. |
| `launch` | z = 3? | Arremesso (ragdoll de desenho): no começo do beat sai voando em parábola até `to` [dx, dz] (relativo, acumula como `move`), com pico `height` metros, girando `spin` voltas, em `time` segundos. Combine com `pose` ('startled' no ar) e, no beat seguinte, uma pose caída. |
| `poses` | array? | Pose por membro (na ordem de `members`); sobrepõe `pose`. |
| `move` | tuple? | Deslocamento do grupo [dx, dz] em metros durante o beat. Acumula entre beats. |
| `face` | number? | Para onde olham (graus; 0 = +z, 90 = +x). Sem isso: direção do movimento, ou a anterior. |
| `faces` | array? |  |
| …CombatFields | | campos compartilhados |

### `vehicle`


| campo | tipo | o que faz |
|---|---|---|
| `model` | jeep \| apc |  |
| `pos` | Vec3 |  |
| `rotY` | number = 0 |  |
| `color` | string = '#4b5320' |  |
| `flagBR` | boolean = false | Bandeira do Brasil na lateral. |

**Ordens por beat** (`actions.<id>`):

| campo | tipo | o que faz |
|---|---|---|
| `headlights` | boolean = false |  |
| `firing` | boolean = false | Metralhadora/canhão do veículo atirando. |
| `target` | Target? |  |
| `offset` | Range = 0 | Metros atrás da posição final (chegando): [30, 0] = entra em cena andando 30 m. |

### `portal`


| campo | tipo | o que faz |
|---|---|---|
| `pos` | Vec3 |  |
| `radius` | number = 4.5 |  |
| `rotY` | number = 0 |  |
| `color` | string = '#9b5cff' |  |
| `frame` | boolean = true | Moldura de pedra (anel + monólitos). Sem ela, o portal é só luz. |

**Ordens por beat** (`actions.<id>`):

| campo | tipo | o que faz |
|---|---|---|
| `open` | Range = 1 | 0 = fechado, 1 = aberto. |
| `unstable` | Range = 0 | Instabilidade: tremula e pisca (0..1). |

### `impacts`


| campo | tipo | o que faz |
|---|---|---|
| `pool` | number = 8 | Explosões simultâneas no máximo. |

**Ordens por beat** (`actions.<id>`):

| campo | tipo | o que faz |
|---|---|---|
| `target` | Target |  |
| `rate` | number = 1 | Explosões por segundo. |
| `spread` | number = 10 |  |

### `tactics`


| campo | tipo | o que faz |
|---|---|---|
| `shapes` | record | Desenhos táticos no chão, por nome. Ângulos em graus (0 = -z, sentido horário visto de cima). |

**Ordens por beat** (`actions.<id>`):

| campo | tipo | o que faz |
|---|---|---|
| `show` | array = [] | Nomes dos desenhos visíveis neste beat. |

### `town`


| campo | tipo | o que faz |
|---|---|---|
| `center` | Vec2 = [0, 0] | Centro da praça [x, z]. |
| `square` | Vec2 = [36, 60] | Tamanho da praça [largura em x, profundidade em z]. A igreja fica no lado -z. |
| `lamps` | number = 6 |  |
| `seed` | number = 1 |  |

### `circle`


| campo | tipo | o que faz |
|---|---|---|
| `pos` | Vec3 |  |
| `radius` | number = 6 |  |
| `color` | string = '#b48cff' |  |

**Ordens por beat** (`actions.<id>`):

| campo | tipo | o que faz |
|---|---|---|
| `glow` | Range = 0 | Brilho 0..1 (0 = apagado). |
| `pillar` | Range = 0 | Coluna de luz subindo do círculo, 0..1. |

### `crowd`


| campo | tipo | o que faz |
|---|---|---|
| `count` | number = 80 |  |
| `area` | tuple | [xMin, xMax, zMin, zMax] |
| `seed` | number = 1 |  |

**Ordens por beat** (`actions.<id>`):

| campo | tipo | o que faz |
|---|---|---|
| `flee` | tuple? | Fogem deste ponto [x, z]. |
| `abduct` | object = 6? | Pessoas puxadas para `to` por segundo. |

### `ship`


| campo | tipo | o que faz |
|---|---|---|
| `pos` | Vec3 |  |
| `rotY` | number = 0 | 0 = proa para +z. |
| `model` | caravel \| galleon | caravel = caravela portuguesa; galleon = galeão pirata (2 conveses, 20 canhões, castelo de popa com lanternas, 3 mastros e Jolly Roger). O galeão aceita `broadside`, `fire`, `sink` e `explode` (ver engine/navalActions.ts). |
| `flag` | boolean = true | Galeão: bandeira pirata (caveira e ossos) no mastro grande. |

**Ordens por beat** (`actions.<id>`):

| campo | tipo | o que faz |
|---|---|---|
| `broadside` | port \| starboard \| auto | Bordada: os canhões de um costado disparam em sequência contra `target` (âncora ou ponto). `side`: bombordo (port, esquerda olhando a proa), boreste (starboard) ou `auto` (o costado virado para o alvo). |
| `fire` | Range? | Fogo no navio, 0..1 (herda): chamas e fumaça se espalhando a partir do meio do casco até as velas. |
| `sink` | Range? | Afundando, 0..1 (herda): aderna, embica e desce. |
| `explode` | number? | Explosão do paiol de pólvora: segundos dentro do beat. Depois dela o navio fica em chamas. |
| `lanterns` | boolean? | Lanternas acesas (padrão: acesas à noite). |
| `charge` | number? | Carga explosiva presa no costado de bombordo, piscando: aparece neste segundo do beat e fica até a explosão. |

### `palisade`


| campo | tipo | o que faz |
|---|---|---|
| `center` | Vec2 |  |
| `radius` | number = 16 |  |
| `gate` | number = 30 | Abertura (portão) em graus, centrada no ângulo `gateAt` (0 = +z). |
| `gateAt` | number = 0 |  |

**Ordens por beat** (`actions.<id>`):

| campo | tipo | o que faz |
|---|---|---|
| `built` | Range = 0 | Quanto da paliçada está de pé, 0..1. |

### `fauna`


| campo | tipo | o que faz |
|---|---|---|
| `species` | arara \| macaco \| jacare \| capivara \| onca |  |

**Ordens por beat** (`actions.<id>`):

| campo | tipo | o que faz |
|---|---|---|
| `show` | array? | Espécies visíveis neste beat. Padrão: todas, e a onça só à noite. |

### `traps`


| campo | tipo | o que faz |
|---|---|---|
| `spots` | array | Posições [x, z] das armadilhas de estacas. |

### `campfire`


| campo | tipo | o que faz |
|---|---|---|
| `pos` | Vec3 |  |

### `camp`


| campo | tipo | o que faz |
|---|---|---|
| `tents` | array = [] | Barracas: [x, z, rotação em graus]. |
| `fires` | array = [] | Fogueiras [x, z] (acendem sozinhas à noite). |
| `crates` | array = [] | Caixotes e barris [x, z]. |

### `fort`
Ruínas de forte espanhol: muralhas com ameias e brechas, portão, guaritas, torre de vigia com escada e entulho.

| campo | tipo | o que faz |
|---|---|---|
| `pos` | Vec3 | Centro do pátio (y = acima do chão). O portão fica no lado +z local. |
| `rotY` | number = 0 |  |
| `size` | number = 24 | Lado do quadrado das muralhas (m). |
| `height` | number = 4.2 | Altura das muralhas (m, sem as ameias). |
| `seed` | number = 3 |  |

### `boat`
Bote: a remo (piratas, até 10 lugares) ou inflável preto tático com motor de popa.

| campo | tipo | o que faz |
|---|---|---|
| `model` | rowboat \| inflatable |  |
| `pos` | Vec3 | Posição inicial (y ignorado: flutua na água ou fica na areia). |
| `rotY` | number = 0 | Proa inicial (0 = +z). Andando, o bote aponta para onde vai. |
| `seats` | number = 10 | Lugares (bote a remo: remadores, 2 por banco). |
| `color` | string? |  |

**Ordens por beat** (`actions.<id>`):

| campo | tipo | o que faz |
|---|---|---|
| `to` | Vec2? | Destino [x, z] neste beat (sai de onde terminou o beat anterior). |
| `rowing` | boolean? | Remadores remando (bote a remo) / motor ligado (inflável). Padrão: sim, enquanto anda. |
| `hidden` | boolean = false |  |

## Âncoras (alvos de câmera e de tiro: `"id.âncora"`)

- **Army**: "front" (linha do vivo mais adiantado), "center", e para close-ups: "hero", "hero.head", "hero.weapon" (um soldado vivo da frente, perto do meio).
- **Squad**: "" (centro do grupo), "m0", "m0.head" (rosto), "m0.weapon" (arma)...
- **Boat**: "" (bote), bow, stern, seat0..N (assentos), motor.
- **Fauna**: "fauna.arara", "fauna.jacare"... (o primeiro bicho de cada espécie).
- **Fort**: "" / center (pátio), gate (vão do portão), tower (topo da torre, posto do atirador), wall (atrás da muralha da frente, por dentro), cannon (canhão velho).
- **Galleon**: "" (navio), flag, deck, cannons, magazine, stern, sail, bow.
- **Props**: "armadilhas" / "armadilhas.1" (boca da cova), "armadilhas.1.pit" (fundo, para closes nas estacas).
- **Props**: "" (acima da fogueira), "pit" (dentro do buraco, no fogo).
- **Ship**: "" (navio), "sail" (vela grande com a cruz), "bow" (proa).

## Poses (`pose` / `poses` de esquadrões e exércitos articulados)

| pose | o que faz |
|---|---|
| `idle` | Parado, respirando, arma em "pronto baixo". |
| `lookAround` | Parado varrendo o horizonte com a cabeça e o tronco (vigia). |
| `walk` | Andando (passada pela distância percorrida). |
| `patrol` | Patrulha: anda devagar com a arma baixa, olhando para os lados. |
| `march` | Marcha com o arcabuz no ombro (portugueses): mão direita na coronha, esquerda balança. |
| `run` | Correndo, tronco inclinado, arma junto ao peito. |
| `crouch` | Agachado num joelho, respirando. |
| `aim` | Em pé mirando, arma no ombro (segue aimYaw/aimPitch). |
| `crouchAim` | Ajoelhado mirando. |
| `prone` | Deitado, arma à frente, sem mirar. |
| `proneAim` | Deitado mirando (atirador). |
| `crawl` | Rastejando (anda com o `move`). |
| `binoculars` | Ajoelhado olhando de binóculo; fuzil nas costas. |
| `proneBinoculars` | Deitado olhando de binóculo. |
| `dig` | Cavando com a pá em ciclo (finca, empurra, joga a terra). |
| `sit` | Sentado no chão, arma nas costas. |
| `signal` | Braço erguido (sinal genérico). |
| `signalStop` | "Alto!": punho fechado erguido, cotovelo em 90°. |
| `signalAdvance` | "Avançar": braço vai de cima/trás para apontar à frente, repetido. |
| `signalDown` | "Abaixar": braço estendido ao lado, palma para baixo, bombeando. |
| `surrender` | Rendição: arma largada no chão à frente, mãos para cima, cabeça baixa. |
| `cheer` | Grito de guerra: arma erguida acima da cabeça com as duas mãos, pulando. |
| `row` | Remando sentado no bote: puxa o remo (mãos à frente → peito), tronco vai e volta. |
| `swim` | Nado de combate: deitado na água, braçada lateral discreta e pernada; arma nas costas. |
| `climb` | Escalando (casco, muro): de frente para a parede, mãos alternando acima da cabeça e pés subindo. |
| `stack` | Pilha de entrada tática: joelhos dobrados, tronco à frente, fuzil no ombro apontado baixo. |
| `pistolAim` | Pistola nas duas mãos, à altura dos olhos (fuzil nas costas). Mira com aimYaw/aimPitch. |
| `plant` | Plantando a carga numa parede/casco à frente: agachado, as duas mãos empurram o bloco. |
| `sabre` | Pirata atacando de sabre: ergue acima do ombro e corta na diagonal, em ciclo. Mosquete nas costas. |
| `guard` | ---------- luta desarmada (comédia: kits civil, pelado, boxe) ---------- Guarda de boxe: punhos na altura do rosto, joelhos dobrados, gingando nos pés. |
| `jab` | Jabs alternados (esquerda, direita), rápidos, com o tronco girando. |
| `brawl` | Briga desajeitada: socos largos (de "moinho"), tronco jogado para a frente. |
| `grapple` | Agarrando algo baixo (o bicho): agachado, braços à frente e para baixo, puxando. |
| `flex` | Comemoração de vitória: bíceps duplo, peito estufado, pulinhos. |
| `slap` | Tapão de cima para baixo: mão direita sobe atrás da cabeça e desce varrendo na frente (uma vez, ~0,5 s), e segue. |
| `bitten` | Braço mordido: braço direito esticado à frente e baixo, sacudindo; corpo puxando para trás; mão esquerda no desespero. |
| `kick` | Chute frontal em ciclo (~0,9 s): recolhe o joelho, estica a perna direita, volta. Braços em guarda. |
| `tired` | Cansado: mãos nos joelhos, tronco caído, ofegando. |
| `panic` | Fugindo/apavorado: correndo com os braços para cima, sacudindo (combine com `move`). |
| `startled` | Susto: encolhe, vira e ergue a arma (automático quando alguém cai perto). |
| `reload` | Recarga: arcabuz/mosquete ~6 s com vareta; fuzil troca o carregador. |
| `deathBack` | Morte caindo de costas (tiro de frente). |
| `deathKnees` | Morte de joelhos e de bruços (tiro por trás). |
| `deathSide` | Morte caindo de lado (tiro de lado). |

## Macros de câmera (`src/engine/camera/macros.ts`)

| macro | o que faz |
|---|---|
| `closeup(subject, o)` | Close de um personagem (ou de um objeto/âncora, ex.: "sentinela.hero.weapon", "nau2.sail"). `shot`: 'face' (rosto), 'head' (cabeça e ombros, padrão), 'bust' (meio peito), 'waist' (cintura), 'full' (corpo inteiro). |
| `group(subject, o)` | O grupo inteiro (esquadrão), de perto o bastante para ver as ações. |
| `wide(place, o)` | Plano aberto de um lugar (estabelecer onde estamos). `place` = ponto ou âncora; `dist`/`height`/`yaw` como no `orbit`. |
| `follow(subject, o)` | Acompanha um assunto em movimento, um pouco atrás e acima (`yaw` no mundo, como `orbit`). |
| `overShoulder(a, b, o)` | Por cima do ombro de `a`, olhando para `b`. `side` > 0 = ombro direito. |
| `pov(owner, target, o)` | Primeira pessoa: câmera nos olhos de `owner` (ex.: "selva.m0"), olhando para `target`. Ignora o corpo do dono e o mato logo à frente; com `fit`, o fov se ajusta à distância para o alvo ocupar `fit` metros na altura do quadro. `zoom` força um fov fixo (graus). |
| `shot(from, to, o)` | Monta `beat.camera` a partir de uma ou duas chaves. |
| `crane(subject, o)` | Grua final: começa perto do assunto e sobe, mas SEMPRE olhando para ele e com o fov fechando para ele continuar legível lá de cima (nada de terminar num quadro vazio). |

## Beat (cada cena)

| campo | tipo | o que faz |
|---|---|---|
| `duration` | number | Duração em segundos (mínima: se a narração for mais longa, o beat estica sozinho). |
| `label` | string? | Título grande do beat (ex.: "DIA 1"). |
| `caption` | string = '' | Legenda na tela. |
| `narration` | string? | Texto falado pela narração. Se ausente, usa a legenda. "" = sem narração neste beat. |
| `objective` | string? | Faixa fixa "OBJETIVO: ..." no topo. Herda do beat anterior; "" esconde. |
| `card` | object? | Card de estratégia: um RÓTULO curto, não a frase da narração (a legenda continua falando). `title` = categoria ("Técnica de selva · Armadilhas"); `text` = no máximo ~6 palavras ("Estacas no fundo, galhos por cima"). Com card, o painel de status some e o título grande sai mais cedo (no máximo 2 camadas de texto). |
| `overlay` | binoculars \| scope | Máscara de visão em primeira pessoa: binóculo, luneta/mira ou nenhuma. |
| `checkpoint` | boolean? | Mostra o painel de status (munição, inimigos...). Padrão: só em beats com `label`. |
| `camera` | object = 'inOut'? |  |
| `env` | z = {}? | Ambiente. Valores ausentes herdam do beat anterior. |
| `stats` | record = {} | Números livres do roteiro (munição, combustível...). Herdam do beat anterior. |
| `actions` | record = {} | Ordens para cada entidade, por id. Cada tipo de entidade valida as suas. |
| `sfx` | array = 0 | Sons pontuais: { at: segundos dentro do beat, sound }. |
| `voice` | object? | Voz diferente neste beat (ex.: fala de um personagem). |
| `speaker` | string? | Quem fala neste beat: uma chave de `audio.cast` (ex.: "baiano"). Sem isso, fala o narrador. |
| `mood` | Mood? | Clima da fala: muda velocidade, tom e volume. Também escolhe a seção da trilha (se `score` faltar). |
| `score` | ScoreSection? | Seção da trilha neste beat. Sem isso: vem do `mood` e de `env.music`. |
| `ambience` | z? | Ajustes do ambiente sonoro neste beat (valores ausentes herdam do beat anterior): `bed` troca o bioma, `rain` = chuva fina 0..1, `river` = rio perto 0..1 só neste beat (sem isso, estimado pela câmera), `level` = volume do ambiente (1 = normal, 0 = mudo). |
| `voiceDuration` | number? | Preenchido pelo gerador de voz: duração da fala deste beat. |

## Mundo (`world`)

| campo | tipo | o que faz |
|---|---|---|
| `ground` | grass \| dirt \| snow \| sand \| ash |  |
| `size` | number = 320 |  |
| `skyDay` | string = '#8ea3ad' |  |
| `skyNight` | string = '#04060b' |  |
| `fogNear` | number = 20 |  |
| `fogFar` | number = 130 |  |
| `hills` | array = [] |  |
| `trees` | pine \| jungle |  |
| `river` | object = '#4a4a2c'? | Rio ao longo do eixo x, centrado em z. |
| `rocks` | z? | Pedras / ruínas espalhadas. |
| `island` | z = [0, 0]? | Ilha cercada de mar (ver env/islandShape.ts): praia de areia, faixa molhada, espuma na beira, água rasa mais clara, enseada, palmeiras e pedras. O terreno sobe para o interior. |
| `seed` | number = 1 |  |
| `light` | number = 1 | Multiplicador da luz do sol/céu (ex.: 0.6 embaixo da copa da selva). |

## Sons

- **Efeitos pontuais** (`sfx: [{ sound, at, gain }]`): `portal`, `explosion`, `horn`, `whoosh`, `impact`, `radio`, `riser`, `boom`, `cannonBoom`, `bigExplosion`, `roar`, `punch`, `bell`
- **Foley automático** (sai sozinho das ações): `suppressed`, `step`, `runStep`, `heavyStep`, `crawl`, `brush`, `shovel`, `leaves`, `trap`, `bodyfall`, `armor`, `jingle`, `arquebus`, `ramrod`
