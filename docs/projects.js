import { refreshPattern, validPattern } from './patterns.js';
import { refreshVector, validShape } from './geometry.js';
import { MAX_LAYERS, MAX_SIDE, layerFor, makeCanvas } from './engine.js';
import { imageRoles, minImageScale, maxImageScale, paintPlacedLayer } from './image-placement.js';
import { maskPixelBudget, rasterLayer } from './layer-effects.js';
import { validPaperFinish } from './vintage-paper.js';

const FORMAT = 'lustero-drawing-studio';
const VERSION = 2;
export const blendModes = {
  'source-over': 'Normal', multiply: 'Multiplicar', screen: 'Tela', overlay: 'Sobrepor',
  darken: 'Escurecer', lighten: 'Clarear', 'soft-light': 'Luz suave', difference: 'Diferença'
};
const STORE = 'projects';

export function readPreference(name, fallback) {
  try { return JSON.parse(localStorage.getItem('lustero.' + name)) ?? fallback; }
  catch { return fallback; }
}

export function writePreference(name, value) {
  try { localStorage.setItem('lustero.' + name, JSON.stringify(value)); }
  catch { /* The editor still works for the current session. */ }
}

export function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('lustero-drawing-studio', 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Banco de projetos bloqueado por outra janela.'));
  });
}

export function databaseRequest(db, mode, operation) {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE, mode);
    const request = operation(transaction.objectStore(STORE));
    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = () => reject(transaction.error ?? new Error('Operação interrompida.'));
  });
}

export async function saveProject(db, record, previousUpdate) {
  // Some WebKit storage contexts reject Blob-backed records. Store the PNG bytes
  // in the object store while keeping the renderer's reusable Blob cache.
  const layers = await Promise.all(record.layers.map(async (layer) => ({
    ...layer, png: await layer.png.arrayBuffer(),
    ...(layer.mask ? { mask: { ...layer.mask, png: await layer.mask.png.arrayBuffer() } } : {})
  })));
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE, 'readwrite');
    const store = transaction.objectStore(STORE);
    const previous = store.get(record.id);
    let failure;
    previous.onsuccess = () => {
      if ((previous.result?.updated ?? 0) !== previousUpdate) {
        failure = new Error('Desenho alterado em outra janela. Exporte um backup para preservar esta cópia.');
        failure.name = 'ProjectConflict';
        transaction.abort();
        return;
      }
      store.put({ ...record, layers });
    };
    transaction.oncomplete = resolve;
    transaction.onabort = () => reject(failure ?? transaction.error ?? new Error('Salvamento interrompido.'));
  });
}

export function canvasBlob(canvas, type = 'image/png', quality) {
  return new Promise((resolve, reject) => canvas.toBlob((blob) => {
    if (!blob || blob.type !== type) reject(new Error('Este navegador não conseguiu exportar o formato solicitado.'));
    else resolve(blob);
  }, type, quality));
}

