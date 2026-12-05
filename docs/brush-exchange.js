import { canUseDynamicInk, cleanInk } from './dynamic-ink.js';
import { brushFields, presets, tipNames } from './brushes.js';
import { collectionCategories } from './brush-collection.js';
import { materialNames } from './materials.js';
import { validMask } from './masks.js';
import { patternDefaults, patternFields, patternNames } from './patterns.js';
import { canvasBlob, download } from './projects.js';

const format = 'lustero-brush';
const version = 1;
const qrPrefix = 'LUSTBRUSH1:';
const maxRecordBytes = 23_000;
const limitAssets = 48;
const pending = new Map();
const enc = new TextEncoder();
const dec = new TextDecoder('utf-8', { fatal: true });
const ibisMatches = {
  '720288ad2b7e01bd5e90c19c5eff1591afa8d162f70fc32d735be07da2cf16ce': 'kawaiiDry',
  'f09a2916238e80f23de6121a36bbfac53cf5c75626f0c847d34b1975555f388d': 'bloodDark',
  'dc09c21b4ae0a97af9d261412a8b309e0fa8c10f04bc6bfc12df635d5d405fe1': 'bloodGrain',
  'b2f9eff496aa9e1e6a91080a4049ba602793c94313f5034ec22e85f3a95e0ffc': 'kawaiiOrganic',
  'a3162cba1d8f7fea3b0d30e3cb0d8ec0853241913aa1506f0c048cc796c7b37d': 'kawaiiSoft',
  '8125418adde03dbaee859ccca67fbc115f70a39c51f7da53720bed8db703f683': 'metalLiquid',
  'e81538f21c0513211f85127a2498bbd0a14c404cf97216f2824abead23119ec1': 'watercolorGrain',
  'bb9a4da7e851ab63aa5d6eb157d6515ffe412dd6ae25e0ae41a408d55050ee5e': 'dripSpray',
  'f6f4b886fd6c97e2e8c96259fd246a19b628509206bf2a8a31ea348c3a5e3358': 'fire01',
  '1e1ab0fe7365236d60fabc8ba78c3c94b1d1b4196069d3af712c8e098b51c1e1': 'fire02',
  '6b133fba471f1e6ff07959a0cb478b5bf569faf727d7e0eb97aa00e062079fd6': 'fire03',
  '9a9ce753bd62e52ab6ae31a7f7ba4961e6ced5683781169cec37eb76752d863e': 'crack',
  'dae79fe53b78c6a7558684ca1870fd91d2dd90722cec472f5c7f1a0075b09856': 'starAlternating',
  '14a5fccd95f78085f7fc48f45d6e8a1f9e5b60af3775d3500d1559a2b9a54010': 'starOutline'
};

function library(filename, global) {
  if (!pending.has(filename)) pending.set(filename, new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = new URL(`./vendor/${filename}`, import.meta.url);
    script.onload = () => window[global] ? resolve(window[global]) : reject(new Error('Biblioteca de importação indisponível.'));
    script.onerror = () => reject(new Error('O leitor não pôde ser carregado.'));
    document.head.append(script);
  }).catch((error) => { pending.delete(filename); throw error; }));
  return pending.get(filename);
}

const zipLibrary = () => library('fflate.js', 'fflate');
const readerLibrary = () => library('jsqr.js', 'jsQR');
const encoderLibrary = () => library('qrcode.js', 'qrcode');

const metadata = [['author', 80], ['license', 80], ['description', 300]];
export const studioFields = [
  ['rotation', 'Rotação da ponta (°)', -180, 180], ['jitter', 'Jitter de ângulo (°)', 0, 180],
  ['sizeJitter', 'Jitter de tamanho (%)', 0, 100], ['pigment', 'Acúmulo de pigmento (%)', 0, 100],
  ['mix', 'Mistura com a cor secundária (%)', 0, 100], ['startTaper', 'Afinar início (%)', 0, 100],
  ['endTaper', 'Afinar fim (%)', 0, 100], ['particles', 'Densidade de partículas', 0, 100],
  ['alternate', 'Alternar escala (%)', 0, 100], ['lineWeight', 'Linha decorativa (%)', 10, 200]
];

