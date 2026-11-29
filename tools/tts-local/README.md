# TTS local (Chatterbox Multilingual)

Voz de IA rodando na sua GPU, sem custo por uso. Modelo: [Chatterbox](https://github.com/resemble-ai/chatterbox) (licença MIT, uso comercial liberado).
O modelo marca o áudio com uma marca d'água inaudível (Perth), como manda o projeto original.

## Instalar (uma vez, ~6 GB)

```powershell
cd tools/tts-local
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install chatterbox-tts "setuptools<81"
.\.venv\Scripts\python.exe -m pip install --force-reinstall --no-deps torch==2.6.0 torchaudio==2.6.0 --index-url https://download.pytorch.org/whl/cu124
```

O segundo `pip` troca o PyTorch de CPU pelo de GPU (NVIDIA). O `setuptools<81` é necessário para a marca d'água (`perth`) carregar.

## Usar num episódio

```ts
audio: {
  provider: 'local',               // narrador local
  voice: 'narrador',
  ref: 'vozes/narrador.wav',       // ~10 s de fala limpa que a voz vai imitar (opcional)
  cast: {
    baiano: { provider: 'local', voice: 'baiano', ref: 'vozes/baiano.wav' },
    rafaela: { provider: 'edge', voice: 'pt-BR-FranciscaNeural' },  // dá para misturar
  },
},
```

O `mood` do beat controla a emoção (`exaggeration`): calmo 0.35, tenso 0.55, urgente 0.8, sussurro 0.3, épico 0.65.

**Sem `ref`, todos os personagens saem com a mesma voz padrão do modelo.** Para cada personagem ter a sua voz, grave ~10 s de áudio limpo (sem música, um só falante). Use apenas vozes de quem deu permissão.