function fileData(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export function loadImage(source, use) {
  return new Promise((resolve, reject) => {
    const url = typeof source === 'string' ? source : URL.createObjectURL(source);
    const image = new Image();
    function release() {
      if (typeof source !== 'string') URL.revokeObjectURL(url);
    }
    image.onload = () => {
      try { resolve(use(image)); }
      catch (error) { reject(error); }
      finally { release(); }
    };
    image.onerror = () => { release(); reject(new Error('Imagem inválida ou incompatível.')); };
    image.src = url;
  });
}

export async function prepareImage(file) {
  if (file.size > 25 * 1024 * 1024) throw new Error('A imagem excede o limite de 25 MB.');
  const source = await loadImage(file, (image) => {
    const ratio = Math.min(1, MAX_SIDE / Math.max(image.naturalWidth, image.naturalHeight));
    const width = Math.max(1, Math.round(image.naturalWidth * ratio));
    const height = Math.max(1, Math.round(image.naturalHeight * ratio));
    const canvas = makeCanvas(width, height);
    try {
      canvas.getContext('2d').drawImage(image, 0, 0, width, height);
      return canvas.toDataURL('image/png');
    } finally {
      // Keep only the normalized source and decode it on demand.
      canvas.width = canvas.height = 1;
    }
  });
  return { source, image: await loadImage(source, (image) => image) };
}

function validateImagePlacement(data) {
  const { source, role, x, y, scale, angle, flipX, flipY } = data ?? {};
  const validCoordinate = (value) => Number.isFinite(value) && Math.abs(value) <= MAX_SIDE * 2;
  if (typeof source !== 'string' || source.length > 16 * 1024 * 1024 ||
      !/^data:image\/png;base64,iVBORw0KGgo/.test(source) || !Object.hasOwn(imageRoles, role) ||
      !validCoordinate(x) || !validCoordinate(y) || !Number.isFinite(scale) || scale < minImageScale ||
      scale > maxImageScale || !Number.isFinite(angle) || Math.abs(angle) > 180 ||
      typeof flipX !== 'boolean' || typeof flipY !== 'boolean') {
    throw new Error('O projeto contém posicionamento de imagem inválido.');
  }
  // Check the PNG header before decoding, including the source size budget.
  const header = Uint8Array.from(atob(source.slice(22, 54)), (char) => char.charCodeAt(0));
  const dimensions = new DataView(header.buffer);
  if (header.length !== 24 || dimensions.getUint32(12) !== 0x49484452 ||
      [dimensions.getUint32(16), dimensions.getUint32(20)].some((side) => side < 1 || side > MAX_SIDE)) {
    throw new Error('Dimensões da imagem original inválidas.');
  }
  return { source, role, x, y, scale, angle, flipX, flipY };
}

function bitmapFor(layer) {
  if (!layer.bitmap) {
    const pending = canvasBlob(layer.canvas);
    layer.bitmap = pending;
    pending.catch(() => { if (layer.bitmap === pending) layer.bitmap = null; });
  }
  return layer.bitmap;
}

async function layerRecord(layer) {
  const { id, name, visible, locked, opacity, blend, alphaLock, pattern, imagePlacement, clipped, mask, groupId } = layer;
  const objects = layer.objects;
  const maskEnabled = mask?.enabled;
  const [png, maskPng] = await Promise.all([bitmapFor(layer), mask && bitmapFor(mask)]);
  return { id, name, visible, locked, opacity, png,
    ...(objects ? { objects } : {}), ...(pattern ? { pattern } : {}),
    ...(clipped ? { clipped: true } : {}), ...(maskPng ? { mask: { enabled: maskEnabled, png: maskPng } } : {}), ...(groupId ? { groupId } : {}),
    ...(imagePlacement ? { imagePlacement } : {}), blend: blend ?? 'source-over', alphaLock: Boolean(alphaLock) };
}

export async function projectRecord(project) {
  const { id, name, width, height, activeId, guide, fillLayerId, groups, paperFinish } = project;
  const updated = Date.now();
  return { id, name, width, height, activeId, updated, guide, fillLayerId, groups, paperFinish,
    format: FORMAT, version: VERSION, layers: await Promise.all(project.layers.map(layerRecord)) };
}

export async function exportBackup(project) {
  const record = await projectRecord(project);
  for (const layer of record.layers) {
    layer.png = await fileData(layer.png);
    if (layer.mask) layer.mask.png = await fileData(layer.mask.png);
  }
  return new Blob([JSON.stringify(record)], { type: 'application/json' });
}

export async function restoreProject(record, asCopy = false) {
  const { width, height, name, layers, format, version } = record ?? {};
  const validSide = (value) => Number.isInteger(value) && value >= 64 && value <= MAX_SIDE;
  const validName = (value) => typeof value === 'string' && value.trim() && value.length <= 80;
  if (format !== FORMAT || ![1, VERSION].includes(version) || !validSide(width) || !validSide(height) || !validName(name)
      || !Array.isArray(layers) || layers.length < 1 || layers.length > MAX_LAYERS) {
    throw new Error('Projeto inválido ou versão incompatível.');
  }
  const id = asCopy ? crypto.randomUUID() : record.id;
  const project = { id, name, width, height, updated: asCopy ? 0 : record.updated, layers: [] };
  if (version === 2 && record.paperFinish !== undefined) {
    if (!validPaperFinish(record.paperFinish)) throw new Error('Acabamento de papel inválido.');
    const { enabled, tone, grain, inExport } = record.paperFinish;
    project.paperFinish = { enabled, tone, grain, inExport };
  }
  if (version === 2 && record.groups !== undefined) {
    if (!Array.isArray(record.groups) || record.groups.length > MAX_LAYERS) throw new Error('Grupos inválidos no projeto.');
    const ids = new Set();
    project.groups = record.groups.map((group) => {
      if (!group || typeof group.id !== 'string' || ids.has(group.id) || !validName(group.name) ||
        !Number.isFinite(group.opacity) || group.opacity < 0 || group.opacity > 1 ||
        ['visible', 'locked', 'collapsed'].some((key) => typeof group[key] !== 'boolean')) throw new Error('Grupo inválido no projeto.');
      ids.add(group.id);
      const { id, name, opacity, visible, locked, collapsed } = group;
      return { id, name, opacity, visible, locked, collapsed };
    });
  }
  const guide = record.guide;
  const guideKinds = ['ellipse', 'circle', 'line', 'curve', 'french', 'radial', 'symmetry', 'grid', 'perspective', 'perspective2', 'perspective3', 'lab'];
  if (guide && guideKinds.includes(guide.kind) && ['x', 'y', 'rx', 'ry', 'angle'].every((key) =>
    Number.isFinite(guide[key]) && Math.abs(guide[key]) < 9600) && guide.rx >= 8 && guide.ry >= 8) {
    project.guide = { ...guide, opacity: Number.isFinite(guide.opacity) ? Math.max(10, Math.min(100, guide.opacity)) : 70, visible: guide.visible === true, snap: guide.snap === true };
  }
  if (version === 2 && layers.filter((item) => item?.mask !== undefined).length * width * height > maskPixelBudget) {
    throw new Error('As máscaras excedem o orçamento de memória do projeto.');
  }
  const ids = new Set();
  for (const item of layers) {
    if (!item || typeof item.id !== 'string' || ids.has(item.id) || !validName(item.name)
        || typeof item.visible !== 'boolean' || typeof item.locked !== 'boolean'
        || !Number.isFinite(item.opacity) || item.opacity < 0 || item.opacity > 1) {
      throw new Error('O projeto contém uma camada inválida.');
    }
    ids.add(item.id);
    const { id: layerId, name: layerName, visible, locked, opacity, png } = item;
    if (!(png instanceof Blob) && !(png instanceof ArrayBuffer) && (typeof png !== 'string' || !/^data:image\/png;base64,iVBORw0KGgo/.test(png))) {
      throw new Error('Imagem de camada inválida.');
    }
    const objects = version === 2 ? item.objects : undefined;
    if (objects !== undefined && (!Array.isArray(objects) || objects.length > 500 || !objects.every(validShape))) {
      throw new Error('A camada contém objetos vetoriais incompatíveis.');
    }
    const blend = Object.hasOwn(blendModes, item.blend) ? item.blend : 'source-over';
    const pattern = item.pattern;
    if (pattern !== undefined && !validPattern(pattern)) throw new Error('A camada contém um padrão inválido.');
    const imagePlacement = version === 2 && item.imagePlacement !== undefined ? validateImagePlacement(item.imagePlacement) : undefined;
    if (imagePlacement && (objects || pattern)) throw new Error('A camada de imagem contém tipos incompatíveis.');
    const layer = layerFor(project, layerName, { id: layerId, visible, locked, opacity, blend, alphaLock: item.alphaLock === true,
      ...(objects ? { objects } : {}), ...(imagePlacement ? { imagePlacement } : {}) });
    const source = png instanceof ArrayBuffer ? new Blob([png], { type: 'image/png' }) : png;
    if (imagePlacement) await loadImage(imagePlacement.source, (image) => paintPlacedLayer(layer, image, imagePlacement));
    else await loadImage(source, (image) => {
      if (image.width !== width || image.height !== height) throw new Error('Dimensões de camada inválidas.');
      layer.ctx.drawImage(image, 0, 0);
    });
    if (objects) refreshVector(layer);
    else if (pattern) {
      layer.pattern = pattern;
      if (pattern.type === 'custom') layer.patternImage = await loadImage(pattern.asset, (image) => image);
      refreshPattern(layer);
    } else if (!imagePlacement && source instanceof Blob) layer.bitmap = Promise.resolve(source);
    if (version === 2 && rasterLayer(layer)) {
      if (item.clipped === true) layer.clipped = true;
      if (item.mask !== undefined) {
        const { enabled, png } = item.mask ?? {};
        if (typeof enabled !== 'boolean' || (!(png instanceof Blob) && !(png instanceof ArrayBuffer) &&
          (typeof png !== 'string' || !/^data:image\/png;base64,iVBORw0KGgo/.test(png)))) {
          throw new Error('O projeto contém uma máscara inválida.');
        }
        const canvas = makeCanvas(width, height);
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        const source = png instanceof ArrayBuffer ? new Blob([png], { type: 'image/png' }) : png;
        await loadImage(source, (image) => {
          if (image.width !== width || image.height !== height) throw new Error('Dimensões da máscara inválidas.');
          ctx.drawImage(image, 0, 0);
        });
        layer.mask = { canvas, ctx, enabled, bitmap: source instanceof Blob ? Promise.resolve(source) : null };
      }
    }
    if (version === 2 && item.groupId !== undefined) {
      if (!project.groups?.some((group) => group.id === item.groupId)) throw new Error('A camada pertence a um grupo inválido.');
      layer.groupId = item.groupId;
    }
    project.layers.push(layer);
  }
  for (const group of project.groups ?? []) {
    const positions = project.layers.flatMap((layer, index) => layer.groupId === group.id ? [index] : []);
    if (positions.length && positions.at(-1) - positions[0] + 1 !== positions.length) throw new Error('O grupo está fragmentado.');
  }
  project.activeId = ids.has(record.activeId) ? record.activeId : layers.at(-1).id;
  if (ids.has(record.fillLayerId)) project.fillLayerId = record.fillLayerId;
  return project;
}

export function download(blob, filename) {
  const address = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = address;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(address), 60_000);
}
