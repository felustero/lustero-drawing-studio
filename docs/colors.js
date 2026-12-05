export const palettes = {
  Lustero: ['#121014', '#8D267A', '#F5E4C6', '#BE757A', '#71816A', '#646075', '#FFFFFF', '#43243F'],
  Pastéis: ['#F1BBC4', '#F8CFAC', '#F4E3A3', '#B7DBBB', '#A7D9E6', '#BEB1ED', '#E5C2DE', '#F9F2E8'],
  Vibrantes: ['#E12B48', '#FA7625', '#FFD400', '#25BF6B', '#14C5DE', '#4256F8', '#982BEC', '#F82CB9'],
  'Tons de pele': ['#F9DBCA', '#EFC0A0', '#DCA784', '#BB805D', '#9C6246', '#774730', '#583325', '#381F19'],
  Sépia: ['#F2E1BC', '#DFC69B', '#C5A474', '#A78154', '#836345', '#60452F', '#403022', '#241A12'],
  Monocromática: ['#FCFCFC', '#E0E0E0', '#B9B9B9', '#979797', '#727272', '#515151', '#303030', '#111111'],
  'Cinema vintage': ['#E9CFAB', '#D3AD70', '#AC5D54', '#7B363F', '#4B6C68', '#3F5158', '#444050', '#231F25'],
  Technicolor: ['#FBDE97', '#F4B035', '#E96B39', '#C83441', '#AD438C', '#5354AB', '#23888A', '#41734D'],
  'Silent Cartoon': ['#161313', '#45403A', '#70675D', '#ACA08D', '#D8C9B0', '#F9ECD4'],
  'Sepia Ink': ['#2D1813', '#503025', '#824F37', '#BA885E', '#DFC4A0', '#F5E0BC'],
  'Vintage Technicolor': ['#F3C46D', '#DF7857', '#A8363C', '#723F64', '#277D83', '#48633F', '#F9E5BC'],
  'Retro Portrait': ['#321E28', '#725255', '#9E5F50', '#C88467', '#EFB998', '#F9DFC2', '#647879'],
  'Classic Monochrome': ['#121014', '#38363B', '#585459', '#857D80', '#B6AFAC', '#E9E2D7', '#FFF9EF'],
  'Antique Paper': ['#4D3B29', '#826443', '#AF865A', '#C9AB7D', '#E5CD9F', '#F5E4C6'],
  'Muted Cartoon': ['#332B3A', '#616B63', '#8F9D83', '#B96C62', '#C29174', '#D4BF9F', '#EEE2C7'],
  'Vintage Poster': ['#2B2523', '#782D31', '#BC4C3B', '#DC9D47', '#6A7B51', '#3A6672', '#F6E1B8']
};

const bound = (number, max) => Math.max(0, Math.min(max, Number(number) || 0));
export const colorValid = (color) => typeof color === 'string' && /^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(color);
const hexByte = (value) => Math.round(bound(value, 255)).toString(16).padStart(2, '0');

export function rgba(color) {
  return [1, 3, 5, 7].map((offset) => Number.parseInt(color.slice(offset, offset + 2), 16) || (offset === 7 && color.length === 7 ? 255 : 0));
}

export function hexColor(red, green, blue, alpha = 255) {
  return '#' + [red, green, blue, ...(alpha < 255 ? [alpha] : [])].map(hexByte).join('');
}

export function rgbToHsv(red, green, blue, lastHue = 0) {
  const [r, g, b] = [red, green, blue].map((value) => value / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const difference = max - min;
  let h = lastHue;
  if (difference) {
    if (max === r) h = 60 * ((g - b) / difference);
    else if (max === g) h = 60 * (2 + (b - r) / difference);
    else h = 60 * (4 + (r - g) / difference);
  }
  return [(h + 360) % 360, max ? difference / max * 100 : 0, max * 100];
}

export function hsvToRgb(h, s, v) {
  const hue = ((h % 360) + 360) % 360;
  const saturation = bound(s, 100) / 100;
  const value = bound(v, 100) / 100;
  const c = value * saturation;
  const x = c * (1 - Math.abs((hue / 60) % 2 - 1));
  const m = value - c;
  const sector = [[c, x, 0], [x, c, 0], [0, c, x], [0, x, c], [x, 0, c], [c, 0, x]][Math.floor(hue / 60)];
  return sector.map((channel) => (channel + m) * 255);
}

export function validatePalettes(data) {
  if (!data || data.format !== 'lustero-palettes' || data.version !== 1 || !Array.isArray(data.palettes)
      || !data.palettes.length || data.palettes.length > 20) throw new Error('Arquivo de paleta inválido.');
  return data.palettes.map((entry) => {
    if (!entry || typeof entry.name !== 'string' || !entry.name.trim() || entry.name.length > 32
        || !Array.isArray(entry.colors) || !entry.colors.length || entry.colors.length > 24 || !entry.colors.every(colorValid)) {
      throw new Error('O arquivo contém uma cor ou paleta inválida.');
    }
    return { name: entry.name.trim(), colors: entry.colors.map((color) => color.toLowerCase()) };
  });
}
