# Roadmap — PSX Shorts / Cenário Impossível

Rascunho para revisão do Carlos. Fonte: reanálise do piloto `piloto-selva-vs-caravelas` (2min32, mosaico de quadros a cada 5 s + medição de áudio).
O objetivo não é corrigir o piloto; é corrigir a **base** para os próximos vídeos.

## 1. Pontos de melhoria encontrados no piloto

### A. Bugs visíveis
| # | problema | onde | causa provável |
|---|---|---|---|
| A1 | POV do binóculo sai quase **todo preto** | 0:27–0:32 | câmera nos olhos + névoa/escuridão; nenhuma verificação de exposição |
| A2 | POV da mira (luneta) mostra **só verde**, sem alvo | 1:17 | fov 9 exagerado + alvo encoberto pela geometria |
| A3 | POV do guarda português **escuro demais**, o guarda vira um ponto | 1:22–1:27 | noite sem luz ambiente, sem visão noturna |
| A4 | Close da sentinela **corta a cabeça** | 0:12–0:17 | orbit perto demais, sem enquadramento por altura do personagem |
| A5 | Emboscada: câmera **colada na armadura** (blocos cinza) | 1:02 | câmera entra em modelos; nenhuma checagem de colisão |
| A6 | Final: o plano subindo termina em **tela escura vazia** | 2:22–2:30 | o último plano não tem assunto; o fim fica fraco |

### B. Clareza e leitura
| # | problema | proposta |
|---|---|---|
| B1 | Noites sem visão noturna ficam escuras demais | "noite de cinema": piso de luz ambiente azulada + exposição automática por cena |
| B2 | Tela poluída: título + painel + card + legenda ao mesmo tempo | regra de no máximo 2 camadas de texto; card e painel nunca juntos |
| B3 | Card e legenda repetem a mesma frase | o card mostra só o "rótulo" (ex.: ARMADILHAS) e a legenda carrega a fala |
| B4 | Gancho fraco: os 2 primeiros segundos não mostram "5 vs 200" | abertura com título grande + os dois lados na tela |
| B5 | Sem marca do canal | vinheta curta "Cenário Impossível · Arquivo #00X" no início e cartão final com CTA |

### C. Áudio
| # | problema | proposta |
|---|---|---|
| C1 | Volume **−21 LUFS** (o padrão das plataformas é −14) | normalizar o mix para −14 LUFS e pico de −1 dBTP |
| C2 | Selva silenciosa | camada de ambiente: insetos, pássaros, chuva fina, rio |
| C3 | Ações sem som | foley sintetizado: passos, pá cavando, galhos quebrando, queda na armadilha, tiro com supressor audível |
| C4 | Trilha monótona | trilha por "momento" (tensão, ação, calma, épico) com transições |

### D. Processo e ferramentas
| # | problema | proposta |
|---|---|---|
| D1 | Os bugs só aparecem depois do render completo | `npm run qa -- <id>`: mosaico de quadros, detecção de quadro preto/uniforme, câmera dentro de geometria, LUFS, duração |
| D2 | Testar uma cena exige renderizar tudo | preview de uma cena só (`--beat N`) e miniaturas por beat no estúdio |
| D3 | Câmeras escritas à mão, número por número | macros: `closeup(alvo)`, `pov(alvo, olhaPara)`, `wide(lugar)`, `follow(alvo)`, com enquadramento automático pela altura do personagem |
| D4 | Câmera entra em árvores e modelos | raycast da câmera até o alvo: se houver obstáculo, aproxima, sobe ou contorna |
| D5 | Arquivo de episódio gigante (500+ linhas) | dividir em cenário (mapa, atores) + roteiro (beats) + direção (câmeras); beats reutilizáveis |

