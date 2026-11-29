/**
 * Estatísticas de um quadro (puro, sem DOM): usado pela página no QA e testado no vitest.
 */

export interface FrameStats {
  /** Luminância média 0..1. */
  mean: number;
  /** Desvio padrão da luminância 0..1 (baixo = imagem "chapada", sem detalhe). */
  std: number;
  /** Detalhe: média de |Δluminância| entre pixels vizinhos (baixo = blocos chapados, sem bordas). */
  detail: number;
}

export interface Region {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Região central usada no QA: ignora bordas (máscaras de binóculo/luneta) e a faixa da legenda. */
export const CENTER: Region = { x0: 0.2, y0: 0.25, x1: 0.8, y1: 0.7 };

/** Luminância (Rec. 709) de um buffer RGBA, opcionalmente só numa região (frações 0..1). */
export function lumaStats(data: ArrayLike<number>, w: number, h: number, region: Region = { x0: 0, y0: 0, x1: 1, y1: 1 }): FrameStats {
  const xa = Math.floor(region.x0 * w);
  const xb = Math.max(xa + 1, Math.ceil(region.x1 * w));
  const ya = Math.floor(region.y0 * h);
  const yb = Math.max(ya + 1, Math.ceil(region.y1 * h));
  let sum = 0;
  let sum2 = 0;
  let n = 0;
  let grad = 0;
  let gn = 0;
  const L = (x: number, y: number) => {
    const i = (y * w + x) * 4;
    return (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255;
  };
  for (let y = ya; y < yb; y++) {
    for (let x = xa; x < xb; x++) {
      const l = L(x, y);
      sum += l;
      sum2 += l * l;
      n++;
      if (x + 1 < xb && y + 1 < yb) {
        grad += Math.abs(L(x + 1, y) - l) + Math.abs(L(x, y + 1) - l);
        gn++;
      }
    }
  }
  const mean = sum / n;
  const std = Math.sqrt(Math.max(0, sum2 / n - mean * mean));
  return { mean, std, detail: gn ? grad / gn : 0 };
}

export type Severity = 'error' | 'warning';

export interface FrameIssue {
  severity: Severity;
  code: 'black' | 'dark' | 'uniform' | 'flat';
  message: string;
}

export interface FrameThresholds {
  /** Média abaixo disso = quase preto (erro). */
  black: number;
  /** Média abaixo disso = escuro demais para ler (aviso). */
  dark: number;
  /** Desvio abaixo disso = quadro uniforme (erro). */
  uniform: number;
  /** Desvio abaixo disso = pouco detalhe (aviso). */
  flat: number;
}

export const DEFAULT_THRESHOLDS: FrameThresholds = { black: 0.04, dark: 0.1, uniform: 0.02, flat: 0.04 };

/** Classifica um quadro: quase preto / escuro / uniforme / chapado. */
export function classifyFrame(s: FrameStats, th: FrameThresholds = DEFAULT_THRESHOLDS): FrameIssue[] {
  const out: FrameIssue[] = [];
  const m = s.mean.toFixed(3);
  const d = s.std.toFixed(3);
  if (s.mean < th.black) out.push({ severity: 'error', code: 'black', message: `quadro quase preto (luminância ${m})` });
  else if (s.mean < th.dark) out.push({ severity: 'warning', code: 'dark', message: `quadro escuro (luminância ${m})` });
  // Um quadro preto já é "uniforme"; só avisa uniformidade quando há luz.
  if (s.mean >= th.black) {
    if (s.std < th.uniform) out.push({ severity: 'error', code: 'uniform', message: `quadro uniforme, sem detalhe (desvio ${d})` });
    else if (s.std < th.flat) out.push({ severity: 'warning', code: 'flat', message: `pouco contraste (desvio ${d})` });
  }
  return out;
}
