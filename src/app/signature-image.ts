export interface Pixels {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

const luminance = (d: Uint8ClampedArray, i: number) =>
  0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];

/**
 * Rend le papier transparent et garde l'encre, sur place. Le papier d'une photo est souvent
 * gris : sa teinte est mesurée (valeur courante parmi les pixels clairs) plutôt que supposée blanche.
 * Renvoie le cadre qui contient l'encre, ou null si l'image est vide.
 */
export function detourer({
  data,
  width,
  height,
}: Pixels): { x: number; y: number; w: number; h: number } | null {
  const histogramme = new Uint32Array(256);
  let opaques = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] > 200) {
      histogramme[Math.round(luminance(data, i))]++;
      opaques++;
    }
  }
  // Une image déjà détourée (surtout transparente) est seulement recadrée.
  if (opaques > (width * height) / 2) {
    let papier = 255;
    for (let cumul = 0; papier > 0; papier--) {
      cumul += histogramme[papier];
      if (cumul >= opaques / 2) break;
    }
    const clair = papier * 0.82;
    const fonce = papier * 0.55;
    for (let i = 0; i < data.length; i += 4) {
      const encre = Math.min(1, Math.max(0, (clair - luminance(data, i)) / (clair - fonce)));
      data[i + 3] = Math.round(data[i + 3] * encre);
    }
  }
  let [x0, y0, x1, y1] = [width, height, -1, -1];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] < 40) continue;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
  }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}
