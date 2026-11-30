# PSX Shorts — motor do canal Cenário Impossível

Motor de vídeos curtos (9:16) em 3D com visual de PlayStation 1. Cada vídeo é um **episódio**: uma pasta com roteiro,
dados de cena, capa e textos de publicação. O motor é o mesmo para todas as histórias; ele cresce a cada episódio.

## Onde está cada coisa

```
historias/<id>/        um episódio: roteiro.md, episodio.ts, capa.ts, publicacao.md, estado.json (publicado?)
laboratorio/<id>/      episódios de teste do motor (poses, terreno, combate, ilha, personagens)
series/                bíblias de séries (ex.: Portal)
src/engine/            o motor 3D (genérico: não sabe de nenhuma história)
  anim/  camera/  entities/  env/  fx/  psx/
src/audio/             síntese de efeitos, foley, ambiente, trilha, loudness
src/episodes/          formato do episódio (schema.ts) e o carregador
src/qa/                diagnósticos usados pelo `npm run qa`
scripts/               pipeline: voz, áudio, render, QA, capa, catálogo, pacote, estúdio (studio.ts)
studio/                interface do estúdio (HTML/CSS/JS, sem framework)
ideias.json            ideias de vídeos (o estúdio lê e grava)
tools/tts-local/       voz local (Chatterbox)
docs/                  guias (abaixo)
out/<id>/              saída de cada episódio: video.mp4, capa.png, publicacao.md, qa/
```

## Documentação

| arquivo | para quê |
|---|---|
| [docs/COMO-FAZER-EPISODIO.md](docs/COMO-FAZER-EPISODIO.md) | passo a passo, regras de direção e armadilhas conhecidas |
| [docs/CATALOGO.md](docs/CATALOGO.md) | tudo o que o motor sabe fazer (gerado do código) |
| [docs/motor.md](docs/motor.md) | como cada parte do motor funciona, com exemplos |
| [docs/roadmap.md](docs/roadmap.md) | o que já foi feito e o que vem |
| [docs/canal.md](docs/canal.md) | canal, identidade visual e boas práticas de postagem |

## Comandos

```powershell
npm install
npm run studio                  # estúdio: episódios, ideias, botões do pipeline (abre no celular pela rede Wi-Fi)
npm run dev                     # player de desenvolvimento em http://localhost:5173
npm run novo -- <id>            # cria historias/<id>/ com os modelos
npm run make -- <id>            # voz → áudio → MP4
npm run qa -- <id>              # mosaico + problemas, antes do render
npm run pacote -- <id>          # out/<id>/ pronto para postar
npm run brand -- capa-<id>      # capa (e avatar, logo, banner sem argumento)
npm run catalogo                # atualiza docs/CATALOGO.md
npm run typecheck ; npm test
```
