const side = 64;
const dataLength = side * side;
const pixels = new Map();

export function validMask(value) {
  return typeof value === 'string' && value.length === 5464 && /^[A-Za-z0-9+/]+==$/.test(value);
}

export function maskPixels(encoded) {
  if (!encoded) return null;
  if (pixels.has(encoded)) return pixels.get(encoded);
  if (!validMask(encoded)) return null;
  const bytes = Uint8Array.from(atob(encoded), (char) => char.charCodeAt(0));
  if (pixels.size >= 32) pixels.delete(pixels.keys().next().value);
  pixels.set(encoded, bytes);
  return bytes;
}

export function sampleMask(mask, x, y) {
  return mask[Math.min(side - 1, Math.max(0, Math.floor(y * side))) * side +
    Math.min(side - 1, Math.max(0, Math.floor(x * side)))] / 255;
}

export async function maskFromPng(file, type) {
  if (file.type !== 'image/png' && !/\.png$/i.test(file.name)) throw new Error('Escolha uma imagem PNG.');
  if (!file.size || file.size > 4_000_000) throw new Error('Use uma imagem PNG de até 4 MB.');
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = () => reject(new Error('A imagem PNG não pôde ser aberta.'));
      image.src = url;
    });
    if (image.width * image.height > 16_000_000) throw new Error('Use uma imagem de até 16 megapixels.');
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = side;
    const ctx = canvas.getContext('2d');
    const scale = side / Math.max(image.width, image.height);
    const width = type === 'paper' ? side : image.width * scale;
    const height = type === 'paper' ? side : image.height * scale;
    const x = Math.floor((side - width) / 2);
    const y = Math.floor((side - height) / 2);
    ctx.drawImage(image, x, y, width, height);
    const { data } = ctx.getImageData(0, 0, side, side);
    const hasSourceAlpha = Array.from({ length: Math.max(1, Math.floor(height) - 2) }, (_, row) => row + y + 1).some((row) => {
      for (let column = x + 1; column < x + width - 1; column++) if (data[(row * side + column) * 4 + 3] < 250) return true;
      return false;
    });
    let output = '';
    let hasInk = false;
    for (let index = 0; index < dataLength; index++) {
      const i = index * 4;
      const luma = .2126 * data[i] + .7152 * data[i + 1] + .0722 * data[i + 2];
      const value = Math.round(hasSourceAlpha && type !== 'paper' ? data[i + 3] : (255 - luma) * data[i + 3] / 255);
      output += String.fromCharCode(value);
      hasInk ||= value > 15;
    }
    if (!hasInk) throw new Error('A imagem não contém uma área de tinta.');
    return btoa(output);
  } finally { URL.revokeObjectURL(url); }
}
