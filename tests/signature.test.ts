import { expect, it } from 'vitest';

import { detourer } from '../src/app/signature-image';

function image(papier: number, encre: number) {
  const width = 40,
    height = 20;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const [x, y] = [i % width, Math.floor(i / width)];
    const v = x >= 10 && x < 30 && y >= 8 && y < 12 ? encre : papier + ((x + y) % 5);
    data.set([v, v, v, 255], i * 4);
  }

  return { data, width, height };
}

it.each([250, 170])('retire un papier de teinte %i et cadre sur l’encre', (papier) => {
  const p = image(papier, 20);
  expect(detourer(p)).toEqual({ x: 10, y: 8, w: 20, h: 4 });
  expect(p.data[3]).toBe(0);
  expect(p.data[(9 * 40 + 15) * 4 + 3]).toBe(255);
});

it('signale une image vide', () => {
  expect(detourer(image(250, 250))).toBeNull();
});

it('recadre sans la modifier une image déjà détourée', () => {
  const p = image(250, 20);
  for (let i = 0; i < p.data.length; i += 4) if (p.data[i] > 20) p.data[i + 3] = 0;
  const avant = p.data.slice();
  expect(detourer(p)).toEqual({ x: 10, y: 8, w: 20, h: 4 });
  expect(p.data).toEqual(avant);
});
