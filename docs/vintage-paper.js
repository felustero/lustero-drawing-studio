export const paperTones = {
  cream: { label: 'Creme', color: [248, 234, 205] },
  antique: { label: 'Envelhecido', color: [231, 208, 165] },
  sepia: { label: 'Sépia', color: [210, 175, 126] }
};

export const paperDefaults = { enabled: false, tone: 'cream', grain: 26, inExport: false };
export const paperTileSize = 96;

export function validPaperFinish(value) {
  return value && Object.hasOwn(paperTones, value.tone) &&
    Number.isInteger(value.grain) && value.grain >= 0 && value.grain <= 100 &&
    typeof value.enabled === 'boolean' && typeof value.inExport === 'boolean';
}

export function paperTile(finish) {
  const tile = document.createElement('canvas');
  tile.width = tile.height = paperTileSize;
  const ctx = tile.getContext('2d');
  const pixels = ctx.createImageData(tile.width, tile.height);
  const [r, g, b] = paperTones[finish.tone].color;
  let seed = 150517;
  for (let y = 0; y < tile.height; y++) {
    for (let x = 0; x < tile.width; x++) {
      seed = Math.imul(seed, 1664525) + 1013904223 >>> 0;
      const fiber = Math.sin(2 * Math.PI * (x + 3 * y) / 24);
      const delta = finish.grain / 100 * (21 * (seed / 4294967296 - .5) + 3.5 * fiber);
      const index = (y * tile.width + x) * 4;
      pixels.data[index] = r + delta;
      pixels.data[index + 1] = g + delta;
      pixels.data[index + 2] = b + delta;
      pixels.data[index + 3] = 255;
    }
  }
  ctx.putImageData(pixels, 0, 0);
  return tile;
}