export function cleanBrush(raw) {
  if (!raw || typeof raw.label !== 'string' || !raw.label.trim() || raw.label.length > 48 || !Object.hasOwn(tipNames, raw.tip)) {
    throw new Error('A ponta ou o nome do pincel é inválido.');
  }
  const categories = ['Esboço', 'Contorno', 'Pintura', 'Acabamento', ...collectionCategories];
  if (!categories.includes(raw.category)) throw new Error('A categoria do pincel é inválida.');
  const next = { label: raw.label.trim(), category: raw.category, tip: raw.tip };
  for (const [key, , min, max] of [...brushFields, ...studioFields, ['aspect', '', .13, 2], ['taper', '', 0, 1]]) {
    if (raw[key] === undefined && !brushFields.some(([keyName]) => keyName === key) && key !== 'aspect') continue;
    if (!Number.isFinite(raw[key]) || raw[key] < min || raw[key] > max) throw new Error('Parâmetro inválido: ' + key);
    next[key] = raw[key];
  }
  if (raw.renderVersion !== undefined) {
    if (![1, 2].includes(raw.renderVersion)) throw new Error('Versão de material incompatível.');
    next.renderVersion = raw.renderVersion;
  }
  for (const key of ['follows', 'smudge', 'erase', 'natural', 'double']) {
    if (raw[key] !== undefined) next[key] = raw[key] === true;
  }
  if (raw.material !== undefined) {
    if (!Object.hasOwn(materialNames, raw.material)) throw new Error('Material desconhecido.');
    next.material = raw.material;
  }
  if (raw.pattern !== undefined) {
    if (!Object.hasOwn(patternNames, raw.pattern) || raw.pattern === 'custom') throw new Error('Padrão de pincel desconhecido.');
    next.pattern = raw.pattern;
    if (raw.patternSettings) {
      next.patternSettings = {};
      for (const [key, , min, max] of patternFields) {
        const value = raw.patternSettings[key] ?? patternDefaults[key];
        if (!Number.isFinite(value) || value < min || value > max) throw new Error('Parâmetro de padrão inválido.');
        next.patternSettings[key] = value;
      }
    }
  }
  for (const key of ['customTip', 'altTip', 'paperTip']) {
    if (raw[key] === undefined) continue;
    if (!validMask(raw[key])) throw new Error('Uma máscara PNG do pincel é inválida.');
    next[key] = raw[key];
  }
  if (raw.dynamicInk !== undefined) {
    if (!canUseDynamicInk(next)) throw new Error('Esta ponta usa uma dinâmica própria e não aceita Dynamic Ink.');
    next.dynamicInk = cleanInk(raw.dynamicInk);
  }
  for (const [key, max] of metadata) {
    if (typeof raw[key] === 'string') next[key] = raw[key].trim().slice(0, max);
  }
  return next;
}

function record(brush) { return { format, version, brush: cleanBrush(brush) }; }

export function parseBrush(bytes) {
  if (bytes.length > maxRecordBytes) throw new Error('O arquivo de pincel é maior que o limite.');
  const item = JSON.parse(dec.decode(bytes));
  if (item?.format !== format || item.version !== version) throw new Error('Formato ou versão de pincel incompatível.');
  return cleanBrush(item.brush);
}

function data64(bytes) {
  return btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join('')).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

function decode64(text) {
  return Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (char) => char.charCodeAt(0));
}

async function interpret(code) {
  const bytes = Uint8Array.from(code.binaryData);
  if (code.data.startsWith(qrPrefix)) {
    const body = code.data.slice(qrPrefix.length);
    if (!/^[A-Za-z0-9_-]+$/.test(body) || body.length > 2300) return null;
    return { brush: parseBrush(decode64(body)), key: body, message: 'Lustero Brush Exchange' };
  }
  if (bytes.length >= 8 && bytes[0] === 73 && bytes[1] === 80 && bytes[2] === 66 && bytes[3] === 90) {
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    const key = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
    const id = ibisMatches[key];
    if (!id) return { key, unsupported: true, message: 'IbisPen sem equivalente identificado.' };
    return { key, brush: cleanBrush(presets[id]), message: 'Equivalente visual Lustero para IbisPen' };
  }
  return null;
}

