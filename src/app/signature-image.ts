export interface Pixels {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

const luminance = (d: Uint8ClampedArray, i: number) =>
  0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];

export interface Cadre {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Teinte courante parmi les pixels opaques, et leur nombre. */
function mesurerPapier(data: Uint8ClampedArray): { papier: number; opaques: number } {
  const histogramme = new Uint32Array(256);
  let opaques = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] <= 200) continue;
    histogramme[Math.round(luminance(data, i))]++;
    opaques++;
  }
  let papier = 255;
  for (let cumul = histogramme[papier]; cumul < opaques / 2; cumul += histogramme[papier]) papier--;

  return { papier, opaques };
}

function effacerPapier(data: Uint8ClampedArray, papier: number): void {
  const clair = papier * 0.82;
  const fonce = papier * 0.55;
  for (let i = 0; i < data.length; i += 4) {
    const encre = Math.min(1, Math.max(0, (clair - luminance(data, i)) / (clair - fonce)));
    data[i + 3] = Math.round(data[i + 3] * encre);
  }
}

function cadrer({ data, width, height }: Pixels): Cadre | null {
  let [x0, y0, x1, y1] = [width, height, -1, -1];
  for (let i = 0; i < width * height; i++) {
    if (data[i * 4 + 3] < 40) continue;
    const [x, y] = [i % width, Math.floor(i / width)];
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    y0 = Math.min(y0, y);
    y1 = Math.max(y1, y);
  }

  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/**
 * Rend le papier transparent et garde l'encre, sur place. Le papier d'une photo est souvent
 * gris : sa teinte est mesurée (valeur courante parmi les pixels clairs) plutôt que supposée blanche.
 * Renvoie le cadre qui contient l'encre, ou null si l'image est vide.
 */
export function detourer(pixels: Pixels): Cadre | null {
  const { papier, opaques } = mesurerPapier(pixels.data);
  // Une image déjà détourée (surtout transparente) est seulement recadrée.
  if (opaques > (pixels.width * pixels.height) / 2) effacerPapier(pixels.data, papier);

  return cadrer(pixels);
}
