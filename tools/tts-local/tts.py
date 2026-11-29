"""
TTS local com Chatterbox Multilingual (licença MIT, uso comercial liberado).

Uso:  python tts.py jobs.json
jobs.json = [{ "text", "out" (.wav), "lang"="pt", "ref"=wav de referência (opcional),
               "exaggeration"=0.5, "cfg"=0.5, "temperature"=0.8, "seed"=0 }]

Carrega o modelo uma vez e gera todas as falas em sequência (GPU se houver).
"""
import json
import sys

import torch
import torchaudio as ta
from chatterbox.mtl_tts import ChatterboxMultilingualTTS


def main() -> None:
    jobs = json.load(open(sys.argv[1], encoding="utf-8"))
    device = "cuda" if torch.cuda.is_available() else "cpu"
    print(f"carregando modelo ({device})...", flush=True)
    model = ChatterboxMultilingualTTS.from_pretrained(device=device)
    for i, j in enumerate(jobs, 1):
        torch.manual_seed(int(j.get("seed", 0)))
        kw = dict(
            language_id=j.get("lang", "pt"),
            exaggeration=float(j.get("exaggeration", 0.5)),
            cfg_weight=float(j.get("cfg", 0.5)),
            temperature=float(j.get("temperature", 0.8)),
        )
        if j.get("ref"):
            kw["audio_prompt_path"] = j["ref"]
        wav = model.generate(j["text"], **kw)
        ta.save(j["out"], wav, model.sr)
        print(f"[{i}/{len(jobs)}] {j['out']}", flush=True)


if __name__ == "__main__":
    main()