// Find square clusters of fine, alternating modules before giving each region
// to the decoder. Readers that stop at the first code miss dense reference sheets.
function qrRegions({ data, width, height }) {
  const side = Math.max(7, Math.round(Math.min(width, height) / 72));
  const columns = Math.ceil(width / side);
  const rows = Math.ceil(height / side);
  const darkPixels = new Uint8Array(width * height);
  for (let i = 0; i < darkPixels.length; i++) {
    darkPixels[i] = Number(data[i * 4] + data[i * 4 + 1] + data[i * 4 + 2] < 310 && data[i * 4 + 3] > 110);
  }
  const flags = new Uint8Array(columns * rows);
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const left = side * column;
      const top = side * row;
      const right = Math.min(left + side, width - 1);
      const bottom = Math.min(top + side, height - 1);
      let dark = 0;
      let edges = 0;
      for (let y = top; y < bottom; y++) {
        for (let x = left; x < right; x++) {
          const index = y * width + x;
          dark += darkPixels[index];
          edges += Number(darkPixels[index] !== darkPixels[index + 1]) + Number(darkPixels[index] !== darkPixels[index + width]);
        }
      }
      const area = (right - left) * (bottom - top);
      if (dark >= area * .12 && dark < area * .89 && edges >= area * .115) flags[row * columns + column] = 1;
    }
  }
  const regions = [];
  for (let i = 0; i < flags.length; i++) {
    if (flags[i] !== 1) continue;
    const cells = [i];
    flags[i] = 2;
    let left = columns;
    let top = rows;
    let right = 0;
    let bottom = 0;
    for (let next = 0; next < cells.length; next++) {
      const x = cells[next] % columns;
      const y = Math.floor(cells[next] / columns);
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const cx = x + dx;
          const cy = y + dy;
          const index = cy * columns + cx;
          if (cx >= 0 && cx < columns && cy >= 0 && cy < rows && flags[index] === 1) {
            flags[index] = 2;
            cells.push(index);
          }
        }
      }
    }
    const wide = right - left + 1;
    const high = bottom - top + 1;
    if (wide >= 6 && high >= 6 && Math.max(wide / high, high / wide) <= 1.65 && cells.length >= wide * high * .43) {
      regions.push({ x: (left - 1) * side, y: (top - 1) * side, right: (right + 2) * side, bottom: (bottom + 2) * side, side });
    }
  }
  return regions.slice(0, 24);
}

async function scan(canvas, multiple = true) {
  const jsQR = await readerLibrary();
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const full = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const output = [];
  const seen = new Set();
  async function add(result) {
    if (!result) return;
    const key = data64(Uint8Array.from(result.binaryData));
    if (seen.has(key)) return;
    seen.add(key);
    try {
      const parsed = await interpret(result);
      if (parsed) output.push(parsed);
    } catch {
      output.push({ unsupported: true, message: 'O QR contém dados Lustero inválidos.', key });
    }
  }
  const read = (image) => jsQR(image.data, image.width, image.height, { inversionAttempts: 'attemptBoth' });
  await add(read(full));
  if (multiple || !output.some((item) => item.brush)) {
    for (const region of qrRegions(full)) {
      for (const [dx, dy] of [[0, 0], [0, .3], [.5, .6], [-.3, -.35]]) {
        const x = Math.max(0, Math.floor(region.x - dx * region.side));
        const y = Math.max(0, Math.floor(region.y - dy * region.side));
        const right = Math.min(full.width, Math.ceil(region.right + dx * region.side));
        const bottom = Math.min(full.height, Math.ceil(region.bottom + dy * region.side));
        const result = read(ctx.getImageData(x, y, right - x, bottom - y));
        if (result) { await add(result); break; }
      }
      if (output.length >= 14 || !multiple && output.some((item) => item.brush)) break;
    }
  }
  return { output, recognized: seen.size };
}

