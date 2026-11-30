# PSX Shorts — regras para agentes

Motor de vídeos curtos 3D estilo PSX do canal Cenário Impossível. Este repositório é o motor para **muitas histórias**:
a cada episódio o motor ganha recursos genéricos e reutilizáveis.

## Antes de mexer

1. Leia [docs/CATALOGO.md](docs/CATALOGO.md): entidades, ordens, poses, âncoras, câmeras e sons que **já existem**. Não duplique.
2. Para fazer ou alterar um episódio, siga [docs/COMO-FAZER-EPISODIO.md](docs/COMO-FAZER-EPISODIO.md) (regras de direção e armadilhas conhecidas).
3. Como o motor funciona por dentro: [docs/motor.md](docs/motor.md).

## Organização

- `historias/<id>/`: um episódio por pasta (`roteiro.md`, `episodio.ts`, `capa.ts`, `publicacao.md`). Saída em `out/<id>/`.
- `laboratorio/<id>/`: episódios de teste do motor. Recurso novo → teste aqui antes de usar numa história.
- `src/engine/`: só código genérico. Nada de história específica no motor (nomes, posições, falas ficam no episódio).
- Campo, ordem, pose ou âncora nova: documente com `/** */` e rode `npm run catalogo` (o teste falha se o catálogo ficar velho).

## Antes de entregar

- `npm run typecheck`, `npm test` e `npm run qa -- <id>` com 0 erros; olhe o `contact.png` de verdade.
- Mudou o motor: confira os episódios afetados (QA de `laboratorio/` e das histórias).
- Commit só com pedido do dono; nunca versionar `vozes/` (vozes de terceiros) nem `.env`.

## Direção (resumo; detalhes no guia)

- A câmera mostra de perto o que a narração cita; personagens fazem as ações narradas.
- Duração: o tempo que precisar para ficar claro. Falas com respiro.
- Personagens caricatos com olhos; cenários fiéis; efeitos abaixo da voz; legenda sem caixa.
- Marcas/instituições reais: nome pode; brasão e insígnia oficial não.

## Vozes

- Narrador padrão (episódios novos): TTS local (Chatterbox, `tools/tts-local`) com a voz do Carlos, `ref: 'vozes-proprias/narrador-carlos.wav'`,
  `exaggeration: 0.5`, `fx: { pitch: -1.5, warmth: 4, tempo: 1.15 }` (um pouco mais grave, 15% mais rápido). `vozes-proprias/` fica fora do git.
- Também disponíveis (consentidas): `vozes-proprias/narradora-esposa.wav` (esposa do Carlos). Os #001 e #002 usam a sintética `vozes-sinteticas/narrador-B-william.wav`.
- **Nunca** clonar vozes de pessoas reais sem autorização. Só referências sintéticas ou gravações consentidas.
