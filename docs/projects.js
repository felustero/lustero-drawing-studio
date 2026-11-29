import { refreshPattern, validPattern } from './patterns.js';
import { refreshVector, validShape } from './geometry.js';
import { MAX_LAYERS, MAX_SIDE, layerFor } from './engine.js';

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
    ...layer, png: await layer.png.arrayBuffer()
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

async function layerRecord(layer) {
  if (!layer.bitmap) {
    const pending = canvasBlob(layer.canvas);
    layer.bitmap = pending;
    pending.catch(() => { if (layer.bitmap === pending) layer.bitmap = null; });
  }
  const { id, name, visible, locked, opacity, bitmap, blend, alphaLock, pattern } = layer;
  const objects = layer.objects;
  return { id, name, visible, locked, opacity, png: await bitmap,
    ...(objects ? { objects } : {}), ...(pattern ? { pattern } : {}), blend: blend ?? 'source-over', alphaLock: Boolean(alphaLock) };
}

export async function projectRecord(project) {
  const { id, name, width, height, activeId, guide } = project;
  const updated = Date.now();
  return { id, name, width, height, activeId, updated, guide, format: FORMAT, version: VERSION, layers: await Promise.all(project.layers.map(layerRecord)) };
}

export async function exportBackup(project) {
  const record = await projectRecord(project);
  for (const layer of record.layers) layer.png = await fileData(layer.png);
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
  const guide = record.guide;
  const guideKinds = ['ellipse', 'circle', 'line', 'curve', 'french', 'radial', 'symmetry', 'grid', 'perspective', 'perspective2', 'perspective3', 'lab'];
  if (guide && guideKinds.includes(guide.kind) && ['x', 'y', 'rx', 'ry', 'angle'].every((key) =>
    Number.isFinite(guide[key]) && Math.abs(guide[key]) < 9600) && guide.rx >= 8 && guide.ry >= 8) {
    project.guide = { ...guide, opacity: Number.isFinite(guide.opacity) ? Math.max(10, Math.min(100, guide.opacity)) : 70, visible: guide.visible === true, snap: guide.snap === true };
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
    const layer = layerFor(project, layerName, { id: layerId, visible, locked, opacity, blend, alphaLock: item.alphaLock === true, ...(objects ? { objects } : {}) });
    const source = png instanceof ArrayBuffer ? new Blob([png], { type: 'image/png' }) : png;
    await loadImage(source, (image) => {
      if (image.width !== width || image.height !== height) throw new Error('Dimensões de camada inválidas.');
      layer.ctx.drawImage(image, 0, 0);
    });
    if (objects) refreshVector(layer);
    else if (pattern) {
      layer.pattern = pattern;
      if (pattern.type === 'custom') layer.patternImage = await loadImage(pattern.asset, (image) => image);
      refreshPattern(layer);
    } else if (source instanceof Blob) layer.bitmap = Promise.resolve(source);
    project.layers.push(layer);
  }
  project.activeId = ids.has(record.activeId) ? record.activeId : layers.at(-1).id;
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
