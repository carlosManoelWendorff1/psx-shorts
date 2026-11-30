# Roadmap

## Feito

- **Arquivo #001** — 5 guerreiros de selva vs 200 portugueses, 30 dias (publicado).
- **Arquivo #002** — 6 operadores do Bope vs 120 piratas, 7 dias (publicado).
- **Fase 1 (base do motor):** câmera com macros, POV e desvio de obstáculos; QA automático; HUD de 2 camadas e marca do canal;
  áudio a −14 LUFS com ambiente, foley e trilha; esqueleto articulado com IK; buracos no terreno; combate tiro a tiro;
  ilha, forte, galeão e botes; piratas e operadores; pistola, sabre e carga explosiva.
- **Fase 2 (organização):** um episódio por pasta (`historias/`, `laboratorio/`), catálogo gerado do código,
  guias, comando `novo` e `pacote`.

## Próximo

### Fase 3 — Estúdio (UI para o Carlos)
App web local (`npm run studio`), uma página por vídeo, aberto também no celular pela rede Wi-Fi:
- status das etapas (roteiro → voz → áudio → render → QA → publicado), com botões e progresso ao vivo;
- player, mosaico de QA e miniaturas por cena;
- pacote de publicação (`out/<id>/`) com botão "copiar" em cada texto;
- títulos, descrição e comentário fixado sugeridos pela Claude API (3 opções; chave `ANTHROPIC_API_KEY` no `.env`, nunca versionada;
  sem chave, modelos de texto); hashtags de uma lista curada (`studio/hashtags.json`) + escolha da IA.
- depois: biblioteca de todos os episódios (o "Netflix" do canal).

### Motor (vêm das histórias)
- Soldados que se abrigam e recuam em escalões (hoje: avanço em linha reta).
- Pistola e sabre também nas mortes/quedas (soltar o objeto de mão).
- Clarão do fuzil menor em close (hoje é um cubo).
- Fumaça mais densa sem atrapalhar a câmera; casco que se parte na explosão.
- Série Portal: alquimistas, custo entrópico (área que apodrece/congela/vira cinza), escudo alquímico, drone com visão térmica, golem de cinza.

## Decisões

- Hashtags: lista curada versionada + IA escolhe. Sem API do YouTube/TikTok.
- Estúdio roda no PC (GPU e render) e abre no celular pela rede local; sem acesso pela internet.
- Execução direto na sessão principal (sem frotas de subagentes: custo de tokens).
