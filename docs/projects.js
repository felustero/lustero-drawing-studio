import { MAX_LAYERS, MAX_SIDE, layerFor } from './engine.js';

const FORMAT = 'lustero-drawing-studio';
const VERSION = 1;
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

export function saveProject(db, record, previousUpdate) {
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
      store.put(record);
    };
    transaction.oncomplete = resolve;
    transaction.onabort = () => reject(failure ?? transaction.error ?? new Error('Salvamento interrompido.'));
  });
}

export function canvasBlob(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Não foi possível codificar a imagem.')), 'image/png');
  });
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
  const { id, name, visible, locked, opacity, bitmap } = layer;
  return { id, name, visible, locked, opacity, png: await bitmap };
}

export async function projectRecord(project) {
  const { id, name, width, height, activeId } = project;
  const updated = Date.now();
  return { id, name, width, height, activeId, updated, format: FORMAT, version: VERSION, layers: await Promise.all(project.layers.map(layerRecord)) };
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
  if (format !== FORMAT || version !== VERSION || !validSide(width) || !validSide(height) || !validName(name)
      || !Array.isArray(layers) || layers.length < 1 || layers.length > MAX_LAYERS) {
    throw new Error('Projeto inválido ou versão incompatível.');
  }
  const id = asCopy ? crypto.randomUUID() : record.id;
  const project = { id, name, width, height, updated: asCopy ? 0 : record.updated, layers: [] };
  const ids = new Set();
  for (const item of layers) {
    if (!item || typeof item.id !== 'string' || ids.has(item.id) || !validName(item.name)
        || typeof item.visible !== 'boolean' || typeof item.locked !== 'boolean'
        || !Number.isFinite(item.opacity) || item.opacity < 0 || item.opacity > 1) {
      throw new Error('O projeto contém uma camada inválida.');
    }
    ids.add(item.id);
    const { id: layerId, name: layerName, visible, locked, opacity, png } = item;
    if (!(png instanceof Blob) && (typeof png !== 'string' || !/^data:image\/png;base64,iVBORw0KGgo/.test(png))) {
      throw new Error('Imagem de camada inválida.');
    }
    const layer = layerFor(project, layerName, { id: layerId, visible, locked, opacity });
    await loadImage(png, (image) => {
      if (image.width !== width || image.height !== height) throw new Error('Dimensões de camada inválidas.');
      layer.ctx.drawImage(image, 0, 0);
    });
    if (png instanceof Blob) layer.bitmap = Promise.resolve(png);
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