function qrCanvas(encoder, brush) {
  if (brush.customTip || brush.paperTip || brush.altTip) throw new Error('Para pincéis com máscaras PNG, use .lustbrush ou ZIP.');
  const payload = qrPrefix + data64(enc.encode(JSON.stringify(record(brush))));
  if (payload.length > 2300) throw new Error('Os dados do pincel excedem a capacidade do QR. Use .lustbrush.');
  const qr = encoder(0, 'M');
  qr.addData(payload, 'Byte');
  qr.make();
  const modules = qr.getModuleCount();
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = (modules + 8) * 5;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#121014';
  for (let row = 0; row < modules; row++) {
    for (let col = 0; col < modules; col++) {
      if (qr.isDark(row, col)) ctx.fillRect((col + 4) * 5, (row + 4) * 5, 5, 5);
    }
  }
  canvas.style.maxWidth = 'min(100%, 290px)';
  canvas.style.height = 'auto';
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'QR Code do pincel ' + brush.label);
  return canvas;
}

const fileName = (brush) => brush.label.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'pincel';

async function imageCanvas(file) {
  if (!file.size || file.size > 8_000_000) throw new Error('O limite para leitura QR é 8 MB por imagem.');
  const url = URL.createObjectURL(file);
  try {
    const media = new Image();
    await new Promise((resolve, reject) => {
      media.onload = resolve;
      media.onerror = () => reject(new Error('A imagem do QR não pôde ser aberta.'));
      media.src = url;
    });
    if (media.width * media.height > 36_000_000) throw new Error('Use imagens de até 36 megapixels.');
    const factor = Math.min(1, 1800 / Math.max(media.width, media.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(media.width * factor);
    canvas.height = Math.round(media.height * factor);
    canvas.getContext('2d', { willReadFrequently: true }).drawImage(media, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally { URL.revokeObjectURL(url); }
}

export function connectExchange({ $, button, actions, field, open, close, notify, select, current, customs, preview }) {
  const dialog = $('#dialog');
  let cameraSession;

  function stopCamera() {
    if (!cameraSession) return;
    const { timer, stream } = cameraSession;
    clearTimeout(timer);
    stream?.getTracks().forEach((track) => track.stop());
    cameraSession = null;
  }
  dialog.addEventListener('close', stopCamera);

  function review(title, candidates, messages = []) {
    if (!candidates.length) {
      messages.forEach((text) => notify(text));
      if (!messages.length) notify('Nenhum pincel reconhecido.');
      return;
    }
    const list = document.createElement('div');
    list.className = 'exchange-options';
    const selected = [];
    for (const item of candidates) {
      if (!item.brush) continue;
      const label = document.createElement('label');
      const choice = field('checkbox', { checked: true });
      choice.setAttribute('aria-label', 'Importar ' + item.brush.label);
      const text = document.createElement('span');
      text.textContent = item.brush.label + (item.message ? ' · ' + item.message : '');
      label.append(choice, preview(item.brush), text);
      list.append(label);
      selected.push([choice, item.brush]);
    }
    if (!selected.length) { notify(messages.join(' ') || 'Nenhum pincel compatível.'); return; }
    for (const text of messages) {
      const p = document.createElement('p');
      p.textContent = text;
      list.append(p);
    }
    open(title, list, actions(button('Importar selecionados', () => {
      const batch = selected.filter(([box]) => box.checked).map(([, brush]) => brush);
      if (batch.length && select(batch)) close();
    }, 'primary'), button('Voltar', show, 'outlined')));
  }

  async function imageImport(file) {
    const canvas = await imageCanvas(file);
    const { output, recognized } = await scan(canvas);
    if (!output.length) { notify(recognized ? 'O QR foi lido, mas o formato não é de pincel compatível.' : 'Nenhum QR legível nesta imagem.'); return; }
    review('Revisar pincéis do QR', output, output.filter((item) => item.unsupported).map((item) => item.message));
  }

  async function fileImport(file) {
    if (!file.size || file.size > 2_000_000) throw new Error('O limite do pacote é 2 MB.');
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (/\.zip$/i.test(file.name)) {
      const zip = await zipLibrary();
      let count = 0;
      let size = 0;
      const files = zip.unzipSync(bytes, { filter: (entry) => {
        if (!/^[^/\\]+\.lustbrush$/i.test(entry.name) || entry.originalSize > maxRecordBytes) return false;
        count++;
        size += entry.originalSize;
        if (count > limitAssets || size > 1_104_000) throw new Error('O pacote excede o limite de 48 pincéis.');
        return true;
      } });
      const options = Object.values(files).map((data) => ({ brush: parseBrush(data) }));
      if (!options.length) throw new Error('Nenhum .lustbrush compatível no pacote.');
      review('Revisar pacote de pincéis', options);
    } else review('Revisar pincel', [{ brush: parseBrush(bytes) }]);
  }

  async function fromCamera() {
    if (!navigator.mediaDevices?.getUserMedia) { notify('Câmera indisponível. Importe uma foto do QR.'); return; }
    stopCamera();
    const session = {};
    cameraSession = session;
    const video = document.createElement('video');
    video.className = 'brush-scan';
    video.muted = video.playsInline = true;
    open('Ler QR com a câmera', video, button('Encerrar câmera', show, 'outlined', 'stop-scan'));
    try {
      const media = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' } } });
      if (cameraSession !== session) { media.getTracks().forEach((track) => track.stop()); return; }
      session.stream = media;
      video.srcObject = media;
      await video.play();
      const canvas = document.createElement('canvas');
      async function frame() {
        if (cameraSession !== session) return;
        try {
          if (video.videoWidth) {
            const factor = Math.min(1, 900 / Math.max(video.videoWidth, video.videoHeight));
            canvas.width = Math.round(video.videoWidth * factor);
            canvas.height = Math.round(video.videoHeight * factor);
            canvas.getContext('2d', { willReadFrequently: true }).drawImage(video, 0, 0, canvas.width, canvas.height);
            const { output } = await scan(canvas, false);
            if (cameraSession !== session) return;
            if (output.some((item) => item.brush)) { stopCamera(); review('Revisar pincel da câmera', output); return; }
            if (output.length) notify(output[0].message);
          }
          session.timer = setTimeout(frame, 360);
        } catch (error) { stopCamera(); show(); notify(error.message); }
      }
      frame();
    } catch {
      if (cameraSession === session) { stopCamera(); show(); notify('Não foi possível abrir a câmera. Use uma imagem do QR.'); }
    }
  }

  function show() {
    stopCamera();
    const brush = current();
    const file = field('file', { accept: '.lustbrush,.zip,.png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp,application/zip' });
    file.setAttribute('aria-label', 'Arquivo de pincel ou imagem QR');
    file.onchange = async () => {
      const item = file.files[0];
      if (!item) return;
      try {
        if (/\.(lustbrush|zip)$/i.test(item.name)) await fileImport(item);
        else await imageImport(item);
      } catch (error) { notify(error.message); }
    };
    const options = [button('Importar arquivo ou imagem', () => file.click(), 'primary', 'brush-import'), button('Ler com a câmera', fromCamera, 'outlined', 'scan')];
    if (brush) {
      const share = button('Exportar .lustbrush', () => {
        try { download(new Blob([JSON.stringify(record(brush))], { type: 'application/json' }), fileName(brush) + '.lustbrush'); }
        catch (error) { notify(error.message); }
      }, 'outlined', 'brush-export');
      const qr = button('Gerar QR do pincel', async () => {
        try {
          const canvas = qrCanvas(await encoderLibrary(), brush);
          open('QR do pincel', canvas, actions(button('Salvar QR PNG', async () => download(await canvasBlob(canvas), fileName(brush) + '-qr.png'), 'primary', 'save-qr'), button('Voltar', show, 'outlined', 'back')));
        } catch (error) { notify(error.message); }
      }, 'outlined', 'qr');
      options.push(qr, share);
    }
    const collection = customs();
    const batch = collection.length ? collection : brush ? [brush] : [];
    if (batch.length) options.push(button('Exportar pacote ZIP', async () => {
      try {
        const zip = await zipLibrary();
        const files = Object.fromEntries(batch.map((item, index) => [
          (index + 1) + '-' + fileName(item) + '.lustbrush', enc.encode(JSON.stringify(record(item)))
        ]));
        download(new Blob([zip.zipSync(files, { level: 6 })], { type: 'application/zip' }), 'lustero-colecao.zip');
      } catch (error) { notify(error.message); }
    }, 'outlined', 'zip-export'));
    file.hidden = true;
    open('Lustero Brush Exchange', actions(...options), file);
  }

  $('#brush-exchange').onclick = show;
}
