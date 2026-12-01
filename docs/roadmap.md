# Roadmap

## Feito

- **Arquivo #001** — 5 guerreiros de selva vs 200 portugueses, 30 dias (publicado).
- **Arquivo #002** — 6 operadores do Bope vs 120 piratas, 7 dias (publicado).
- **Fase 1 (base do motor):** câmera com macros, POV e desvio de obstáculos; QA automático; HUD de 2 camadas e marca do canal;
  áudio a −14 LUFS com ambiente, foley e trilha; esqueleto articulado com IK; buracos no terreno; combate tiro a tiro;
  ilha, forte, galeão e botes; piratas e operadores; pistola, sabre e carga explosiva.
- **Fase 2 (organização):** um episódio por pasta (`historias/`, `laboratorio/`), catálogo gerado do código,
  guias, comando `novo` e `pacote`.

- **Fase 3, estúdio v1** (`npm run studio`): episódios com capa e etapas, página do episódio (player, capa, botões do pipeline
  com log ao vivo, textos com "copiar", QA, roteiro, marcar publicado), ideias (guardar, status, virar episódio); abre no celular.
- Narrador: voz sintética 15% mais rápida (a voz do Carlos foi testada e descartada).

## Próximo

### Estúdio v2
- Títulos, descrição e comentário fixado sugeridos pela Claude API (3 opções; chave `ANTHROPIC_API_KEY` no `.env`, nunca versionada;
  sem chave, modelos de texto); hashtags de uma lista curada (`studio/hashtags.json`) + escolha da IA.
- Escolher o quadro da capa pelo estúdio; miniaturas por cena.
- Biblioteca de todos os episódios (o "Netflix" do canal).

### Formato curto de comédia (30–60 s)
- Narrador mais solto, cortes rápidos, piada final; variações de uma mesma cena (ex.: 100 homens vs 1 urso).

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