### E. Animação, combate e interação (pontos do Carlos)
| # | problema | proposta |
|---|---|---|
| E1 | A arma não se mexe e o tiro sai **na diagonal** do cano | mira de verdade: tronco, braços e arma giram para o alvo; o projétil sai do cano **na direção do cano**; coice que mexe a arma |
| E2 | Eles "metralham o nada" e o alvo leva muitos tiros para cair | **tiro e morte ligados**: cada disparo é um evento com alvo; a bala viaja e acerta; o alvo cai com 1 tiro (às vezes 2 ou 3); nada de rajada aleatória |
| E3 | Quem é atingido só tomba | reação ao impacto: tranco na direção do tiro, solta a arma, mortes variadas (de costas, de joelhos, de lado), poeira ou sangue discreto |
| E4 | Animações pobres em geral (soldados, portugueses, animais) | biblioteca de animações por tipo: andar, correr, patrulhar, olhar em volta, susto, mirar, **recarregar o arcabuz** (lento!), morrer; portugueses passam a usar o mesmo esqueleto articulado (hoje são rígidos) |
| E5 | Arma fora da mão: no meio do corpo, atravessando o corpo, ou na frente em vez das costas | arma **presa à mão** em todas as poses (mão de apoio no guarda-mão); quando não está em uso, **pendurada nas costas pela bandoleira**, sem atravessar o corpo |
| E6 | Mãos sem animação | mãos articuladas: segurar arma, binóculo e pá; sinais táticos de mão (parar, avançar, abaixar) |
| E7 | Cavar o buraco (armadilha, fogueira) só **deformou o chão**, enquanto a explosão abriu cratera | sistema único de **buracos no terreno**: cova com paredes de terra e fundo real, usado por armadilhas, fogueira e crateras; terra saindo enquanto cavam |
| E8 | Pouca interação com o ambiente | pés firmes no chão (sem deslizar), corpo deitado seguindo o terreno, mato balançando quando alguém passa, poeira dos passos e respingo na água |

## 2. Plano em fases

### Fase 1 — Base do motor (itens A, B, C, D1–D4, E)
Correções no motor e no pipeline; viram padrão para todo episódio novo.

### Fase 2 — Refatoração
- Estrutura em pacotes: `engine/` (3D), `pipeline/` (voz, áudio, render, QA), `studio/` (app), `episodes/`.
- Episódio dividido em cenário, roteiro e direção (D5) + macros de câmera (D3).
- Testes: schema, agendas, timeline, macros de câmera e um "smoke render" de 1 quadro por beat.
- README e CLAUDE.md atualizados.

### Fase 3 — Estúdio (UI para o Carlos)
App web local (`npm run studio`), com uma página por vídeo:
- status das etapas (roteiro → voz → áudio → render → QA → publicado), com botões e progresso ao vivo;
- player do MP4, mosaico de QA e miniaturas por cena;
- **pacote de publicação** em `publicacoes/<id>/`: `video.mp4`, `capa.png`, `metadata.json` (título, descrição, comentário fixado, hashtags), cada um com botão "copiar";
- geração da capa pelo motor (como o `npm run brand`), escolhendo o quadro;
- sugestão de título, descrição, comentário fixado e hashtags.

### Execução com subagentes
Cada frente roda em paralelo, em branch e worktree próprias, e vira um PR. As frentes foram separadas para não mexer nos mesmos arquivos:

| frente | itens | arquivos principais | depende de |
|---|---|---|---|
| 1. Esqueleto e animação | E4, E5, E6, E8 (pés/corpo no terreno) | `rig.ts` → `engine/anim/*`, `Squad.ts`, `Army.ts`, `Fauna.ts` | — |
| 2. Câmera | A1–A6, B1, D3, D4 | `Engine.ts` (câmera), novo `engine/camera/*`, `post.ts` (exposição) | — |
| 3. Terreno e buracos | E7, E8 (mato/poeira/água) | `World.ts`, `Props.ts`, `Impacts.ts` | — |
| 4. HUD e marca | B2–B5 | `Hud.ts`, `brand.ts` | — |
| 5. Áudio | C1–C4 | `src/audio/*`, `scripts/audio.ts` | — |
| 6. QA e preview | D1, D2 | `scripts/qa.ts`, `render.ts` | — |
| 7. Combate | E1, E2, E3 | `actions.ts` (agenda de tiros/mortes), `Tracers`, `Squad`/`Army` | **frente 1** (precisa do esqueleto e das mãos) |

As frentes 1 a 6 rodam juntas. A 7 começa quando a 1 for aceita. Cada PR traz quadros de antes e depois gerados pelo QA.

Depois disso: a refatoração (Fase 2) num único fluxo, porque mexe em tudo, e por fim o estúdio (Fase 3).

## 3. Decisões (tomadas em 2026-11-29)
- **Hashtags:** lista curada do nicho em arquivo versionado (`studio/hashtags.json`, por tema e plataforma) + a IA escolhe as melhores para cada vídeo. Sem chave de API do YouTube/TikTok.
- **Título, descrição e comentário fixado:** gerados pela **Claude API** a partir do roteiro do episódio, 3 opções de cada, que o Carlos escolhe e edita. Chave `ANTHROPIC_API_KEY` no `.env` (nunca versionada); sem chave, o estúdio cai para modelos de texto.
- **Estúdio:** roda no PC (onde estão a GPU e o render) e abre também **no celular pela mesma rede Wi-Fi**, para copiar textos e baixar o MP4 na hora de postar. Sem acesso pela internet; o endereço da rede local é mostrado ao iniciar.
