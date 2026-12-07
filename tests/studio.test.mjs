import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';
import { after, before, test } from 'node:test';
import { chromium, devices } from 'playwright';

const prefix = '/lustero-drawing-studio/';
const types = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json',
  '.json': 'application/json', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.mp4': 'video/mp4'
};
let browser;
let server;
let url;
let workerVersion = '0.5.0-alpha.9';
let disconnectServer = false;

before(async () => {
  server = createServer(async (request, response) => {
    if (disconnectServer) { response.destroy(); return; }
    const { pathname: path, search } = new URL(request.url, 'http://localhost');
    if (!path.startsWith(prefix)) { response.writeHead(404).end(); return; }
    if (path === prefix + 'index.html') { response.writeHead(307, { Location: prefix }).end(); return; }
    if (path === prefix + 'review.html') {
      response.writeHead(307, { Location: prefix + 'review' + search }).end();
      return;
    }
    const file = path === prefix + 'review' ? 'review.html' : path.slice(prefix.length) || 'index.html';
    try {
      let body = await readFile(new URL('../docs/' + file, import.meta.url));
      if (file === 'sw.js') body = body.toString().replace("VERSION = '0.5.0-alpha.9'", `VERSION = '${workerVersion}'`);
      response.writeHead(200, { 'Content-Type': types[extname(file)], 'Cache-Control': 'no-store' }).end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  url = `http://127.0.0.1:${server.address().port}${prefix}`;
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE, args: ['--no-sandbox'] });
});

after(async () => {
  await browser?.close();
  server?.close();
});

async function open(options = {}) {
  const context = await browser.newContext({ reducedMotion: 'reduce', ...options });
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  const errors = [];
  if (process.env.DEBUG_STUDIO) page.on('console', (message) => console.log(message.type(), message.text()));
  page.on('pageerror', (error) => { errors.push(error); if (process.env.DEBUG_STUDIO) console.error(error); });
  await page.goto(url);
  await ready(page);
  return { context, page, errors };
}

async function ready(page) {
  await page.getByText('Salvo neste dispositivo', { exact: true }).waitFor();
}

async function stroke(page, start = [0.25, 0.5], end = [0.75, 0.5]) {
  const paper = await page.locator('#paper').boundingBox();
  const toClient = ([x, y]) => [paper.x + paper.width * x, paper.y + paper.height * y];
  await page.mouse.move(...toClient(start));
  await page.mouse.down();
  await page.mouse.move(...toClient(end), { steps: 35 });
  await page.mouse.up();
}

async function opaquePixels(page) {
  return page.locator('#artwork').evaluate((canvas) => {
    const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    let count = 0;
    for (let index = 3; index < pixels.length; index += 4) count += Number(pixels[index] > 100);
    return count;
  });
}

async function importFixture(page, name = 'Amostra.png') {
  const base64 = await page.evaluate(() => {
    const image = document.createElement('canvas');
    image.width = 160;
    image.height = 96;
    const context = image.getContext('2d');
    context.fillStyle = '#c42e55';
    context.fillRect(0, 0, 80, 96);
    context.fillStyle = '#265ac4';
    context.fillRect(80, 0, 80, 96);
    return image.toDataURL().split(',')[1];
  });
  await page.locator('#image-file').setInputFiles({ name, mimeType: 'image/png', buffer: Buffer.from(base64, 'base64') });
  await page.getByRole('heading', { name: 'Posicionar imagem' }).waitFor();
}

async function pixelAt(page, x, y) {
  return page.locator('#artwork').evaluate((canvas, [x, y]) =>
    [...canvas.getContext('2d').getImageData(x, y, 1, 1).data], [x, y]);
}

test('traço contínuo, estabilização, pincéis, borracha e histórico local', async () => {
  const { context, page, errors } = await open();
  try {
    if (process.env.STUDIO_DESKTOP_SCREENSHOT) await page.screenshot({ path: process.env.STUDIO_DESKTOP_SCREENSHOT });
    await stroke(page);
    const ink = await opaquePixels(page);
    assert.ok(ink > 6500, `Traço incompleto: ${ink}`);
    await page.getByRole('button', { name: 'Desfazer', exact: true }).click();
    assert.equal(await opaquePixels(page), 0);
    await page.getByRole('button', { name: 'Refazer', exact: true }).click();
    assert.equal(await opaquePixels(page), ink);

    await page.getByRole('button', { name: 'Borracha', exact: true }).click();
    await stroke(page);
    assert.ok(await opaquePixels(page) < ink / 5);
    await page.keyboard.press('l');
    await choose(page, 'Biblioteca de pincéis');
    const stabilization = page.getByRole('slider', { name: /Estabilização/ });
    await stabilization.focus();
    await stabilization.press('End');
    assert.equal(await stabilization.inputValue(), '100');
    await stroke(page, [.16, .23], [.62, .31]);
    assert.ok(await opaquePixels(page) > 2000);

    const lengths = await page.evaluate(async () => {
      const { Trail, makeCanvas } = await import('./engine.js');
      const trace = (smoothing) => {
        const canvas = makeCanvas(400, 200);
        const trail = new Trail(canvas.getContext('2d'), { x: 10, y: 100, time: 0 }, {
          color: '#000', size: 4, smoothing
        }, {});
        for (let index = 1; index < 40; index++) {
          trail.move({ x: 10 + index * 9, y: 100 + Math.pow(-1, index) * 11, time: index * 10 });
        }
        return trail.bounds.bottom - trail.bounds.y;
      };
      return [trace(0), trace(100)];
    });
    assert.ok(lengths[1] < lengths[0] * .6, JSON.stringify(lengths));
    await ready(page);
    const persisted = await opaquePixels(page);
    await page.reload();
    await ready(page);
    assert.equal(await opaquePixels(page), persisted);
    await choose(page, 'Biblioteca de pincéis');
    assert.equal(await stabilization.inputValue(), '100');
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
});

test('camadas, referência, exportação PNG e backup restaurável', async () => {
  const { context, page, errors } = await open();
  try {
    await stroke(page);
    const original = await opaquePixels(page);
    await page.getByRole('button', { name: 'Camadas', exact: true }).click();
    await page.getByRole('button', { name: 'Adicionar camada', exact: true }).click();
    await choose(page, 'Camada vazia');
    await page.getByRole('button', { name: 'Editar camada', exact: true }).click();
    await page.getByRole('button', { name: 'Renomear', exact: true }).click();
    await page.getByRole('textbox', { name: 'Nome' }).fill('Contornos');
    await page.getByRole('button', { name: 'Salvar nome', exact: true }).click();
    await stroke(page, [.25, .28], [.75, .28]);
    assert.ok(await opaquePixels(page) > original);
    await page.getByRole('button', { name: 'Ocultar Contornos', exact: true }).click();
    assert.equal(await opaquePixels(page), original);

    await page.getByRole('button', { name: 'Exportar', exact: true }).click();
    const pngEvent = page.waitForEvent('download');
    await page.getByRole('button', { name: 'PNG transparente', exact: true }).click();
    const png = await pngEvent;
    assert.match(png.suggestedFilename(), /\.png$/);
    const bytes = await readFile(await png.path());
    assert.equal(bytes.toString('hex', 0, 8), '89504e470d0a1a0a');
    assert.equal(bytes.readUInt32BE(16), 1280);
    assert.equal(bytes.readUInt32BE(20), 960);
    await choose(page, 'Importar referência');
    await page.locator('#image-file').setInputFiles({ name: 'Referência.png', mimeType: 'image/png', buffer: bytes });
    await choose(page, 'Confirmar imagem');
    await page.getByRole('button', { name: 'Referência', exact: true }).waitFor();
    assert.equal(await page.locator('.layer').count(), 3);

    await page.getByRole('button', { name: 'Exportar', exact: true }).click();
    const backupEvent = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Backup editável', exact: true }).click();
    const backup = await backupEvent;
    const record = JSON.parse(await readFile(await backup.path(), 'utf8'));
    assert.equal(record.version, 2);
    assert.deepEqual(record.layers.map((layer) => [layer.name, layer.visible, layer.locked]), [
      ['Camada 1', true, false], ['Referência', true, true], ['Contornos', false, false]
    ]);

    const savedComposite = await opaquePixels(page);
    await page.getByRole('button', { name: 'Galeria', exact: true }).click();
    await page.getByRole('button', { name: 'Novo desenho', exact: true }).click();
    await page.getByRole('textbox', { name: 'Nome' }).fill('Outra tela');
    await page.getByRole('button', { name: 'Criar desenho', exact: true }).click();
    await page.getByText('Outra tela', { exact: true }).waitFor();
    assert.equal(await opaquePixels(page), 0);
    await page.getByRole('button', { name: 'Galeria', exact: true }).click();
    await page.getByRole('button', { name: 'Restaurar backup', exact: true }).waitFor();
    await page.locator('#backup-file').setInputFiles({ name: 'recuperacao.lustero', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(record)) });
    await page.getByRole('button', { name: 'Contornos', exact: true }).waitFor();
    assert.equal(await opaquePixels(page), savedComposite);
    assert.equal(await page.locator('.layer').count(), 3);
    await ready(page);
    await page.reload();
    await ready(page);
    await page.getByRole('button', { name: 'Camadas', exact: true }).click();
    assert.equal(await opaquePixels(page), savedComposite);
    assert.equal(await page.locator('.layer').count(), 3);
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
});

test('imagem editável permite arrastar, encaixar, girar e espelhar com confirmação e histórico', async () => {
  const { context, page, errors } = await open({ ...devices['iPhone 13'], reducedMotion: 'reduce' });
  try {
    await choose(page, 'Ajustes e camadas');
    await choose(page, 'Camadas');
    await choose(page, 'Adicionar camada');
    assert.equal(await page.getByRole('button', { name: 'Camada vazia' }).count(), 1);
    await choose(page, 'Importar imagem');
    await importFixture(page);
    const preview = page.getByRole('img', { name: 'Prévia do posicionamento da imagem' });
    const box = await preview.boundingBox();
    const x = page.getByRole('spinbutton', { name: 'Posição X (px)' });
    const y = page.getByRole('spinbutton', { name: 'Posição Y (px)' });
    const initialX = Number(await x.inputValue());
    const cdp = await context.newCDPSession(page);
    const point = (offset) => ({ x: box.x + box.width * offset, y: box.y + box.height * .5, id: 0 });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point(.5)] });
    for (const offset of [.53, .56, .6]) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [point(offset)] });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    assert.ok(Math.abs(Number(await x.inputValue()) - initialX * 1.2) < 3);
    await choose(page, 'Cancelar');
    assert.equal(await page.locator('.layer').count(), 1);
    assert.equal(await opaquePixels(page), 0);
    await choose(page, 'Adicionar camada');
    await choose(page, 'Importar imagem');
    await importFixture(page);
    const angle = page.getByRole('spinbutton', { name: 'Rotação (°)' });
    const scale = page.getByRole('spinbutton', { name: 'Escala proporcional (%)' });
    await angle.fill('90');
    await choose(page, 'Ajustar ao Canvas');
    assert.equal(Number(await scale.inputValue()), 800);
    await scale.fill('200');
    await x.fill('300');
    await y.fill('280');
    await choose(page, 'Espelhar horizontal');
    if (process.env.STUDIO_IMPORT_SCREENSHOTS) {
      await page.screenshot({ path: join(process.env.STUDIO_IMPORT_SCREENSHOTS, '01-posicionamento-iphone.png'), scale: 'css' });
    }
    await choose(page, 'Confirmar imagem');
    assert.deepEqual(await pixelAt(page, 300, 220), [38, 90, 196, 255]);
    assert.deepEqual(await pixelAt(page, 300, 340), [196, 46, 85, 255]);
    assert.deepEqual(await pixelAt(page, 420, 280), [0, 0, 0, 0]);
    await choose(page, 'Desfazer');
    assert.equal(await page.locator('.layer').count(), 1);
    await choose(page, 'Refazer');
    await ready(page);
    await page.reload();
    await ready(page);
    assert.deepEqual(await pixelAt(page, 300, 220), [38, 90, 196, 255]);
    await choose(page, 'Ajustes e camadas');
    await choose(page, 'Camadas');
    if (process.env.STUDIO_IMPORT_SCREENSHOTS) {
      await page.locator('#add-layer picture[data-ready]').waitFor();
      await page.locator('#layer-list .active i[data-icon="image"] picture[data-ready]').waitFor();
      await page.screenshot({ path: join(process.env.STUDIO_IMPORT_SCREENSHOTS, '02-camada-iphone.png'), scale: 'css' });
    }
    await choose(page, 'Editar camada');
    await choose(page, 'Posicionar imagem');
    assert.equal(Number(await angle.inputValue()), 90);
    assert.equal(await page.getByRole('button', { name: 'Espelhar horizontal' }).getAttribute('aria-pressed'), 'true');
    await angle.fill('0');
    await choose(page, 'Confirmar imagem');
    assert.deepEqual(await pixelAt(page, 235, 280), [38, 90, 196, 255]);
    await choose(page, 'Desfazer');
    assert.deepEqual(await pixelAt(page, 300, 340), [196, 46, 85, 255]);
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
});

test('guia permanece no backup, fica fora do PNG e restaura em outro navegador', async () => {
  const { context, page, errors } = await open();
  let transfer;
  try {
    await choose(page, 'Camadas');
    await choose(page, 'Adicionar camada');
    await choose(page, 'Importar imagem');
    await importFixture(page, 'Guia de teste.png');
    await page.getByRole('combobox', { name: 'Usar como' }).selectOption('guide');
    await choose(page, 'Confirmar imagem');
    assert.ok((await pixelAt(page, 620, 470))[3] > 60);
    await choose(page, 'Exportar');
    const pngPending = page.waitForEvent('download');
    await choose(page, 'PNG transparente');
    const bytes = await readFile(await (await pngPending).path());
    const guideAlpha = await page.evaluate(async (base64) => {
      const image = new Image();
      image.src = 'data:image/png;base64,' + base64;
      await image.decode();
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      ctx.drawImage(image, -620, -470);
      return ctx.getImageData(0, 0, 1, 1).data[3];
    }, bytes.toString('base64'));
    assert.equal(guideAlpha, 0);
    await choose(page, 'Exportar');
    const backupPending = page.waitForEvent('download');
    await choose(page, 'Backup editável');
    transfer = await readFile(await (await backupPending).path());
    const saved = JSON.parse(transfer);
    assert.equal(saved.version, 2);
    assert.equal(saved.layers[0].imagePlacement.role, 'guide');
    assert.equal(saved.layers[0].locked, true);
    assert.deepEqual(errors, []);
  } finally { await context.close(); }

  const engine = process.env.STUDIO_WEBKIT ? await (await import('playwright')).webkit.launch() : browser;
  const receiving = await engine.newContext({ ...devices['iPhone 13'], reducedMotion: 'reduce' });
  try {
    const target = await receiving.newPage();
    target.setDefaultTimeout(6000);
    await target.goto(url);
    await ready(target);
    await choose(target, 'Mais ações do desenho');
    await choose(target, 'Galeria');
    await target.locator('#backup-file').setInputFiles({ name: 'Transferido.lustero', mimeType: 'application/json', buffer: transfer });
    await target.getByRole('dialog').waitFor({ state: 'hidden' });
    await ready(target);
    assert.ok((await pixelAt(target, 620, 470))[3] > 60);
    await choose(target, 'Mais ações do desenho');
    await choose(target, 'Galeria');
    await choose(target, 'Novo a partir de imagem');
    await importFixture(target, 'Estudo da imagem.png');
    await choose(target, 'Criar projeto');
    await target.getByRole('dialog').waitFor({ state: 'hidden' });
    await ready(target);
    assert.equal(await target.locator('#dimensions').textContent(), '160 × 96 px');
    assert.deepEqual(await pixelAt(target, 120, 45), [38, 90, 196, 255]);
  } finally {
    await receiving.close();
    if (engine !== browser) await engine.close();
  }
});

test('toque e gestos em tela com dimensões de iPhone, em retrato e paisagem', async () => {
  const { context, page, errors } = await open({ ...devices['iPhone 13'], defaultBrowserType: 'chromium', reducedMotion: 'reduce' });
  try {
    assert.equal(await page.locator('#inspector').isVisible(), false);
    if (process.env.STUDIO_MOBILE_SCREENSHOT) await page.screenshot({ path: process.env.STUDIO_MOBILE_SCREENSHOT });
    const { x, y, width, height } = await page.locator('#paper').boundingBox();
    const cdp = await context.newCDPSession(page);
    const point = (dx, dy, id = 0) => ({ x: x + width * dx, y: y + height * dy, id });
    const send = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
    await send('touchStart', point(.2, .4));
    for (let index = 1; index <= 12; index++) await send('touchMove', point(.2 + index * .04, .4 + index * .01));
    await send('touchEnd');
    const art = await opaquePixels(page);
    assert.ok(art > 4000);
    await choose(page, 'Configurações');
    await page.locator('summary').getByText('Gestos', { exact: true }).click();
    await page.getByRole('checkbox', { name: /Anular com toque de dois dedos/ }).check();
    await choose(page, 'Fechar');
    await send('touchStart', point(.32, .55));
    await send('touchStart', point(.32, .55), point(.59, .55, 1));
    await send('touchEnd');
    assert.equal(await opaquePixels(page), 0);
    await page.getByRole('button', { name: 'Refazer', exact: true }).tap();
    assert.equal(await opaquePixels(page), art);
    const transform = await page.locator('#paper').evaluate((element) => element.style.transform);
    await send('touchStart', point(.4, .48));
    await send('touchStart', point(.4, .48), point(.61, .49, 1));
    await send('touchMove', point(.24, .35), point(.83, .65, 1));
    await send('touchEnd');
    assert.equal(await opaquePixels(page), art, 'o segundo dedo cancela a tinta provisória');
    assert.notEqual(await page.locator('#paper').evaluate((element) => element.style.transform), transform);
    assert.ok((await page.locator('#paper').boundingBox()).width > width * 1.25);

    await page.getByRole('button', { name: 'Ajustes e camadas' }).tap();
    assert.equal(await page.locator('#inspector').isVisible(), true);
    await page.setViewportSize({ width: 844, height: 390 });
    await choose(page, 'Enquadrar tela');
    assert.ok((await page.locator('#stage').boundingBox()).height > 200);
    assert.equal(await opaquePixels(page), art);
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
});

test('manifesto instalável, subdiretório, offline e atualização sem perder projetos', async () => {
  const profile = await mkdtemp(join(tmpdir(), 'lustero-pwa-'));
  const context = await chromium.launchPersistentContext(profile, {
    executablePath: process.env.CHROMIUM_EXECUTABLE, args: ['--no-sandbox'], reducedMotion: 'reduce'
  });
  try {
    const [page] = context.pages();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error));
    await page.goto(url);
    await ready(page);
    const session = await context.newCDPSession(page);
    const manifestInfo = await session.send('Page.getAppManifest');
    assert.equal(manifestInfo.url ?? manifestInfo.manifest?.manifestUrl, url + 'manifest.webmanifest');
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
    const installability = await session.send('Page.getInstallabilityErrors');
    assert.deepEqual(installability.installabilityErrors, []);
    const manifest = await (await page.request.get(url + 'manifest.webmanifest')).json();
    assert.equal(manifest.start_url, './');
    assert.equal(manifest.display, 'standalone');
    const videoRange = await page.evaluate(() => fetch('./assets/vinheta.mp4', { headers: { Range: 'bytes=0-99' } })
      .then(async (response) => [response.status, (await response.arrayBuffer()).byteLength]));
    assert.deepEqual(videoRange, [206, 100]);

    await stroke(page);
    await ready(page);
    const art = await opaquePixels(page);
    await context.setOffline(true);
    await page.reload();
    await ready(page);
    assert.equal(await opaquePixels(page), art);
    await stroke(page, [.25, .3], [.75, .3]);
    await ready(page);
    const connectedArt = await opaquePixels(page);
    assert.ok(connectedArt > art);

    await context.setOffline(false);
    workerVersion = '0.4.1-test';
    await page.evaluate(async () => (await navigator.serviceWorker.ready).update());
    await page.waitForFunction(async () => Boolean((await navigator.serviceWorker.ready).waiting));
    await page.close();
    const next = await context.newPage();
    await next.goto(url);
    await ready(next);
    await next.waitForFunction(async () => {
      const keys = await caches.keys();
      return keys.includes('lustero-studio-0.4.1-test-root-1') && !keys.includes('lustero-studio-0.5.0-alpha.9-root-1');
    });
    assert.equal(await opaquePixels(next), connectedArt);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
    await rm(profile, { recursive: true, force: true });
  }
});

const control = (page, name) => page.getByRole('button', { name, exact: true });
async function choose(page, name) {
  if (name === 'Cor') {
    if (await page.locator('#color-panel').isVisible()) return;
    return control(page, 'Abrir painel de cores').click();
  }
  if (name === 'Camadas' && await page.locator('#layers-panel').isVisible()) return;
  const target = control(page, name);
  if (!await target.isVisible()) {
    if (['Conta-gotas', 'Formas', 'Objetos e nós', 'Transformação', 'Mão', 'Gradiente', 'Réguas e guias', 'Alternar entre pincel e borracha', 'Tutorial da ferramenta', 'Ajuda'].includes(name)) {
      if (!await page.locator('#extra-tools').isVisible()) await control(page, 'Mais ferramentas').click();
    } else if (['Enquadrar tela', 'Diminuir zoom', 'Aumentar zoom', 'Girar tela 15 graus'].includes(name)) {
      if (!await page.locator('#view-controls').isVisible()) {
        await control(page, 'Mais ferramentas').click();
        await control(page, 'Visualização').click();
      }
    } else if (['Editar pincel', 'Favoritar pincel', 'Pattern Studio', 'Brush Exchange', 'Prancha de pincéis PNG'].includes(name)) {
      if (!await page.locator('#brush-panel').isVisible()) await control(page, 'Biblioteca de pincéis').click();
    }
  }
  return target.click();
}

async function enableSmart(page) {
  await choose(page, 'Configurações');
  await page.locator('summary').getByText('Desenho', { exact: true }).click();
  await page.getByRole('combobox', { name: 'Correção de formas' }).selectOption('hold');
  await choose(page, 'Fechar');
}

async function roughEllipse(page, center, radii, angle = 0) {
  const paper = await page.locator('#paper').boundingBox();
  const point = (index) => {
    const t = index / 38 * Math.PI * 2;
    const u = (radii[0] + Math.sin(t * 17) * 1.3 + Math.cos(t * 6) * 2.3) * Math.cos(t);
    const v = (radii[1] + Math.sin(t * 11) * 1.7) * Math.sin(t);
    return [paper.x + center[0] + u * Math.cos(angle) - v * Math.sin(angle),
      paper.y + center[1] + u * Math.sin(angle) + v * Math.cos(angle)];
  };
  await page.mouse.move(...point(0));
  await page.mouse.down();
  for (let index = 1; index <= 38; index++) await page.mouse.move(...point(index));
  await control(page, 'Aplicar').waitFor();
  await page.mouse.up();
}

async function sample(page, x, y) {
  return page.locator('#artwork').evaluate((canvas, coordinates) => {
    const { width, height } = canvas;
    return [...canvas.getContext('2d').getImageData(coordinates[0] * width, coordinates[1] * height, 1, 1).data];
  }, [x, y]);
}

test('biblioteca com 25 amostras reais, configurações, favoritos e prancha PNG', async () => {
  const { context, page, errors } = await open();
  try {
    const signatures = await page.evaluate(async () => {
      const { presets, stampFor } = await import('./brushes.js');
      const { studioPresets } = await import('./brush-collection.js');
      const { makeCanvas, Trail } = await import('./engine.js');
      const signatures = [];
      for (const [key, item] of Object.entries(presets).filter(([key]) => !Object.hasOwn(studioPresets, key))) {
        const canvas = makeCanvas(320, 120);
        const source = makeCanvas(320, 120);
        const sourceContext = source.getContext('2d');
        sourceContext.fillStyle = '#f28320';
        sourceContext.fillRect(10, 25, 80, 80);
        const ctx = canvas.getContext('2d');
        const start = { x: 35, y: 65, time: 0 };
        const trail = new Trail(ctx, start, { color: '#451c39', size: item.size, smoothing: item.smoothing, scale: 1, source }, item);
        for (let i = 1; i <= 82; i++) {
          trail.move({ x: 35 + i * 3, y: 62 + 19 * Math.sin(i / 13), time: i * (1 + i / 23) }, i === 82);
        }
        const stamp = stampFor(item, '#451c39');
        const stampCtx = stamp.getContext('2d');
        const tip = stampCtx.getImageData(0, 0, stamp.width, stamp.height).data;
        const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
        let hash = 5381;
        let area = 0;
        let feathered = 0;
        for (let j = 3; j < pixels.length; j += 4) {
          hash = (Math.imul(hash, 33) ^ pixels[j]) >>> 0;
          if (pixels[j]) area++;
        }
        for (let j = 3; j < tip.length; j += 4) if (tip[j] > 0 && tip[j] < 238) feathered++;
        signatures.push({ key, hash, area, feathered });
      }
      return signatures;
    });
    assert.equal(signatures.length, 25);
    assert.equal(new Set(signatures.map((item) => item.hash)).size, 25);
    assert.ok(signatures.every((item) => item.area > 60));
    assert.ok(signatures.find((item) => item.key === 'aero').feathered > signatures.find((item) => item.key === 'tecnica').feathered * 4);

    if (!await page.locator('#brush-panel').isVisible()) await choose(page, 'Biblioteca de pincéis');
    await page.getByRole('combobox', { name: 'Categoria de pincéis' }).selectOption('Pintura');
    await choose(page, 'Aquarela simulada');
    await choose(page, 'Favoritar pincel');
    await page.getByRole('combobox', { name: 'Categoria de pincéis' }).selectOption('Favoritos');
    await control(page, 'Aquarela simulada').waitFor();
    await choose(page, 'Editar pincel');
    await page.getByLabel('Nome', { exact: true }).fill('Lavagem de teste');
    await page.getByLabel('Granulação', { exact: true }).fill('87');
    await choose(page, 'Salvar como pincel');
    await control(page, 'Lavagem de teste').waitFor();
    await page.reload();
    await ready(page);
    assert.equal(await page.locator('#brush-label').textContent(), 'Lavagem de teste');

    const download = page.waitForEvent('download');
    await choose(page, 'Prancha de pincéis PNG');
    const plate = await download;
    assert.equal(plate.suggestedFilename(), 'lustero-prancha-de-pinceis.png');
    const png = await readFile(await plate.path());
    const count = await page.evaluate(async () => Object.keys((await import('./brushes.js')).presets).length);
    assert.equal(png.readUInt32BE(16), 1539);
    assert.equal(png.readUInt32BE(20), 166 + Math.ceil(count / 3) * 126);
    if (process.env.STUDIO_BRUSH_SHEET) await plate.saveAs(process.env.STUDIO_BRUSH_SHEET);
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
});

test('cores livres, alfa, paletas e gradientes em produção', async () => {
  const { context, page, errors } = await open();
  try {
    await choose(page, 'Cor');
    const hex = page.getByRole('textbox', { name: 'Hexadecimal' });
    await hex.fill('#DF160E80');
    await hex.press('Tab');
    assert.equal(await page.getByRole('slider', { name: 'Alfa' }).inputValue(), '50');
    await choose(page, 'Favoritar cor');
    await choose(page, 'Editar cor secundária');
    await hex.fill('#1338DC');
    await hex.press('Tab');
    await choose(page, 'Trocar cores');
    await choose(page, 'Editar cor primária');
    assert.equal(await hex.inputValue(), '#1338DC');
    await page.locator('#color-model').selectOption('HSV');
    assert.ok(+await page.getByLabel('S', { exact: true }).inputValue() > 70);
    await choose(page, 'Gradiente');
    await stroke(page, [.25, .5], [.75, .5]);
    const start = await sample(page, .15, .4);
    const end = await sample(page, .85, .4);
    assert.ok(start[2] > 200 && start[3] === 255);
    assert.ok(end[0] > 200 && Math.abs(end[3] - 128) < 4);
    await page.getByRole('combobox', { name: 'Tipo de gradiente' }).selectOption('radial');
    await choose(page, 'Desfazer');
    await stroke(page, [.5, .5], [.7, .5]);
    assert.ok((await sample(page, .5, .5))[2] > 200);
    assert.ok((await sample(page, .15, .4))[0] > 200);

    await choose(page, 'Gerenciar paletas');
    await choose(page, 'Criar paleta');
    await page.getByLabel('Nome da paleta').fill('Pintura local');
    await page.getByLabel('Cores HEX separadas por espaço').fill('#B7302B #ECC47AFF #25838D');
    await choose(page, 'Salvar paleta');
    assert.equal(await page.locator('#palette .swatch').count(), 3);
    await choose(page, 'Gerenciar paletas');
    const downloaded = page.waitForEvent('download');
    await choose(page, 'Exportar paletas');
    const palette = await downloaded;
    const document = JSON.parse(await readFile(await palette.path(), 'utf8'));
    assert.equal(document.palettes[0].name, 'Pintura local');
    await page.locator('#palette-file').setInputFiles({ name: 'paletas.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(document)) });
    await page.waitForFunction(() => [...window.document.querySelector('#palette-name').options].some((entry) => entry.value === 'Pintura local 2'));
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
});

test('círculos e elipses imperfeitos, edição de nós, transformação, SVG e recuperação vetorial', async () => {
  const { context, page, errors } = await open();
  try {
    await enableSmart(page);
    await roughEllipse(page, [172, 146], [66, 63], .2);
    await page.locator('#mode-bar .mode-note').getByText('Círculo', { exact: true }).waitFor();
    await choose(page, 'Aplicar');
    await roughEllipse(page, [400, 260], [107, 57], .39);
    await page.locator('#mode-bar .mode-note').getByText('Elipse', { exact: true }).waitFor();
    await choose(page, 'Ajustar');
    await page.getByLabel('Posição X', { exact: true }).fill('835');
    await page.getByLabel('Altura', { exact: true }).fill('218');
    await page.getByLabel('Rotação (°)', { exact: true }).fill('28');
    await page.getByLabel('Preencher', { exact: true }).check();
    await page.getByLabel('Cor de preenchimento').fill('#f1564b');
    await choose(page, 'Aplicar ajustes');
    await choose(page, 'Ajustar');
    await choose(page, 'Converter em caminho');
    await choose(page, 'Fechar');
    const handle = page.locator('[data-handle="node"]').first();
    const position = await handle.boundingBox();
    await page.mouse.move(position.x + position.width / 2, position.y + position.height / 2);
    await page.mouse.down();
    await page.mouse.move(position.x + position.width / 2 + 22, position.y + position.height / 2 + 10, { steps: 5 });
    await page.mouse.up();
    await choose(page, 'Ajustar');
    await choose(page, 'Adicionar nó');
    assert.equal(await page.locator('[data-handle="node"]').count(), 9);
    await choose(page, 'Aplicar');
    assert.ok((await sample(page, 835 / 1280, .54))[0] > 150);

    await choose(page, 'Exportar');
    let pending = page.waitForEvent('download');
    await choose(page, 'SVG vetorial');
    const vector = await pending;
    const markup = await readFile(await vector.path(), 'utf8');
    assert.equal(markup.match(/<path /g).length, 2);
    assert.match(markup, /#f1564b/);
    await choose(page, 'Exportar');
    pending = page.waitForEvent('download');
    await choose(page, 'Backup editável');
    const backup = await pending;
    const record = JSON.parse(await readFile(await backup.path(), 'utf8'));
    const vectors = record.layers.flatMap((layer) => layer.objects || []);
    assert.equal(vectors.length, 2);
    assert.equal(vectors[0].kind, 'circle');
    assert.equal(vectors[1].nodes.length, 9);
    assert.equal(vectors[1].kind, 'bezier');
    assert.equal(vectors[1].ry, 109);
    await ready(page);
    await page.reload();
    await ready(page);
    await choose(page, 'Objetos e nós');
    const paper = await page.locator('#paper').boundingBox();
    await page.mouse.click(paper.x + paper.width * 835 / 1280, paper.y + paper.height * .54);
    await control(page, 'Salvar objeto').waitFor();
    assert.equal(await page.locator('[data-handle="node"]').count(), 9);
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
});

test('régua elíptica inclinada, seleção, preenchimento e carregamento de projeto v1', async () => {
  const { context, page, errors } = await open();
  try {
    await page.evaluate(async () => {
      const { download, openDatabase, databaseRequest } = await import('./projects.js');
      const canvas = window.document.createElement('canvas');
      canvas.width = 1280; canvas.height = 960;
      const ctx = canvas.getContext('2d');
      ctx.strokeStyle = '#271832';
      ctx.lineWidth = 12;
      ctx.strokeRect(160, 180, 380, 300);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve));
      const id = 'fixture-v1';
      const db = await openDatabase();
      await databaseRequest(db, 'readwrite', (store) => store.put({
        id, name: 'Projeto da 0.1.0', width: 1280, height: 960, version: 1, format: 'lustero-drawing-studio',
        activeId: 'raster-v1', updated: 17, layers: [{ id: 'raster-v1', name: 'Contorno', opacity: 1, locked: false, visible: true, png: blob }]
      }));
      db.close();
      localStorage.setItem('lustero.lastProject', JSON.stringify(id));
    });
    await page.reload();
    await ready(page);
    await page.getByText('Projeto da 0.1.0', { exact: true }).waitFor();
    await choose(page, 'Cor');
    const hex = page.getByRole('textbox', { name: 'Hexadecimal' });
    await hex.fill('#F5772E');
    await hex.press('Tab');
    await choose(page, 'Seleção');
    await stroke(page, [.14, .2], [.27, .42]);
    await choose(page, 'Balde');
    const paper = await page.locator('#paper').boundingBox();
    await page.mouse.click(paper.x + paper.width * .24, paper.y + paper.height * .35);
    assert.deepEqual(await sample(page, .24, .35), [245, 119, 46, 255]);
    assert.equal((await sample(page, .37, .38))[3], 0);
    await choose(page, 'Seleção');
    await choose(page, 'Editar seleção');
    await choose(page, 'Transformar pixels');
    await page.getByLabel('Deslocamento X').fill('400');
    await choose(page, 'Aplicar transformação');
    assert.equal((await sample(page, .24, .35))[3], 0);
    assert.deepEqual(await sample(page, .24 + 400 / 1280, .35), [245, 119, 46, 255]);
    await choose(page, 'Desfazer');
    assert.deepEqual(await sample(page, .24, .35), [245, 119, 46, 255]);

    await choose(page, 'Réguas e guias');
    await page.getByLabel('Inclinação (°)').fill('27');
    await choose(page, 'Posicionar na tela');
    await choose(page, 'Concluir régua');
    assert.ok(await page.locator('#overlay .guide').count());
    await page.keyboard.press('b');
    const initial = await opaquePixels(page);
    // Begin near the rotated ellipse and draw around its rim.
    const theta = 27 * Math.PI / 180;
    const coords = (index) => {
      const t = index / 18 * Math.PI + .11;
      const x = .3 * Math.cos(t);
      const y = .25 * Math.sin(t);
      return [paper.x + paper.width * (.5 + x * Math.cos(theta) - y * .75 * Math.sin(theta)),
        paper.y + paper.height * (.5 + x * (4 / 3) * Math.sin(theta) + y * Math.cos(theta))];
    };
    await page.mouse.move(...coords(0));
    await page.mouse.down();
    for (let i = 1; i <= 18; i++) await page.mouse.move(...coords(i));
    await page.mouse.up();
    assert.ok(await opaquePixels(page) > initial);
    await choose(page, 'Réguas e guias');
    await choose(page, 'Ocultar guia');
    assert.equal(await page.locator('#overlay .guide').count(), 0);
    await ready(page);
    const art = await opaquePixels(page);
    await page.reload();
    await ready(page);
    assert.equal(await opaquePixels(page), art);
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
});

test('varinha mágica, seleção por cor e fechamento de lacunas', async () => {
  const { context, page, errors } = await open();
  try {
    const result = await page.evaluate(async () => {
      const { makeCanvas } = await import('./engine.js');
      const { flood, regionPath } = await import('./raster.js');
      const canvas = makeCanvas(88, 50);
      const ctx = canvas.getContext('2d');
      const layer = { canvas, ctx };
      ctx.strokeStyle = '#2e1c33';
      ctx.strokeRect(7.5, 7.5, 31, 32);
      ctx.clearRect(21, 7, 3, 1);
      flood(layer, ctx, { x: 20, y: 20 }, '#6540c4', 5, false, null, 3);
      const inside = [...ctx.getImageData(20, 20, 1, 1).data];
      const outside = [...ctx.getImageData(50, 3, 1, 1).data];
      ctx.fillStyle = '#6540c4';
      ctx.fillRect(69, 31, 8, 8);
      const wand = new Path2D(regionPath(ctx, { x: 20, y: 20 }, 5, false));
      const same = new Path2D(regionPath(ctx, { x: 20, y: 20 }, 5, true));
      return { inside, outside, connected: ctx.isPointInPath(wand, 73, 34), matching: ctx.isPointInPath(same, 73, 34) };
    });
    assert.deepEqual(result.inside, [101, 64, 196, 255]);
    assert.deepEqual(result.outside, [0, 0, 0, 0]);
    assert.equal(result.connected, false);
    assert.equal(result.matching, true);
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
});

test('WebKit com viewport do iPhone reabre projetos e edita formas', { skip: !process.env.STUDIO_WEBKIT }, async () => {
  const { webkit } = await import('playwright');
  const engine = await webkit.launch();
  try {
    const context = await engine.newContext({ ...devices['iPhone 13'], reducedMotion: 'reduce' });
    const page = await context.newPage();
    page.setDefaultTimeout(5500);
    const errors = [];
    page.on('pageerror', (error) => errors.push(error));
    if (process.env.DEBUG_STUDIO) {
      page.on('console', (message) => console.log(message.type(), message.text()));
      page.on('pageerror', (error) => console.error(error));
      page.on('requestfailed', (request) => console.error(request.url(), request.failure()));
    }
    await page.goto(url);
    await ready(page);
    await stroke(page, [.22, .6], [.75, .55]);
    const painted = await opaquePixels(page);
    assert.ok(painted > 3500);
    await choose(page, 'Formas');
    await page.getByRole('combobox', { name: 'Tipo de forma' }).selectOption('circle');
    await stroke(page, [.25, .26], [.63, .51]);
    await page.getByRole('button', { name: 'Aplicar', exact: true }).tap();
    await ready(page);
    const withShape = await opaquePixels(page);
    assert.ok(withShape > painted * 2);
    await page.reload();
    await ready(page);
    assert.equal(await opaquePixels(page), withShape);
    await page.getByRole('button', { name: 'Ajustes e camadas', exact: true }).tap();
    if (!await page.locator('#brush-panel').isVisible()) await choose(page, 'Biblioteca de pincéis');
    await page.getByRole('combobox', { name: 'Categoria de pincéis' }).selectOption('Metal');
    await page.getByRole('button', { name: 'Metal líquido', exact: true }).tap();
    await page.getByRole('button', { name: 'Ajustes e camadas', exact: true }).tap();
    await stroke(page, [.20, .17], [.76, .22]);
    await ready(page);
    assert.ok(await opaquePixels(page) > withShape + 8000);
    await page.getByRole('button', { name: 'Configurações', exact: true }).tap();
    await page.getByRole('radio', { name: 'Glass', exact: true }).check();
    await page.getByRole('button', { name: 'Fechar', exact: true }).tap();
    await page.waitForFunction(() => document.querySelector('#brush-library-open picture[data-ready] img')?.currentSrc.includes('/06_PNG_GLASS/'));
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'Glass');
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
    const beforeDisconnect = await opaquePixels(page);
    disconnectServer = true;
    await page.goto(url);
    await ready(page);
    assert.equal(await opaquePixels(page), beforeDisconnect);
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'Glass');
    assert.deepEqual(errors, []);
    await context.close();
  } finally { disconnectServer = false; await engine.close(); }
});

test('materiais de referência têm silhuetas, distribuições e pigmentos realmente distintos', async () => {
  const { context, page, errors } = await open();
  try {
    const painted = await page.evaluate(async () => {
      const { referencePresets } = await import('./brush-collection.js');
      const { makeCanvas, Trail } = await import('./engine.js');
      const result = {};
      for (const [id, brush] of Object.entries(referencePresets)) {
        const canvas = makeCanvas(440, 205);
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        const path = new Trail(ctx, { x: 59, y: 91, time: 0 }, { color: '#522b39', scale: 1, size: 58, smoothing: 24 }, brush);
        for (let i = 1; i <= 68; i++) path.move({ x: 59 + 4.74 * i, y: 91 + 10 * Math.sin(i / 13), time: 8 * i }, i === 68);
        const { data } = ctx.getImageData(0, 0, 440, 205);
        let hash = 733;
        let colored = 0;
        let solid = 0;
        let fall = 0;
        for (let i = 0; i < data.length; i += 4) {
          const alpha = data[i + 3];
          if (!alpha) continue;
          colored++;
          if (alpha > 230) solid++;
          if (i > 121 * 440 * 4 && alpha > 70) fall++;
          for (let c = 0; c < 4; c++) hash = (Math.imul(hash, 33) ^ data[i + c]) >>> 0;
        }
        const samples = ctx.getImageData(225, 60, 1, 64).data;
        const levels = [];
        for (let i = 0; i < samples.length; i += 4) if (samples[i + 3] > 110) levels.push(samples[i]);
        result[id] = { hash, colored, solid, fall, span: Math.max(...levels) - Math.min(...levels) };
      }
      return result;
    });
    assert.equal(Object.keys(painted).length, 26);
    assert.equal(new Set(Object.values(painted).map((brush) => brush.hash)).size, 26);
    assert.ok(Object.values(painted).every((brush) => brush.colored > 300));
    assert.ok(painted.metalLiquid.span > 155);
    assert.ok(painted.metalChrome.span > 155);
    assert.ok(painted.starFill.solid > painted.starOutline.solid * 2.4);
    assert.ok(painted.dripSpray.fall > painted.realSpray.fall + 50, JSON.stringify([painted.dripSpray, painted.realSpray]));
    assert.ok(painted.watercolorGrain.colored > 5 * painted.watercolorGrain.solid);
    assert.deepEqual(errors, []);
    if (process.env.STUDIO_PATTERN_PLATES) {
      for (const [type, fn] of [['reference', 'createReferenceSheet'], ['catalog', 'createBrushSheet'], ['comparison', 'createMaterialComparison']]) {
        const downloaded = page.waitForEvent('download');
        await page.evaluate(async (method) => {
          const canvas = (await import('./brush-panel.js'))[method]();
          const { canvasBlob, download } = await import('./projects.js');
          download(await canvasBlob(canvas), method + '.png');
        }, fn);
        await (await downloaded).saveAs(join(process.env.STUDIO_PATTERN_PLATES, `lustero-${type}.png`));
      }
    }
  } finally { await context.close(); }
});

test('estrelas se distribuem no oval, e padrão editável limita os pixels à seleção', async () => {
  const { context, page, errors } = await open();
  try {
    const distances = await page.evaluate(async () => {
      const { ornamentPositions } = await import('./materials.js');
      const { fromDrag, pathData } = await import('./geometry.js');
      const path = pathData(fromDrag('ellipse', { x: 30, y: 10 }, { x: 250, y: 95 }, {}));
      const marks = ornamentPositions(path, { material: 'star-alt', size: 34, spacing: 60, follows: true }, true);
      return marks.map((p, index) => {
        const q = marks[(index + 1) % marks.length];
        return Math.hypot(p.x - q.x, p.y - q.y);
      });
    });
    assert.ok(distances.length > 14);
    assert.ok(Math.max(...distances) - Math.min(...distances) < 3);

    await choose(page, 'Formas');
    await page.getByRole('combobox', { name: 'Tipo de forma' }).selectOption('ellipse');
    await stroke(page, [.18, .16], [.47, .35]);
    await choose(page, 'Ajustar');
    await page.getByRole('combobox', { name: 'Contorno decorativo' }).selectOption('star-alt');
    await choose(page, 'Aplicar ajustes');
    await choose(page, 'Aplicar');
    await choose(page, 'Exportar');
    const pending = page.waitForEvent('download');
    await choose(page, 'SVG vetorial');
    const svg = await readFile(await (await pending).path(), 'utf8');
    assert.ok(svg.match(/<g transform=/g).length > 10);

    await choose(page, 'Seleção');
    await stroke(page, [.22, .51], [.66, .85]);
    await choose(page, 'Pattern Studio');
    await page.getByLabel('Tipo de padrão', { exact: true }).selectOption('crosshatch');
    await page.getByLabel('Nome da camada').fill('Retícula de teste');
    await page.getByLabel('Rotação (°)', { exact: true }).fill('17');
    await choose(page, 'Criar camada de padrão');
    await ready(page);
    assert.equal((await sample(page, .78, .78))[3], 0);
    await choose(page, 'Camadas');
    await control(page, 'Retícula de teste').waitFor();
    const withPattern = await opaquePixels(page);
    await choose(page, 'Editar camada');
    await choose(page, 'Editar padrão');
    await page.getByLabel('Tipo de padrão', { exact: true }).selectOption('stripes');
    await page.getByLabel('Densidade (%)', { exact: true }).fill('88');
    await choose(page, 'Atualizar camada de padrão');
    const stripes = await opaquePixels(page);
    assert.notEqual(stripes, withPattern);
    await ready(page);
    await page.reload();
    await ready(page);
    assert.equal(await opaquePixels(page), stripes);
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
});

test('Brush Studio grava ponta PNG, exporta .lustbrush e restaura o pacote ZIP', async () => {
  const { context, page, errors } = await open();
  try {
    const png = await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 48;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = 'black';
      ctx.fillRect(3, 4, 29, 9);
      ctx.fillRect(14, 12, 11, 29);
      return canvas.toDataURL('image/png').split(',')[1];
    });
    await choose(page, 'Editar pincel');
    await page.getByLabel('Nome', { exact: true }).fill('Carimbo de prova');
    await page.getByLabel('Autor', { exact: true }).fill('Teste local');
    const file = page.getByLabel('Ponta PNG', { exact: true });
    await file.setInputFiles({ name: 'ponta-teste.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
    await page.getByText('Ponta PNG carregada.', { exact: true }).waitFor();
    const pad = page.getByLabel('Mesa de teste do pincel');
    await pad.click({ position: { x: 45, y: 46 } });
    assert.ok(await pad.evaluate((canvas) => canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data.some((v) => v !== 0)));
    await choose(page, 'Salvar como pincel');
    await choose(page, 'Brush Exchange');
    let pending = page.waitForEvent('download');
    await choose(page, 'Exportar .lustbrush');
    const brush = JSON.parse(await readFile(await (await pending).path()));
    assert.equal(brush.format, 'lustero-brush');
    assert.equal(brush.brush.author, 'Teste local');
    assert.equal(Buffer.from(brush.brush.customTip, 'base64').length, 4096);

    pending = page.waitForEvent('download');
    await choose(page, 'Exportar pacote ZIP');
    const pack = await pending;
    await page.getByLabel('Arquivo de pincel ou imagem QR').setInputFiles({ name: 'colecao.zip', mimeType: 'application/zip', buffer: await readFile(await pack.path()) });
    await page.getByRole('heading', { name: 'Revisar pacote de pincéis' }).waitFor();
    await choose(page, 'Importar selecionados');
    assert.equal(await page.getByRole('button', { name: 'Carimbo de prova', exact: true }).count(), 2);
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
});

test('QR nativo offline exporta e importa configuração com prévia', async () => {
  const { context, page, errors } = await open();
  try {
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
    await context.setOffline(true);
    await choose(page, 'Brush Exchange');
    await choose(page, 'Gerar QR do pincel');
    await page.getByRole('heading', { name: 'QR do pincel', exact: true }).waitFor();
    const pending = page.waitForEvent('download');
    await choose(page, 'Salvar QR PNG');
    const qr = await pending;
    await choose(page, 'Voltar');
    await page.getByLabel('Arquivo de pincel ou imagem QR').setInputFiles({ name: 'nativo.png', mimeType: 'image/png', buffer: await readFile(await qr.path()) });
    await page.getByRole('heading', { name: 'Revisar pincéis do QR' }).waitFor();
    await page.getByText(/Caneta técnica · Lustero Brush Exchange/).waitFor();
    await choose(page, 'Importar selecionados');
    await control(page, 'Caneta técnica').waitFor();
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
});

test('sete referências identificam 14 equivalentes IbisPen pela galeria', { skip: !process.env.STUDIO_IBIS_SAMPLES, timeout: 60000 }, async () => {
  const { context, page, errors } = await open();
  try {
    page.setDefaultTimeout(10000);
    await choose(page, 'Brush Exchange');
    const counts = [5, 1, 1, 1, 3, 1, 2];
    for (let i = 1; i <= counts.length; i++) {
      await page.getByLabel('Arquivo de pincel ou imagem QR').setInputFiles(join(process.env.STUDIO_IBIS_SAMPLES, `${i}-Foto-${i}.jpg`));
      await page.getByRole('heading', { name: 'Revisar pincéis do QR' }).waitFor();
      assert.equal(await page.locator('.exchange-options input:checked').count(), counts[i - 1], `foto ${i}`);
      await choose(page, 'Voltar');
    }
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
});

test('câmera recebe QR de uma fonte simulada e libera a faixa após a leitura', async () => {
  const { context, page, errors } = await open();
  try {
    await choose(page, 'Brush Exchange');
    await choose(page, 'Gerar QR do pincel');
    await page.getByRole('heading', { name: 'QR do pincel', exact: true }).waitFor();
    await page.getByRole('img', { name: 'QR Code do pincel Caneta técnica' }).evaluate((canvas) => {
      const input = document.createElement('canvas');
      input.width = canvas.width;
      input.height = canvas.height;
      const ctx = input.getContext('2d');
      ctx.drawImage(canvas, 0, 0);
      const stream = input.captureStream(5);
      const timer = setInterval(() => ctx.drawImage(canvas, 0, 0), 125);
      Object.defineProperty(navigator.mediaDevices, 'getUserMedia', { value: async (constraints) => {
        if (constraints.audio !== false) throw new Error('O scanner não deve pedir áudio.');
        window.scannerTrack = stream.getVideoTracks()[0];
        const stop = window.scannerTrack.stop.bind(window.scannerTrack);
        window.scannerTrack.stop = () => { clearInterval(timer); stop(); };
        return stream;
      } });
    });
    await choose(page, 'Voltar');
    await choose(page, 'Ler com a câmera');
    await page.getByRole('heading', { name: 'Revisar pincel da câmera' }).waitFor();
    assert.equal(await page.evaluate(() => window.scannerTrack.readyState), 'ended');
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
});

test('biblioteca única, descrições, perfis e ponto de controle recuperável', async () => {
  const { context, page, errors } = await open();
  try {
    const library = control(page, 'Biblioteca de pincéis');
    assert.equal(await library.count(), 1);
    if (await library.getAttribute('aria-expanded') === 'true') await library.click();
    await library.click();
    assert.equal(await library.getAttribute('aria-expanded'), 'true');
    assert.ok((await page.locator('#brush-description').textContent()).length > 8);
    if (!await page.locator('#brush-panel').isVisible()) await choose(page, 'Biblioteca de pincéis');
    await page.getByLabel('Categoria de pincéis').selectOption('Recentes');
    await library.click();
    await stroke(page);
    await choose(page, 'Alternar entre pincel e borracha');
    assert.match(await page.locator('#active-tool').textContent(), /borracha/i);
    await choose(page, 'Tutorial da ferramenta');
    await page.getByRole('heading', { name: 'Tutorial · Borracha', exact: true }).waitFor();
    await choose(page, 'Fechar');
    await choose(page, 'Configurações');
    await page.locator('summary').getByText('Espaço de trabalho', { exact: true }).click();
    await page.getByLabel('Modo de trabalho').selectOption('beginner');
    await choose(page, 'Fechar');
    assert.equal(await page.locator('[data-tool="gradiente"]').isVisible(), false);
    await choose(page, 'Histórico');
    await choose(page, 'Salvar ponto de controle');
    await page.getByText('Ponto de controle salvo na Galeria.', { exact: true }).waitFor();
    await choose(page, 'Fechar');
    await choose(page, 'Desfazer');
    assert.equal(await opaquePixels(page), 0);
    await choose(page, 'Galeria');
    await page.getByRole('button', { name: /Ponto de controle/ }).click();
    await page.waitForFunction(() => document.querySelector('#project-name').textContent.includes('Ponto de controle'));
    await ready(page);
    assert.ok(await opaquePixels(page) > 3000);
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
});

test('liquefação limitada à seleção, anulação exata e referência fora do desenho', async () => {
  const { context, page, errors } = await open();
  try {
    await stroke(page, [.5, .22], [.5, .74]);
    const snapshot = () => page.locator('#artwork').evaluate((canvas) => canvas.toDataURL());
    const original = await snapshot();
    await choose(page, 'Seleção');
    await stroke(page, [.47, .39], [.58, .59]);
    await choose(page, 'Objetos e nós');
    await choose(page, 'Liquefação');
    await choose(page, 'Liquefação · Ajustar');
    await page.getByLabel('Raio (px)').fill('100');
    await choose(page, 'Aplicar ajustes');
    await stroke(page, [.48, .5], [.65, .5]);
    assert.notEqual(await snapshot(), original);
    await choose(page, 'Desfazer');
    assert.equal(await snapshot(), original);
    if (!(await page.locator('#inspector').isVisible())) await choose(page, 'Ajustes e camadas');
    await choose(page, 'Camadas');
    await choose(page, 'Editar camada');
    await choose(page, 'Filtros da camada');
    await page.getByRole('combobox', { name: 'Filtro', exact: true }).selectOption('invert');
    await choose(page, 'Aplicar filtro');
    assert.notEqual(await snapshot(), original);
    await choose(page, 'Desfazer');
    assert.equal(await snapshot(), original);
    await page.locator('#reference-file').setInputFiles(new URL('../docs/assets/icone-192.png', import.meta.url).pathname);
    await page.getByRole('complementary', { name: 'Referência visual' }).waitFor();
    assert.equal(await page.locator('#reference-preview').evaluate((canvas) => canvas.width), 192);
    await choose(page, 'Trocar lado da referência');
    assert.equal(await page.locator('#floating-reference').getAttribute('data-side'), 'start');
    await choose(page, 'Fechar referência');
    assert.equal(await snapshot(), original);
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
});

test('fogo revisado forma um núcleo contínuo e mantém o fogo anterior em Legacy', async () => {
  const { context, page, errors } = await open();
  try {
    const strips = await page.evaluate(async () => {
      const { referencePresets, legacyReferencePresets } = await import('./brush-collection.js');
      const { makeCanvas, Trail } = await import('./engine.js');
      const measures = [];
      for (const id of ['fire01', 'fire02', 'fire03']) {
        const pair = [];
        for (const brush of [referencePresets[id], legacyReferencePresets[id + '-legacy']]) {
          const canvas = makeCanvas(490, 300);
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          const trail = new Trail(ctx, { x: 70, y: 159, time: 0 },
            { color: '#ff6010', scale: 1, size: 59, smoothing: 28 }, brush);
          for (let i = 1; i <= 128; i++) trail.move({ x: 70 + i * 2.8, y: 159 + 18 * Math.sin(i / 27), time: i * 6 }, i === 128);
          let lowest = 300;
          let highest = 0;
          let gaps = 0;
          const { data } = ctx.getImageData(0, 0, 490, 300);
          for (let x = 90; x < 410; x++) {
            let count = 0;
            for (let y = 5; y < 285; y++) {
              const at = (y * 490 + x) * 4;
              if (data[at + 3] > 140 && data[at + 1] >= 128) { count++; highest = Math.max(highest, 159 - y); }
            }
            lowest = Math.min(lowest, count);
            if (!count) gaps++;
          }
          pair.push({ gaps, lowest, highest });
        }
        measures.push(pair);
      }
      return measures;
    });
    assert.ok(strips.every(([revised]) => revised.gaps === 0 && revised.lowest >= 2), JSON.stringify(strips));
    assert.ok(strips.every(([a, b]) => a.lowest !== b.lowest || a.highest !== b.highest));
    assert.ok(strips[0][0].highest > strips[2][0].highest + 12);
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
});

test('o acervo-base mantém 201 funções, dimensões e hashes dos PNGs oficiais', async () => {
  const { artwork, catalog, iconAsset } = await import('../docs/design-system.js');
  const work = JSON.parse(await readFile(new URL('../design-system/icon-system-2/Manifesto.json', import.meta.url), 'utf8'));
  const ids = Object.keys(work.Classic);
  const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
  assert.equal(ids.length, 201);
  assert.equal(catalog.revision, 'work-2-test');
  assert.equal(Object.values(work).reduce((count, theme) => count + Object.keys(theme).length, 0), 804);
  assert.equal(catalog.controls.length, 17);
  assert.equal(ids.filter((id) => catalog.icons[id].approved.includes('Classic')).length, 18);
  assert.equal(iconAsset('unknown', 'Glass', 24, 3), null);
  assert.equal(iconAsset('brush', 'Classic', 32, 2).size, 256);
  assert.equal(iconAsset('brush', 'Dark', 64, 3).size, 256);
  for (const theme of catalog.themes) {
    const index = await readFile(new URL('../docs/' + artwork.integrity[theme].path, import.meta.url));
    assert.equal(digest(index), artwork.integrity[theme].sha256);
    const hashes = JSON.parse(index);
    await Promise.all(ids.map(async (id) => {
      const path = new URL(iconAsset(id, theme, 32, 3).png);
      assert.ok(path.pathname.endsWith('/work-2-test/' + artwork.folders[theme] + '/' + id + '.png'));
      const png = await readFile(path);
      assert.equal(png.readUInt32BE(16), 256, path.pathname);
      assert.equal(png.readUInt32BE(20), 256, path.pathname);
      assert.ok([4, 6].includes(png[25]) || png.includes(Buffer.from('tRNS')));
      assert.equal(digest(png), hashes[id], path.pathname);
    }));
    assert.equal(hashes.sun === hashes['theme-light'], theme === 'Classic');
    assert.notEqual(iconAsset('sun', theme, 32, 3).png, iconAsset('theme-light', theme, 32, 3).png);
    assert.notEqual(catalog.icons.sun.name, catalog.icons['theme-light'].name);
  }
});

test('quatro temas no editor, troca sem perder traços, preferência e Glass durante o desenho', async () => {
  const { context, page, errors } = await open({ viewport: { width: 1366, height: 900 } });
  try {
    const { artwork } = await import('../docs/design-system.js');
    await stroke(page);
    await ready(page);
    const art = await opaquePixels(page);
    assert.ok(art > 0);
    const png = page.locator('#brush-library-open picture img');
    const before = page.url();
    for (const theme of ['Classic', 'Glass', 'Light', 'Dark']) {
      await choose(page, 'Configurações');
      await page.getByRole('radio', { name: theme, exact: true }).check();
      await choose(page, 'Fechar');
      assert.equal(page.url(), before);
      assert.equal(await page.locator('html').getAttribute('data-theme'), theme);
      const folder = artwork.folders[theme];
      await page.waitForFunction((folder) => {
        const image = document.querySelector('#brush-library-open picture img');
        return image?.naturalWidth === 256 && image.currentSrc.includes('/work-2-test/' + folder + '/');
      }, folder);
      for (const [control, icon] of [
        ['#brush-library-open', 'brush-library'], ['#special-tools [data-tool="objetos"]', 'transform'],
        ['#fit', 'center'], ['#quick-brush', 'eraser'], ['[data-pane="layers"]', 'layers']
      ]) {
        const image = page.locator(control + ' picture img');
        const source = await image.getAttribute('src');
        assert.ok(source.includes('/work-2-test/' + folder + '/') && source.endsWith('/' + icon + '.png'), source);
        assert.equal(await page.locator(control + ' i[data-icon] svg').count(), 0);
      }
      assert.equal(await opaquePixels(page), art);
      if (process.env.STUDIO_DESIGN_CAPTURES) {
        await page.screenshot({ path: join(process.env.STUDIO_DESIGN_CAPTURES, theme.toLowerCase() + '-desktop.png') });
      }
    }
    const bounds = await page.locator('#brush-library-open').boundingBox();
    assert.ok(bounds.width >= 44 && bounds.height >= 44);
    assert.ok((await png.getAttribute('src')).includes('/07_PNG_DARK/'));
    await choose(page, 'Configurações');
    await page.getByRole('radio', { name: 'Glass', exact: true }).check();
    await choose(page, 'Fechar');
    const paper = await page.locator('#paper').boundingBox();
    await page.mouse.move(paper.x + paper.width * .35, paper.y + paper.height * .35);
    await page.mouse.down();
    await page.locator('html[data-stroking]').waitFor({ state: 'attached' });
    assert.equal(await page.locator('.editor-dock').evaluate((element) => getComputedStyle(element).backdropFilter), 'none');
    assert.equal(await page.locator('#artwork').evaluate((element) => getComputedStyle(element).backdropFilter), 'none');
    await page.mouse.up();
    await ready(page);
    await page.reload();
    await ready(page);
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'Glass');
    await choose(page, 'Configurações');
    await page.locator('summary').getByText('Acessibilidade', { exact: true }).click();
    await page.getByRole('checkbox', { name: 'Reduzir transparência' }).check();
    await choose(page, 'Fechar');
    assert.equal(await page.locator('.editor-dock').evaluate((element) => getComputedStyle(element).backdropFilter), 'none');
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
});

test('cache de tema completo, variante de 256 px offline e prévia navegável', async () => {
  const { context, page, errors } = await open({ ...devices['iPhone 13'], defaultBrowserType: 'chromium', reducedMotion: 'reduce' });
  try {
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
    await choose(page, 'Configurações');
    await page.getByRole('radio', { name: 'Classic', exact: true }).check();
    await choose(page, 'Baixar tema para uso offline');
    await page.locator('.theme-offline [role=status]').getByText('Classic disponível offline', { exact: true }).waitFor({ timeout: 30000 });
    const cacheItems = await page.evaluate(async () => {
      const cache = await caches.open('lustero-art-work-2-test-Classic');
      return (await cache.keys()).filter((request) => request.url.includes('/05_PNG_CLASSIC/') && request.url.endsWith('.png')).length;
    });
    assert.equal(cacheItems, 201);
    await choose(page, 'Fechar');
    await context.setOffline(true);
    await page.reload();
    await ready(page);
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'Classic');
    await page.waitForFunction(() => document.querySelector('#brush-library-open picture[data-ready] img')?.naturalWidth > 0);
    if (process.env.STUDIO_DESIGN_CAPTURES) {
      await page.screenshot({ path: join(process.env.STUDIO_DESIGN_CAPTURES, 'classic-iphone.png') });
    }
    await page.goto(url + 'review.html?tema=Classic');
    assert.equal(await page.locator('#review-list li').count(), 213);
    await page.goto(url + 'review?tema=Classic&colecao=expansao&tamanho=48');
    assert.equal(await page.getByLabel('Tamanho', { exact: true }).inputValue(), '48');
    assert.equal(await page.locator('#review-list li').count(), 12);
    const expansionItems = await page.evaluate(async () => {
      const cache = await caches.open('lustero-art-work-2-expansion-51-Classic');
      return (await cache.keys()).filter((request) => request.url.endsWith('.png')).length;
    });
    assert.equal(expansionItems, 12);
    await page.getByLabel('Coleção', { exact: true }).selectOption('expansion');
    assert.equal(await page.locator('#review-list li').count(), 12);
    await page.waitForFunction(() => document.querySelector('#review-list i[data-icon="dynamic-ink"] picture[data-ready] img')?.naturalWidth === 256);
    await page.getByLabel('Coleção', { exact: true }).selectOption('all');
    await page.getByRole('searchbox', { name: 'Buscar' }).fill('Luminosidade');
    assert.equal(await page.locator('#review-list li').count(), 1);
    await page.getByLabel('Tamanho', { exact: true }).selectOption('64');
    await page.waitForFunction(() => document.querySelector('#review-list i[data-icon="sun"] picture[data-ready] img')?.naturalWidth > 0);
    await page.getByLabel('Estado', { exact: true }).selectOption('disabled');
    assert.ok(await page.getByRole('button', { name: 'Luminosidade', exact: true }).isDisabled());
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
});

test('área de desenho e alvos essenciais em tablet, Android e iPhone paisagem', async () => {
  for (const [name, viewport, density, touch] of [
    ['ipad-retrato', { width: 820, height: 1180 }, 2, true],
    ['ipad-paisagem', { width: 1180, height: 820 }, 2, true],
    ['android', { width: 360, height: 800 }, 2.75, true],
    ['iphone-paisagem', { width: 844, height: 390 }, 3, true],
  ]) {
    const { context, page, errors } = await open({ viewport, deviceScaleFactor: density, hasTouch: touch });
    try {
      await choose(page, 'Configurações');
      await page.getByRole('radio', { name: 'Glass', exact: true }).check();
      await choose(page, 'Fechar');
      const size = await page.locator('#stage').boundingBox();
      assert.ok(size.width > viewport.width * .63 && size.height > viewport.height * .55, name);
      assert.ok((await page.locator('#brush-library-open').boundingBox()).height >= 44, name);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), viewport.width, name);
      if (process.env.STUDIO_DESIGN_CAPTURES) {
        await page.waitForFunction(() => document.querySelector('#brush-library-open picture[data-ready] img')?.naturalWidth > 0);
        await page.screenshot({ path: join(process.env.STUDIO_DESIGN_CAPTURES, 'glass-' + name + '.png') });
      }
      assert.deepEqual(errors, []);
    } finally { await context.close(); }
  }
});

test('laço poligonal e composição de seleção são usados por uma ferramenta real', async () => {
  const { context, page, errors } = await open();
  try {
    const clickPaper = async (x, y) => {
      const paper = await page.locator('#paper').boundingBox();
      await page.mouse.click(paper.x + paper.width * x, paper.y + paper.height * y);
    };
    await choose(page, 'Seleção');
    await page.getByLabel('Tipo de seleção', { exact: true }).selectOption('polygon');
    for (const vertex of [[.24, .35], [.56, .31], [.41, .72]]) await clickPaper(...vertex);
    await choose(page, 'Fechar laço');
    await choose(page, 'Editar seleção');
    await choose(page, 'Adicionar à seleção');
    await page.getByLabel('Tipo de seleção', { exact: true }).selectOption('rect');
    await stroke(page, [.36, .45], [.73, .63]);
    await choose(page, 'Editar seleção');
    await choose(page, 'Subtrair da seleção');
    await stroke(page, [.45, .49], [.56, .58]);
    await choose(page, 'Balde');
    await clickPaper(.37, .42);
    const alphaAt = (x, y) => page.locator('#artwork').evaluate((canvas, [x, y]) => canvas.getContext('2d')
      .getImageData(Math.floor(x * canvas.width), Math.floor(y * canvas.height), 1, 1).data[3], [x, y]);
    assert.equal(await alphaAt(.36, .43), 255, 'interior do laço');
    assert.equal(await alphaAt(.40, .53), 255, 'união preserva interseção');
    assert.equal(await alphaAt(.66, .52), 255, 'adição fora do laço');
    assert.equal(await alphaAt(.49, .54), 0, 'furo subtraído');
    assert.equal(await alphaAt(.75, .70), 0, 'fora da união');
    await page.keyboard.press('Control+a');
    await choose(page, 'Editar seleção');
    await choose(page, 'Recortar');
    assert.equal(await opaquePixels(page), 0);
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
});

test('ajustes tonais preservam alfa e histórico; luminosidade é ajuste da imagem', async () => {
  const { context, page, errors } = await open();
  try {
    await stroke(page);
    await ready(page);
    const before = await sample(page, 0.5, 0.5);
    await choose(page, 'Camadas');
    await choose(page, 'Editar camada');
    await choose(page, 'Filtros da camada');
    await page.getByRole('combobox', { name: 'Filtro', exact: true }).selectOption('brightness');
    await page.getByRole('slider', { name: 'Intensidade do ajuste', exact: true }).fill('55');
    await choose(page, 'Aplicar filtro');
    const lighter = await sample(page, 0.5, 0.5);
    assert.ok(lighter[0] > before[0] + 60);
    assert.equal(lighter[3], before[3]);
    await choose(page, 'Desfazer');
    assert.deepEqual(await sample(page, 0.5, 0.5), before);
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
});

test('cabeçalho compacto, ajustes do pincel e opções do papel funcionam no iPhone emulado', async () => {
  const { context, page, errors } = await open({ ...devices['iPhone 13'], defaultBrowserType: 'chromium' });
  try {
    const header = await page.locator('.masthead').boundingBox();
    assert.ok(header.height <= 54);
    for (const id of ['undo', 'redo', 'toggle-inspector', 'settings', 'header-more']) {
      const size = await page.locator('#' + id).boundingBox();
      assert.ok(size.height >= 44 && size.width >= 44, id);
    }
    assert.equal(await page.locator('#gallery').isVisible(), false);
    await choose(page, 'Mais ações do desenho');
    await choose(page, 'Galeria');
    assert.equal(await page.locator('#header-more').getAttribute('aria-expanded'), 'false');
    await choose(page, 'Fechar');

    await choose(page, 'Ajustes rápidos do pincel');
    const width = page.getByLabel('Espessura do pincel');
    await width.focus();
    await width.press('End');
    assert.equal(await page.locator('#size').inputValue(), '200');
    await choose(page, 'Fechar');
    assert.equal(await page.locator('#inspector').isVisible(), false);
    await stroke(page);
    await ready(page);
    const art = await opaquePixels(page);
    await choose(page, 'Configurações');
    assert.equal(await page.getByRole('link', { name: 'Avaliar os ícones dos quatro temas' }).count(), 0);
    await page.locator('summary').getByText('Aparência', { exact: true }).click();
    await page.getByRole('checkbox', { name: 'Mostrar pontos ao redor do papel' }).check();
    await choose(page, 'Fechar');
    assert.equal(await opaquePixels(page), art);
    await page.reload();
    await ready(page);
    assert.equal(await page.locator('html[data-desk-grid]').count(), 1);
    assert.equal(await opaquePixels(page), art);
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
});

test('manifesto adulterado não marca tema offline e a ausência de PNG registra fallback', async () => {
  const { context, page } = await open({ serviceWorkers: 'block' });
  try {
    await context.route('**/05_PNG_CLASSIC/integrity.json', (route) => route.fulfill({ json: { 'brush-library': 'invalido' } }));
    const rejected = await page.evaluate(async () => {
      const { downloadTheme, themeIsOffline } = await import('./design-system.js');
      try { await downloadTheme('Classic'); }
      catch (error) { return { message: error.message, ready: await themeIsOffline('Classic') }; }
    });
    assert.deepEqual(rejected, { message: 'O manifesto do tema falhou na verificação de integridade.', ready: false });
    const asset = '**/05_PNG_CLASSIC/brush-library.png';
    await context.route(asset, (route) => route.abort());
    await choose(page, 'Configurações');
    await page.getByRole('radio', { name: 'Classic', exact: true }).check();
    await choose(page, 'Fechar');
    const icon = page.locator('#brush-library-open i');
    await icon.locator('svg').waitFor();
    assert.equal(await icon.getAttribute('data-art-fallback'), 'arte-indisponível');
    const fallback = await page.evaluate(async () => (await import('./icons.js')).iconFallbacks());
    assert.ok(fallback.some(({ id, theme, reason, file, area, replacement }) =>
      id === 'brush-library' && theme === 'Classic' && reason === 'arte-indisponível' &&
      file === '05_PNG_CLASSIC/brush-library.png' && area === 'Ferramentas de desenho' && replacement === 'SVG provisório'));
    await context.unroute(asset);
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await icon.locator('picture[data-ready]').waitFor();
    assert.equal(await icon.locator('svg').count(), 0);
  } finally { await context.close(); }
});

test('galeria filtra nomes e exporta JPEG e WebP sem modificar os pixels do projeto', async () => {
  const { context, page, errors } = await open();
  try {
    await choose(page, 'Sem título');
    await page.getByRole('textbox', { name: 'Nome' }).fill('Ébano');
    await choose(page, 'Salvar nome');
    await stroke(page);
    await ready(page);
    const art = await opaquePixels(page);
    await choose(page, 'Galeria');
    const search = page.getByRole('searchbox', { name: 'Buscar desenhos' });
    await search.fill('outra');
    await page.getByText('Nenhum desenho corresponde à busca.').waitFor();
    await search.fill('ebano');
    await page.locator('.gallery-list').getByRole('button', { name: /Ébano/ }).waitFor();
    await page.getByRole('combobox', { name: 'Ordenar por' }).selectOption('name');
    await choose(page, 'Fechar');
    for (const [label, extension, magic, alpha] of [
      ['JPEG com papel', '.jpg', 'ffd8', 255], ['WebP transparente', '.webp', '52494646', 0]
    ]) {
      await choose(page, 'Exportar');
      const quality = page.getByRole('slider', { name: /Qualidade de JPEG e WebP/ });
      await quality.focus();
      await quality.press('Home');
      // Chromium can defer native JPEG/WebP encoding when the page is busy.
      const pending = page.waitForEvent('download', { timeout: 15000 });
      await choose(page, label);
      const file = await pending;
      assert.ok(file.suggestedFilename().endsWith(extension));
      const bytes = await readFile(await file.path());
      assert.ok(bytes.toString('hex', 0, 4).startsWith(magic));
      const corner = await page.evaluate(async ({ label, base64 }) => {
        const mime = label.startsWith('JPEG') ? 'image/jpeg' : 'image/webp';
        const image = await createImageBitmap(await (await fetch('data:' + mime + ';base64,' + base64)).blob());
        const pixels = document.createElement('canvas').getContext('2d');
        pixels.drawImage(image, 0, 0);
        image.close();
        return pixels.getImageData(0, 0, 1, 1).data[3];
      }, { label, base64: bytes.toString('base64') });
      assert.equal(corner, alpha);
    }
    assert.equal(await opaquePixels(page), art);
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
});

async function addBlank(page) {
  await choose(page, 'Adicionar camada');
  await choose(page, 'Camada vazia');
}

async function nameLayer(page, name) {
  await choose(page, 'Editar camada');
  await choose(page, 'Renomear');
  await page.getByRole('textbox', { name: 'Nome' }).fill(name);
  await choose(page, 'Salvar nome');
}

async function inkColor(page, hex) {
  await choose(page, 'Cor');
  const color = page.getByRole('textbox', { name: 'Hexadecimal' });
  await color.fill(hex);
  await color.press('Tab');
}

async function roughCurve(page) {
  const paper = await page.locator('#paper').boundingBox();
  const point = (i) => {
    const t = i / 36;
    return [paper.x + paper.width * (.22 + .54 * t),
      paper.y + paper.height * (.48 + .17 * Math.sin(t * Math.PI * 2) + .007 * Math.sin(i * 2.1))];
  };
  await page.mouse.move(...point(0));
  await page.mouse.down();
  for (let index = 1; index <= 36; index++) await page.mouse.move(...point(index));
  await page.getByText('Curva orgânica', { exact: true }).waitFor();
  await page.mouse.up();
}

test('Smart Stroke conserva perfis e Smart Curve permite manter o traço ou editar o vetor', async () => {
  const { context, page, errors } = await open();
  try {
    await choose(page, 'Ajustes rápidos do pincel');
    await page.locator('summary').getByText('Perfis e alcance', { exact: true }).click();
    await page.getByLabel('Perfil de estabilização').selectOption('strong');
    assert.equal(await page.getByLabel('Intensidade do Smart Stroke').inputValue(), '75');
    await page.getByLabel('Aplicação').selectOption('brush');
    await page.getByLabel('Perfil de estabilização').selectOption('light');
    assert.equal(await page.getByLabel('Intensidade do Smart Stroke').inputValue(), '25');
    await choose(page, 'Fechar');
    await page.reload();
    await ready(page);
    await choose(page, 'Ajustes rápidos do pincel');
    assert.equal(await page.getByLabel('Intensidade do Smart Stroke').inputValue(), '25');
    await choose(page, 'Fechar');
    await choose(page, 'Configurações');
    await page.locator('summary').getByText('Desenho', { exact: true }).click();
    await page.getByLabel('Suavizar curvas orgânicas ao manter o dedo pressionado').check();
    await page.getByLabel('Retenção para Smart Shape e Smart Curve (ms)').fill('300');
    await choose(page, 'Fechar');
    await roughCurve(page);
    await choose(page, 'Cancelar');
    assert.equal(await opaquePixels(page), 0);
    await roughCurve(page);
    await choose(page, 'Manter à mão livre');
    assert.ok(await opaquePixels(page) > 1000);
    await choose(page, 'Desfazer');
    assert.equal(await opaquePixels(page), 0);
    await roughCurve(page);
    assert.ok(await page.locator('[data-handle="node"]').count() > 3);
    if (process.env.STUDIO_ORDER49_CAPTURES) {
      await page.screenshot({ path: join(process.env.STUDIO_ORDER49_CAPTURES, 'curva-organica.png'), animations: 'disabled' });
    }
    await choose(page, 'Aplicar');
    await choose(page, 'Objetos e nós');
    const paper = await page.locator('#paper').boundingBox();
    await page.mouse.click(paper.x + paper.width * .49, paper.y + paper.height * .48);
    await choose(page, 'Ajustar');
    await page.getByRole('spinbutton', { name: 'Espessura', exact: true }).fill('24');
    await choose(page, 'Aplicar ajustes');
    await choose(page, 'Salvar objeto');
    await choose(page, 'Exportar');
    const download = page.waitForEvent('download');
    await choose(page, 'SVG vetorial');
    const svg = await readFile(await (await download).path(), 'utf8');
    assert.match(svg, /stroke-width="24"/);
    assert.match(svg, / C/);
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
});

test('recortes acumulam camadas e a máscara de alfa sobrevive ao backup e à transferência', async () => {
  const { context, page, errors } = await open();
  let backup;
  try {
    await choose(page, 'Camadas');
    await nameLayer(page, 'Base');
    await choose(page, 'Ajustes rápidos do pincel');
    await page.getByLabel('Espessura do pincel').fill('145');
    await choose(page, 'Fechar');
    await stroke(page, [.30, .5], [.62, .5]);
    await addBlank(page);
    await nameLayer(page, 'Sombras');
    await inkColor(page, '#ae305e');
    await choose(page, 'Camadas');
    await stroke(page, [.13, .5], [.80, .5]);
    assert.ok((await sample(page, .16, .5))[3] > 245);
    await choose(page, 'Editar camada');
    await choose(page, 'Recortar na camada abaixo');
    await choose(page, 'Fechar');
    assert.equal((await sample(page, .16, .5))[3], 0);
    assert.ok((await sample(page, .40, .5)).every((value, index) => Math.abs(value - [174, 48, 94, 255][index]) <= 2));
    await addBlank(page);
    await nameLayer(page, 'Luz');
    await inkColor(page, '#3672be');
    await choose(page, 'Camadas');
    await choose(page, 'Editar camada');
    await choose(page, 'Recortar na camada abaixo');
    await choose(page, 'Fechar');
    await stroke(page, [.14, .5], [.84, .5]);
    assert.ok((await sample(page, .40, .5)).every((value, index) => Math.abs(value - [54, 114, 190, 255][index]) <= 2));
    assert.equal((await sample(page, .78, .5))[3], 0);
    await choose(page, 'Base');
    await choose(page, 'Editar camada');
    await choose(page, 'Máscara de camada');
    await choose(page, 'Criar máscara');
    await choose(page, 'Editar máscara');
    await stroke(page, [.40, .48], [.42, .52]);
    await choose(page, 'Concluir máscara');
    assert.equal((await sample(page, .41, .5))[3], 0);
    assert.equal((await sample(page, .57, .5))[3], 255);
    await choose(page, 'Editar camada');
    await choose(page, 'Máscara de camada');
    await choose(page, 'Desativar máscara');
    assert.equal((await sample(page, .41, .5))[3], 255);
    await choose(page, 'Ativar máscara');
    assert.equal((await sample(page, .41, .5))[3], 0);
    await choose(page, 'Fechar');
    await choose(page, 'Organizar');
    await page.getByLabel('Selecionar camada Sombras', { exact: true }).check();
    await page.getByLabel('Selecionar camada Luz', { exact: true }).check();
    await choose(page, 'Criar grupo');
    await page.getByLabel('Nome do grupo', { exact: true }).fill('Arte-final');
    await choose(page, 'Agrupar camadas');
    await choose(page, 'Arte-final');
    await page.getByLabel('Opacidade do grupo (%)').fill('50');
    await choose(page, 'Salvar grupo');
    assert.ok(Math.abs((await sample(page, .57, .5))[3] - 128) <= 1);
    await choose(page, 'Recolher Arte-final');
    assert.equal(await page.getByRole('button', { name: 'Sombras', exact: true }).count(), 0);
    await choose(page, 'Expandir Arte-final');
    await choose(page, 'Arte-final');
    await choose(page, 'Ocultar grupo');
    assert.equal(await opaquePixels(page), 0);
    await choose(page, 'Mostrar grupo');
    await choose(page, 'Fechar');
    if (process.env.STUDIO_ORDER49_CAPTURES) {
      await page.screenshot({ path: join(process.env.STUDIO_ORDER49_CAPTURES, 'camadas-e-mascara.png'), animations: 'disabled' });
    }
    await choose(page, 'Exportar');
    const pending = page.waitForEvent('download', { timeout: 15000 });
    await choose(page, 'Backup editável');
    backup = await readFile(await (await pending).path());
    const record = JSON.parse(backup);
    assert.equal(record.version, 2);
    assert.equal(record.groups[0].name, 'Arte-final');
    assert.equal(record.layers.filter(layer => layer.clipped).length, 2);
    assert.equal(record.layers[0].mask.enabled, true);
    assert.ok(record.layers[0].mask.png.startsWith('data:image/png;base64,'));
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
  const targetEngine = process.env.STUDIO_WEBKIT ? await (await import('playwright')).webkit.launch() : browser;
  const receiving = await targetEngine.newContext({ viewport: { width: 1180, height: 820 } });
  try {
    const target = await receiving.newPage();
    await target.goto(url);
    await ready(target);
    await choose(target, 'Galeria');
    await target.locator('#backup-file').setInputFiles({ name: 'Arte-final.lustero', mimeType: 'application/json', buffer: backup });
    await target.getByRole('dialog').waitFor({ state: 'hidden' });
    await ready(target);
    assert.equal((await sample(target, .41, .5))[3], 0);
    assert.ok(Math.abs((await sample(target, .57, .5))[3] - 128) <= 1);
    await choose(target, 'Camadas');
    await choose(target, 'Sombras');
    await choose(target, 'Editar camada');
    await choose(target, 'Desativar recorte');
    await choose(target, 'Fechar');
    assert.ok((await sample(target, .16, .5))[3] > 100);
  } finally {
    await receiving.close();
    if (targetEngine !== browser) await targetEngine.close();
  }
});

test('balde expande a cor sob o contorno de uma camada de referência independente', async () => {
  const { context, page, errors } = await open();
  try {
    await choose(page, 'Camadas');
    await nameLayer(page, 'Cor base');
    await addBlank(page);
    await nameLayer(page, 'Contorno');
    await stroke(page, [.30, .30], [.66, .30]);
    await stroke(page, [.66, .30], [.66, .66]);
    await stroke(page, [.66, .66], [.30, .66]);
    await stroke(page, [.30, .66], [.30, .30]);
    await choose(page, 'Ocultar Contorno');
    await choose(page, 'Cor base');
    await inkColor(page, '#c65a40');
    await choose(page, 'Balde');
    await choose(page, 'Ajustes do balde');
    await page.getByLabel('Camada de referência').selectOption({ label: 'Contorno' });
    await page.getByLabel('Expandir preenchimento (0–8 px)').fill('4');
    await page.getByLabel('Suavizar borda do preenchimento').check();
    await choose(page, 'Salvar ajustes');
    const paper = await page.locator('#paper').boundingBox();
    await page.mouse.click(paper.x + paper.width * .49, paper.y + paper.height * .48);
    assert.deepEqual(await sample(page, .49, .48), [198, 90, 64, 255]);
    assert.equal((await sample(page, .1, .49))[3], 0);
    await choose(page, 'Desfazer');
    assert.equal(await opaquePixels(page), 0);
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
});

test('borracha usa a textura real do pincel sem editar o preset', async () => {
  const { context, page, errors } = await open();
  try {
    await choose(page, 'Gradiente');
    await stroke(page);
    if (!(await page.locator('#brush-search').isVisible())) await choose(page, 'Biblioteca de pincéis');
    if (!await page.locator('#brush-panel').isVisible()) await choose(page, 'Biblioteca de pincéis');
    await page.getByRole('searchbox', { name: 'Buscar pincéis' }).fill('Carvão');
    await choose(page, 'Carvão');
    await choose(page, 'Ajustes rápidos do pincel');
    await page.getByLabel('Espessura do pincel').fill('160');
    await choose(page, 'Usar pincel como borracha');
    await stroke(page);
    const alphas = await page.locator('#artwork').evaluate(canvas => {
      const values = canvas.getContext('2d').getImageData(canvas.width * .41, canvas.height * .45, 160, 96).data;
      const set = new Set();
      for (let i = 3; i < values.length; i += 4) set.add(values[i]);
      return set.size;
    });
    assert.ok(alphas > 15);
    await choose(page, 'Desfazer');
    assert.equal((await sample(page, .50, .5))[3], 255);
    await choose(page, 'Ajustes rápidos do pincel');
    await choose(page, 'Voltar a pintar');
    assert.equal(await page.locator('#active-tool').textContent(), 'Carvão');
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
});

test('transformação por alças preserva a camada até aplicar e permite desfazer', async () => {
  const { context, page, errors } = await open();
  try {
    await stroke(page, [.24, .32], [.45, .32]);
    const original = await opaquePixels(page);
    assert.ok(original > 0);
    await choose(page, 'Seleção');
    await stroke(page, [.21, .23], [.48, .43]);
    await choose(page, 'Editar seleção');
    await choose(page, 'Transformar no Canvas');
    assert.equal(await page.locator('[data-handle^="raster-"]').count(), 2);
    assert.equal(await page.locator('#artwork').evaluate(node => getComputedStyle(node).visibility), 'hidden');
    await choose(page, 'Espelhar H');
    await choose(page, 'Cancelar');
    assert.equal(await opaquePixels(page), original);
    await choose(page, 'Editar seleção');
    await choose(page, 'Transformar no Canvas');
    const paper = await page.locator('#paper').boundingBox();
    await page.mouse.move(paper.x + .34 * paper.width, paper.y + .32 * paper.height);
    await page.mouse.down();
    await page.mouse.move(paper.x + .59 * paper.width, paper.y + .58 * paper.height);
    await page.mouse.up();
    await choose(page, 'Espelhar V');
    await choose(page, 'Aplicar transformação');
    assert.equal((await sample(page, .35, .32))[3], 0);
    assert.ok((await sample(page, .59, .58))[3] > 100);
    await choose(page, 'Desfazer');
    assert.equal(await opaquePixels(page), original);
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
});

test('a prancha usa o motor real nos quinze gestos e mede o custo local da assistência', async () => {
  const { context, page, errors } = await open();
  try {
    const { fixtures, irregular } = await import('./stroke-fixtures.mjs');
    const samples = fixtures.map(([label, points, kind]) => [label, irregular(points), kind ?? null]);
    const output = await page.evaluate(async (samples) => {
      const { AdaptiveStroke } = await import('./smart-stroke.js');
      const { organicCurve, recognize, paintShape } = await import('./geometry.js');
      const { Trail } = await import('./engine.js');
      const levels = [0, 25, 50, 75, 100];
      const style = { stroke: '#8d267a', fill: null, width: 3.5 };
      const round = { tip: 'solid', spacing: 12, flow: 100, hardness: 100, aspect: 1 };
      const canvas = document.createElement('canvas');
      canvas.width = 1320;
      canvas.height = 1677;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff9ef';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#241521';
      ctx.font = 'bold 25px Georgia';
      ctx.fillText('Lustero Smart Stroke', 24, 36);
      ctx.font = '14px system-ui';
      ctx.fillText('Mesmos gestos em cinco intensidades e prévia vetorial', 24, 60);
      ctx.font = '600 15px system-ui';
      ['Original · 0%', 'Leve · 25%', 'Moderado · 50%', 'Forte · 75%', '100%', 'Smart Shape / Curve'].forEach((label, column) =>
        ctx.fillText(label, 178 + column * 186, 87));
      samples.forEach(([label, points, kind], row) => {
        const y = 98 + row * 104;
        ctx.fillStyle = row % 2 ? '#f4e7dd' : '#fbf1e8';
        ctx.fillRect(20, y, 1280, 101);
        ctx.fillStyle = '#312332';
        ctx.fillText(label, 30, y + 55);
        const tile = document.createElement('canvas');
        tile.width = 280;
        tile.height = 200;
        const surface = tile.getContext('2d');
        for (const [column, level] of levels.entries()) {
          surface.clearRect(0, 0, tile.width, tile.height);
          const trail = new Trail(surface, points[0], { size: 4, smoothing: level, adaptive: true,
            scale: 1, color: '#241521' }, round);
          for (const point of points.slice(1, -1)) trail.move(point);
          trail.move(points.at(-1), true);
          ctx.drawImage(tile, 183 + column * 186, y, 140, 100);
        }
        surface.clearRect(0, 0, tile.width, tile.height);
        const edited = label === 'Traço expressivo' ? null : (kind ? recognize(points, style) : organicCurve(points, style, 50));
        if (edited) paintShape(surface, edited);
        else {
          surface.beginPath();
          for (const point of points) surface.lineTo(point.x, point.y);
          surface.lineWidth = 3.5;
          surface.strokeStyle = '#241521';
          surface.stroke();
        }
        ctx.drawImage(tile, 183 + levels.length * 186, y, 140, 100);
      });

      function measure(task, times) {
        const timings = [];
        for (let run = 0; run < 7; run++) {
          const start = performance.now();
          for (let i = 0; i < times; i++) task();
          if (run) timings.push((performance.now() - start) / times);
        }
        return timings.sort((a, b) => a - b);
      }
      const sampleCount = samples.reduce((total, [, points]) => total + points.length, 0);
      const timings = levels.map(level => [level, measure(() => {
        for (const [, points] of samples) {
          const assist = new AdaptiveStroke(points[0], level);
          for (const point of points.slice(1)) assist.move(point);
        }
      }, 200)]);
      const geometry = measure(() => {
        for (const [, points] of samples) { recognize(points, style); organicCurve(points, style, 50); }
      }, 40);
      return { pixels: canvas.toDataURL().split(',')[1], sampleCount, timings, geometry };
    }, samples);
    assert.equal(output.timings.length, 5);
    assert.equal(output.geometry.length, 6);
    const png = Buffer.from(output.pixels, 'base64');
    assert.equal(png.readUInt32BE(16), 1320);
    assert.equal(png.readUInt32BE(20), 1677);
    if (process.env.STUDIO_ORDER49_CAPTURES) {
      const { writeFile } = await import('node:fs/promises');
      const { pixels, ...measurements } = output;
      await writeFile(join(process.env.STUDIO_ORDER49_CAPTURES, 'comparacao-smart-stroke.png'), png);
      await writeFile(join(process.env.STUDIO_ORDER49_CAPTURES, 'medicoes.json'), JSON.stringify(measurements, null, 2));
    }
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
});

test('expansão, contração e interseção alteram a área real da seleção', async () => {
  const { context, page, errors } = await open();
  try {
    const metrics = await page.evaluate(async () => {
      const { adjustSelection, combineSelection } = await import('./raster.js');
      const rect = 'M10 10H20V20H10Z';
      const ctx = document.createElement('canvas').getContext('2d');
      const selected = (path, x, y) => ctx.isPointInPath(new Path2D(path), x, y, 'evenodd');
      const expanded = adjustSelection(40, 40, rect, 3, 'expand');
      const contracted = adjustSelection(40, 40, rect, 3, 'contract');
      const smooth = adjustSelection(40, 40, rect, 1, 'smooth');
      const intersection = combineSelection(40, 40, rect, 'M16 16H30V30H16Z', 'intersect');
      return [
        selected(expanded, 7.5, 14.5), selected(expanded, 6.5, 14.5),
        selected(contracted, 14.5, 14.5), selected(contracted, 11.5, 14.5),
        selected(smooth, 10.5, 10.5), selected(smooth, 15.5, 15.5),
        selected(intersection, 17.5, 17.5), selected(intersection, 14.5, 14.5), selected(intersection, 24.5, 24.5)
      ];
    });
    assert.deepEqual(metrics, [true, false, true, false, false, true, true, false, false]);
    await choose(page, 'Seleção');
    await stroke(page, [.2, .2], [.45, .45]);
    await choose(page, 'Editar seleção');
    await choose(page, 'Ajustar bordas');
    await page.getByLabel('Operação de borda').selectOption('contract');
    await page.getByLabel('Distância (px)').fill('24');
    await choose(page, 'Aplicar borda');
    assert.ok(await page.locator('#overlay path.outline').count());
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
});

test('Pointer Events de caneta variam a largura quando autorizados pelo ajuste', async () => {
  const { context, page, errors } = await open();
  try {
    await choose(page, 'Ajustes rápidos do pincel');
    await page.getByLabel('Espessura do pincel').fill('60');
    await choose(page, 'Fechar');
    await choose(page, 'Configurações');
    await page.locator('summary').getByText('Pincéis', { exact: true }).click();
    await page.getByRole('checkbox', { name: /Usar pressão e inclinação da caneta/ }).check();
    await choose(page, 'Fechar');
    const p = await page.locator('#paper').boundingBox();
    const cdp = await context.newCDPSession(page);
    const move = (type, offset, force) => cdp.send('Input.dispatchMouseEvent', {
      type, x: p.x + p.width * offset, y: p.y + p.height * .54,
      button: 'left', buttons: type === 'mouseReleased' ? 0 : 1,
      pointerType: 'pen', force, tiltX: 28, tiltY: 16
    });
    await move('mousePressed', .2, .22);
    for (let i = 1; i <= 20; i++) await move('mouseMoved', .2 + i * .028, i < 9 ? .22 : .90);
    await move('mouseReleased', .76, 0);
    const widths = await page.locator('#artwork').evaluate(canvas => [.29, .67].map(fraction => {
      const alpha = canvas.getContext('2d').getImageData(Math.floor(fraction * canvas.width), 0, 1, canvas.height).data;
      let count = 0;
      for (let i = 3; i < alpha.length; i += 4) if (alpha[i] > 100) count++;
      return count;
    }));
    assert.ok(widths[0] > 5 && widths[1] > widths[0] * 1.6, String(widths));
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
});

test('Dynamic Ink salva o perfil, mantém a largura variável no Bézier e exporta SVG', async () => {
  const { context, page, errors } = await open();
  let transfer;
  try {
    await choose(page, 'Editar pincel');
    await page.locator('summary').getByText('Lustero Dynamic Ink', { exact: true }).click();
    await page.getByRole('checkbox', { name: 'Ativar Dynamic Ink' }).check();
    await page.getByLabel('Perfil inicial', { exact: true }).selectOption('hair');
    await page.getByRole('textbox', { name: 'Nome', exact: true }).fill('Mechas de teste');
    await page.getByRole('spinbutton', { name: 'Espessura', exact: true }).fill('38');
    await choose(page, 'Salvar como pincel');
    assert.equal(await page.locator('#brush-label').textContent(), 'Mechas de teste');
    await page.reload();
    await ready(page);
    await choose(page, 'Configurações');
    await page.locator('summary').getByText('Desenho', { exact: true }).click();
    await page.getByLabel('Suavizar curvas orgânicas ao manter o dedo pressionado').check();
    await choose(page, 'Fechar');
    await roughCurve(page);
    assert.ok(await page.locator('#overlay path[fill-rule="evenodd"]').count());
    if (process.env.STUDIO_ORDER50_CAPTURES) {
      await page.screenshot({ path: join(process.env.STUDIO_ORDER50_CAPTURES, 'dynamic-ink-no-editor.png') });
    }
    await choose(page, 'Ajustar');
    await page.getByLabel('Meio do perfil de tinta (%)').fill('70');
    await choose(page, 'Aplicar ajustes');
    await choose(page, 'Aplicar');
    await ready(page);
    await choose(page, 'Exportar');
    let download = page.waitForEvent('download', { timeout: 15000 });
    await choose(page, 'Backup editável');
    transfer = await readFile(await (await download).path());
    const record = JSON.parse(transfer);
    const [curve] = record.layers.flatMap(layer => layer.objects ?? []);
    assert.equal(curve.kind, 'bezier');
    assert.equal(curve.inkProfile.cap, 'point');
    assert.equal(curve.inkProfile.weights.length, 33);
    assert.ok(Math.max(...curve.inkProfile.weights) > curve.inkProfile.weights.at(-1) * 3);
    await choose(page, 'Exportar');
    download = page.waitForEvent('download', { timeout: 15000 });
    await choose(page, 'SVG vetorial');
    assert.match(await readFile(await (await download).path(), 'utf8'), /fill-rule="evenodd"/);
    await page.reload();
    await ready(page);
    assert.ok(await opaquePixels(page) > 1200);
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
  if (process.env.STUDIO_WEBKIT) {
    const engine = await (await import('playwright')).webkit.launch();
    try {
      const target = await engine.newPage({ viewport: { width: 1180, height: 820 } });
      await target.goto(url);
      await ready(target);
      await choose(target, 'Galeria');
      await target.locator('#backup-file').setInputFiles({ name: 'Dynamic Ink.lustero', mimeType: 'application/json', buffer: transfer });
      await target.getByRole('dialog').waitFor({ state: 'hidden' });
      await ready(target);
      assert.ok(await opaquePixels(target) > 1200);
      await choose(target, 'Exportar');
      const pending = target.waitForEvent('download');
      await choose(target, 'SVG vetorial');
      assert.match(await readFile(await (await pending).path(), 'utf8'), /fill-rule="evenodd"/);
    } finally { await engine.close(); }
  }
});

test('coleções vintage têm oito paletas novas e guias editáveis sem gravar pixels', async () => {
  const { context, page, errors } = await open();
  try {
    await choose(page, 'Cor');
    const palette = page.locator('#palette-name');
    for (const name of ['Silent Cartoon', 'Sepia Ink', 'Vintage Technicolor', 'Retro Portrait', 'Classic Monochrome',
      'Antique Paper', 'Muted Cartoon', 'Vintage Poster']) {
      await palette.selectOption({ label: name });
      assert.ok(await page.locator('#palette .swatch').count() >= 6);
    }
    await choose(page, 'Gerenciar paletas');
    await choose(page, 'Duplicar paleta ativa');
    await page.getByRole('textbox', { name: 'Nome da paleta', exact: true }).fill('Pôster pessoal');
    await choose(page, 'Salvar paleta');
    assert.equal(await palette.inputValue(), 'Pôster pessoal');

    await choose(page, 'Réguas e guias');
    await page.getByRole('combobox', { name: 'Tipo de régua' }).selectOption('lab');
    const guides = page.getByRole('combobox', { name: 'Guia Rubber Hose' });
    await guides.selectOption({ label: 'Cabelos cacheados' });
    await page.getByLabel('Opacidade da guia (%)').fill('34');
    await choose(page, 'Posicionar na tela');
    await choose(page, 'Concluir régua');
    assert.ok(await page.locator('#overlay .guide').count() > 0);
    assert.equal(await opaquePixels(page), 0);
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
});

test('renderiza no Canvas uma amostra original de cachos, contorno, óculos e hachuras', async () => {
  const { context, page, errors } = await open();
  try {
    const result = await page.evaluate(async () => {
      const { Trail, finishInk, makeCanvas } = await import('./engine.js');
      const { inkProfiles } = await import('./dynamic-ink.js');
      const art = makeCanvas(800, 650);
      const ctx = art.getContext('2d');
      ctx.fillStyle = '#F5E4C6'; ctx.fillRect(0, 0, 800, 650);
      ctx.fillStyle = '#321E28'; ctx.font = '600 28px Georgia';
      ctx.fillText('Rubber Hose · amostra original do motor', 37, 57);
      ctx.font = '15px system-ui';
      ctx.fillText('Ponta afunilada, pressão virtual, óculos e hachuras', 39, 84);

      const base = { tip: 'solid', spacing: 10, flow: 100, hardness: 100, aspect: 1 };
      const line = (samples, width, color, profile, pen = {}) => {
        const ink = makeCanvas(art.width, art.height);
        const surface = ink.getContext('2d');
        const points = samples.map(([x, y], i) => ({ x, y, time: i * 9 }));
        const brush = { ...base, ...pen, ...(profile ? { dynamicInk: profile } : {}) };
        const trail = new Trail(surface, points[0], { color, scale: 1, smoothing: 50, adaptive: true, size: width }, brush);
        for (const point of points.slice(1, -1)) trail.move(point);
        finishInk(surface, [[trail, points.at(-1)]]);
        ctx.drawImage(ink, 0, 0);
        ink.width = ink.height = 1;
      };
      const points = (count, sample) => Array.from({ length: count }, (_, i) => sample(i / (count - 1)));
      const oval = (x, y, rx, ry) => points(80, t => [x + rx * Math.cos(t * 2 * Math.PI), y + ry * Math.sin(t * 2 * Math.PI)]);
      const strict = '#392330';
      const elastic = { ...inkProfiles.elastic, cap: 'round', start: 9, end: 12 };
      ctx.fillStyle = '#DFAD8B';
      ctx.beginPath(); ctx.ellipse(400, 336, 132, 153, 0, 0, Math.PI * 2); ctx.fill();
      line(oval(400, 336, 132, 153), 11, strict, elastic);
      for (const center of [[308,220],[359,192],[414,177],[475,194],[507,235],[290,263]]) {
        const [x,y] = center;
        line(points(76, t => {
          const a = 4.8 * Math.PI * t;
          const r = 41 - t * 38 + 3 * Math.sin(7 * t);
          return [x + Math.cos(a) * r, y + Math.sin(a) * r];
        }), 17, strict, inkProfiles.hair);
      }
      for (const x of [342, 458]) {
        line(oval(x, 321, 46, 33), 7, strict, elastic);
        ctx.fillStyle = strict;
        ctx.beginPath(); ctx.moveTo(x, 322); ctx.ellipse(x, 321, 12, 19, 0, -.4, Math.PI * 1.55); ctx.closePath(); ctx.fill();
        line(points(34, t => [x - 32 + t * 64, 269 - 18 * Math.sin(Math.PI * t)]), 12, strict, inkProfiles.hair);
      }
      line(points(40,t=>[388 + t * 24, 320 + 7 * Math.sin(Math.PI * t)]), 6, strict, elastic);
      line(points(36,t=>[378 + t * 43, 365 + 23 * Math.sin(Math.PI * t)]), 8, '#844934', inkProfiles.hair);
      line(points(54,t=>[354 + t * 94, 412 + 30 * Math.sin(Math.PI * t)]), 11, strict, inkProfiles.hair);
      ctx.fillStyle = '#8B5346';
      ctx.beginPath(); ctx.moveTo(364,475); ctx.quadraticCurveTo(405,505,435,475); ctx.lineTo(453,535);
      ctx.quadraticCurveTo(399,568,344,534); ctx.closePath(); ctx.fill();
      for (let i = 0; i < 12; i++) {
        line(points(8,t=>[351 + i * 8 + t * 11, 514 + t * 23]), 3, strict, elastic);
      }
      line(points(40,t => [269+t*262, 591 - 45*Math.sin(Math.PI*t)]), 14, strict, inkProfiles.calligraphy);
      ctx.fillStyle = '#835540'; ctx.font = '15px system-ui';
      ctx.fillText('Estudo técnico. Ilustração desenhada com Canvas e traços do Lustero.', 39, 625);
      return art.toDataURL().split(',')[1];
    });
    const png = Buffer.from(result, 'base64');
    assert.equal(png.readUInt32BE(16), 800);
    assert.ok(png.length > 30000);
    if (process.env.STUDIO_ORDER50_CAPTURES) {
      const { writeFile } = await import('node:fs/promises');
      await writeFile(join(process.env.STUDIO_ORDER50_CAPTURES, 'amostra-rubber-hose.png'), png);
    }
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
});

test('a expansão preserva 48 binários RGBA oficiais e 12 IDs independentes', async () => {
  const { artwork, expansion, catalog, iconAsset } = await import('../docs/design-system.js');
  const digest = (data) => createHash('sha256').update(data).digest('hex');
  const source = JSON.parse(await readFile(new URL('../design-system/expansion-51/Manifesto_Expansao_48_49_50.json', import.meta.url), 'utf8'));
  const compatibility = JSON.parse(await readFile(new URL('../design-system/expansion-51/Manifesto_Compatibilidade_48_49_50.json', import.meta.url), 'utf8'));
  assert.equal(Object.keys(catalog.icons).length, 213);
  assert.deepEqual(Object.keys(expansion.icons).sort(), source.map(item => item.id).sort());
  assert.equal(Object.keys(expansion.icons).filter(id => expansion.icons[id].status === 'catalogued').join(), 'select-feather');
  const known = new Set();
  for (const theme of catalog.themes) {
    const manifest = expansion.integrity[theme];
    const bytes = await readFile(new URL('../docs/' + manifest.path, import.meta.url));
    assert.equal(digest(bytes), manifest.sha256);
    const published = JSON.parse(bytes);
    assert.equal(Object.keys(published).length, 12);
    for (const { id, previous_id: previous, variants } of source) {
      assert.equal(previous, null);
      assert.ok(!Object.hasOwn(compatibility.base[theme], id));
      const asset = iconAsset(id, theme, 48, 3);
      assert.equal(asset.revision, expansion.revision);
      assert.ok(asset.url.endsWith('/' + artwork.folders[theme] + '/' + id + '.png'));
      const png = await readFile(new URL(asset.url));
      assert.equal(png.readUInt32BE(16), 256);
      assert.equal(png.readUInt32BE(20), 256);
      assert.equal(png[25], 6);
      assert.equal(digest(png), variants[theme].sha256);
      assert.equal(published[id], variants[theme].sha256);
      assert.ok(!known.has(published[id]));
      known.add(published[id]);
    }
  }
  assert.equal(known.size, 48);
});

test('a arte da expansão renderiza em controles reais e no catálogo a 24, 32 e 48 px', async () => {
  const { context, page, errors } = await open({ viewport: { width: 1180, height: 850 }, deviceScaleFactor: 3 });
  const themes = { Classic: '05_PNG_CLASSIC', Glass: '06_PNG_GLASS', Dark: '07_PNG_DARK', Light: '08_PNG_LIGHT' };
  const shots = process.env.STUDIO_EXPANSION_CAPTURES;
  async function showTheme(theme) {
    await choose(page, 'Configurações');
    await page.getByRole('radio', { name: theme, exact: true }).check();
    await page.locator('summary').getByText('Desenho', { exact: true }).click();
  }
  try {
    for (const [theme, folder] of Object.entries(themes)) {
      await showTheme(theme);
      for (const id of ['smart-stroke', 'smart-shape', 'smart-curve']) {
        const icon = page.locator(`#dialog i[data-icon="${id}"] picture[data-ready] img`);
        await icon.waitFor();
        assert.ok((await icon.getAttribute('src')).includes('/work-2-expansion-51/' + folder + '/'));
        assert.equal(await icon.evaluate(node => node.naturalWidth), 256);
      }
      if (shots) await page.screenshot({ path: join(shots, 'editor-' + theme.toLowerCase() + '.png'), scale: 'css' });
      await choose(page, 'Fechar');
    }
    await choose(page, 'Ajustes rápidos do pincel');
    await page.locator('button:has(i[data-icon="dynamic-ink"] picture[data-ready])').waitFor();
    await choose(page, 'Lustero Dynamic Ink');
    await page.locator('summary:has(i[data-icon="dynamic-ink"] picture[data-ready])').waitFor();
    if (shots) await page.screenshot({ path: join(shots, 'dynamic-ink-dark.png'), scale: 'css' });
    await choose(page, 'Fechar');
    await choose(page, 'Galeria');
    await page.locator('button:has(i[data-icon="project-from-image"] picture[data-ready])').waitFor();
    await choose(page, 'Fechar');
    await choose(page, 'Camadas');
    await page.locator('#organize-layers i[data-icon="layer-select-multiple"] picture[data-ready]').waitFor();
    await choose(page, 'Organizar');
    await choose(page, 'Criar grupo');
    await page.getByLabel('Nome do grupo').fill('Grupo de revisão');
    await choose(page, 'Agrupar camadas');
    await page.locator('.group-row i[data-icon="layer-group"] picture[data-ready]').waitFor();
    await choose(page, 'Editar camada');
    await choose(page, 'Máscara de camada');
    await choose(page, 'Criar máscara');
    await page.locator('#dialog i[data-icon="mask-invert"] picture[data-ready]').waitFor();
    await choose(page, 'Fechar');
    await choose(page, 'Seleção');
    await stroke(page, [.2, .23], [.51, .52]);
    await choose(page, 'Editar seleção');
    await page.locator('#dialog i[data-icon="select-intersect"] picture[data-ready]').waitFor();
    assert.equal(await page.locator('i[data-icon="select-feather"]').count(), 0);
    await choose(page, 'Fechar');

    for (const [theme, folder] of Object.entries(themes)) {
      await page.goto(url + 'review.html?colecao=expansao&tema=' + theme);
      assert.equal(await page.locator('#review-list li').count(), 12);
      assert.equal(await page.getByText('select-feather · previsto · no catálogo', { exact: true }).count(), 1);
      for (const size of [24, 32, 48]) {
        await page.getByLabel('Tamanho', { exact: true }).selectOption(String(size));
        await page.waitForFunction(({ size, folder }) => {
          const icons = [...document.querySelectorAll('#review-list i[data-art-ready] img')];
          return icons.length === 12 && icons.every((img) => img.naturalWidth === 256 && img.naturalHeight === 256 &&
            img.currentSrc.includes('/work-2-expansion-51/' + folder + '/') &&
            img.getBoundingClientRect().width === size && img.getBoundingClientRect().height === size &&
            getComputedStyle(img).objectFit === 'contain' && getComputedStyle(img).filter === 'none');
        }, { size, folder });
        if (shots) await page.screenshot({ path: join(shots, `catalogo-${theme.toLowerCase()}-${size}.png`), scale: 'css' });
      }
    }
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
});

test('substituir imagem preserva a camada e o histórico e usa os PNGs da expansão', async () => {
  const { context, page, errors } = await open();
  try {
    await choose(page, 'Camadas');
    await choose(page, 'Adicionar camada');
    await choose(page, 'Importar imagem');
    await importFixture(page, 'Imagem original.png');
    await page.locator('#dialog i[data-icon="image-fit-canvas"] picture[data-ready]').waitFor();
    await page.getByRole('spinbutton', { name: 'Rotação (°)' }).fill('20');
    await choose(page, 'Confirmar imagem');
    const original = await pixelAt(page, 640, 480);
    const replacement = await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = 96; canvas.height = 160;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#5A9870';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      return canvas.toDataURL().split(',')[1];
    });
    const attach = () => page.locator('#image-file').setInputFiles({
      name: 'Outra.png', mimeType: 'image/png', buffer: Buffer.from(replacement, 'base64')
    });
    await choose(page, 'Editar camada');
    await page.locator('#dialog i[data-icon="image-replace"] picture[data-ready]').waitFor();
    await choose(page, 'Substituir imagem');
    await attach();
    await page.getByRole('heading', { name: 'Substituir imagem' }).waitFor();
    assert.equal(await page.getByRole('spinbutton', { name: 'Rotação (°)' }).inputValue(), '20');
    await choose(page, 'Cancelar');
    assert.deepEqual(await pixelAt(page, 640, 480), original);
    await choose(page, 'Editar camada');
    await choose(page, 'Substituir imagem');
    await attach();
    await choose(page, 'Confirmar substituição');
    assert.equal(await page.locator('#layer-list .layer').count(), 2);
    assert.equal(await page.getByRole('button', { name: 'Imagem original', exact: true }).count(), 1);
    const changed = await pixelAt(page, 640, 480);
    assert.deepEqual(changed, [90, 152, 112, 255]);
    await choose(page, 'Desfazer');
    assert.deepEqual(await pixelAt(page, 640, 480), original);
    await choose(page, 'Refazer');
    await ready(page);
    await page.reload();
    await ready(page);
    assert.deepEqual(await pixelAt(page, 640, 480), changed);
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
});

test('papel vintage mantém os pixels e só é incluído em exportações com papel', async () => {
  const { context, page, errors } = await open();
  try {
    await stroke(page);
    await ready(page);
    const art = await opaquePixels(page);
    await choose(page, 'Configurações');
    await page.locator('summary').getByText('Aparência', { exact: true }).click();
    await choose(page, 'Lustero Vintage Finish');
    await page.getByLabel('Exibir acabamento de papel').check();
    await page.getByRole('combobox', { name: 'Tipo de papel' }).selectOption('sepia');
    await page.getByLabel('Intensidade do grão').fill('0');
    await page.getByLabel('Incluir em PNG com papel e JPEG').check();
    await choose(page, 'Aplicar acabamento');
    assert.equal(await opaquePixels(page), art);
    assert.match(await page.locator('#paper').evaluate(node => node.style.backgroundImage), /data:image\/png/);
    await choose(page, 'Desfazer');
    assert.equal(await page.locator('#paper').evaluate(node => node.style.backgroundImage), '');
    await choose(page, 'Refazer');
    await ready(page);
    await page.reload();
    await ready(page);
    assert.match(await page.locator('#paper').evaluate(node => node.style.backgroundImage), /data:image\/png/);
    for (const [name, rgba] of [['PNG com papel', [210,175,126,255]], ['PNG transparente', [0,0,0,0]]]) {
      await choose(page, 'Exportar');
      const pending = page.waitForEvent('download', { timeout: 15000 });
      await choose(page, name);
      const bytes = await readFile(await (await pending).path());
      const pixel = await page.evaluate(async (base64) => {
        const image = new Image();
        image.src = 'data:image/png;base64,' + base64;
        await image.decode();
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        ctx.drawImage(image, 0, 0);
        return [...ctx.getImageData(0, 0, 1, 1).data];
      }, bytes.toString('base64'));
      assert.deepEqual(pixel, rgba);
    }
    assert.equal(await opaquePixels(page), art);
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
});

test('a expansão reutiliza o cache-base e usa PNG oficial quando uma rede falha', async () => {
  const current = await open({ viewport: { width: 1200, height: 840 } });
  try {
    const { page, context } = current;
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
    assert.equal(await page.evaluate(async () => {
      const cache = await caches.open('lustero-art-work-2-expansion-51-Dark');
      return (await cache.keys()).length;
    }), 0);
    await page.evaluate(async () => {
      // Reproduce the readiness marker written by the previous candidate.
      const { artwork } = await import('./design-system.js');
      const marker = new URL(artwork.root + artwork.folders.Dark + '/integrity-ready', location.href);
      await (await caches.open('lustero-art-work-2-test-Dark')).put(marker, new Response('ready'));
    });
    const manifestRequests = [];
    page.on('request', request => {
      if (request.url().endsWith('/integrity.json')) manifestRequests.push(new URL(request.url()).pathname);
    });
    const statuses = await page.evaluate(async () => {
      const { themeIsOffline, downloadTheme } = await import('./design-system.js');
      const before = await themeIsOffline('Dark');
      await downloadTheme('Dark');
      return [before, await themeIsOffline('Dark')];
    });
    assert.deepEqual(statuses, [false, true]);
    assert.equal(manifestRequests.length, 1);
    assert.match(manifestRequests[0], /work-2-expansion-51/);
    await context.setOffline(true);
    await page.reload();
    await ready(page);
    await choose(page, 'Ajustes rápidos do pincel');
    await page.locator('button:has(i[data-icon="dynamic-ink"] picture[data-ready])').waitFor();
    await choose(page, 'Fechar');
    assert.deepEqual(current.errors, []);
  } finally { await current.context.close(); }

  const fresh = await open({ serviceWorkers: 'block', viewport: { width: 1200, height: 840 } });
  try {
    const { context, page } = fresh;
    const route = '**/work-2-expansion-51/**/dynamic-ink.png';
    await context.route(route, request => request.abort());
    await choose(page, 'Ajustes rápidos do pincel');
    const icon = page.locator('i[data-icon="dynamic-ink"]');
    await icon.locator('picture[data-ready] img').waitFor();
    assert.match(await icon.locator('img').getAttribute('src'), /work-2-test\/07_PNG_DARK\/brush-edit\.png$/);
    assert.equal(await icon.locator('svg').count(), 0);
    await context.unroute(route);
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await page.waitForFunction(() => document.querySelector('i[data-icon="dynamic-ink"] picture[data-ready] img')
      ?.currentSrc.includes('/work-2-expansion-51/'));
    assert.deepEqual(fresh.errors, []);
  } finally { await fresh.context.close(); }
});

test('correção de formas via toque aceita pausa com tremor e confirma com anulação reversível', async () => {
  const { context, page, errors } = await open({ ...devices['iPhone 13'], defaultBrowserType: 'chromium' });
  const cdp = await context.newCDPSession(page);
  const touch = (type, position) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: position ? [position] : [] });
  async function mode(value) {
    await choose(page, 'Assistência de desenho');
    await page.getByRole('combobox', { name: 'Correção de formas', exact: true }).selectOption(value);
    await choose(page, 'Recolher assistência');
  }
  async function trace(kind, hold = false) {
    const paper = await page.locator('#paper').boundingBox();
    const sample = (index) => {
      const t = index * Math.PI / 24;
      return kind === 'circle' ? {
        x: paper.x + paper.width / 2 + (52 + 2 * Math.sin(t * 7)) * Math.cos(t),
        y: paper.y + paper.height / 2 + (50 + 2 * Math.cos(t * 5)) * Math.sin(t)
      } : { x: paper.x + paper.width * (.2 + .6 * index / 48),
        y: paper.y + paper.height / 2 + 23 * Math.sin(t * 1.6) };
    };
    await touch('touchStart', sample(0));
    for (let i = 1; i <= 48; i++) await touch('touchMove', sample(i));
    if (hold) {
      const end = sample(48);
      for (const dx of [1, -1, 3, -2]) await touch('touchMove', { x: end.x + dx, y: end.y - dx / 2 });
      await page.getByText('Círculo', { exact: true }).first().waitFor();
    }
    await touch('touchEnd');
  }
  const bitmap = () => page.locator('#artwork').evaluate(canvas => canvas.toDataURL());
  try {
    await mode('hold');
    await trace('circle', true);
    await choose(page, 'Desfazer');
    const originalHeld = await opaquePixels(page);
    assert.ok(originalHeld > 1000);
    await choose(page, 'Desfazer');
    assert.equal(await opaquePixels(page), 0);

    await mode('auto');
    await trace('circle');
    await page.getByRole('status').getByText(/Círculo · correção aplicada/).waitFor();
    const corrected = await bitmap();
    await choose(page, 'Desfazer');
    const original = await bitmap();
    assert.notEqual(original, corrected);
    assert.ok(await opaquePixels(page) > 1000);
    await choose(page, 'Desfazer');
    assert.equal(await opaquePixels(page), 0);
    await choose(page, 'Refazer');
    assert.equal(await bitmap(), original);
    await choose(page, 'Refazer');
    assert.equal(await bitmap(), corrected);

    await trace('wave');
    await choose(page, 'Desfazer');
    assert.equal(await bitmap(), corrected, 'um gesto expressivo só gera a entrada de pincelada');
    await mode('off');
    await trace('circle');
    await choose(page, 'Desfazer');
    assert.equal(await bitmap(), corrected, 'desativar impede a correção automática');
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
});

test('dock, assistência e painéis mantêm hierarquia e dimensões nos cinco espaços de trabalho', async () => {
  const platforms = [
    ['iphone', { width: 390, height: 844 }, 3, true, true],
    ['ipad-retrato', { width: 820, height: 1180 }, 2, true, false],
    ['ipad-paisagem', { width: 1180, height: 820 }, 2, true, false],
    ['android', { width: 393, height: 851 }, 2.75, true, true],
    ['desktop', { width: 1440, height: 960 }, 1, false, false]
  ];
  for (const [name, viewport, deviceScaleFactor, hasTouch, compact] of platforms) {
    const { context, page, errors } = await open({ viewport, deviceScaleFactor, hasTouch, reducedMotion: 'reduce' });
    try {
      const stage = await page.locator('#stage').boundingBox();
      const dock = await page.locator('.editor-dock').boundingBox();
      assert.ok(stage.width > viewport.width * .8 && stage.height > viewport.height * .78, name);
      assert.equal(dock.width > dock.height, compact, name);
      assert.equal(await page.locator('#inspector').isVisible(), false, name);
      assert.equal(await page.locator('#assist-panel').isVisible(), false, name);
      assert.equal(await page.locator('#extra-tools').isVisible(), false, name);
      for (const id of ['brush-library-open', 'ink-chip', 'layers-toggle', 'more-tools', 'assist-toggle', 'quick-settings']) {
        const target = await page.locator('#' + id).boundingBox();
        assert.ok(target.width >= 44 && target.height >= 44, name + ' · ' + id);
      }
      await choose(page, 'Biblioteca de pincéis');
      await choose(page, 'Camadas');
      assert.equal(await page.locator('#brush-panel').isVisible(), !compact, name);
      assert.equal(await page.locator('#layers-panel').isVisible(), true, name);
      if (compact) {
        await choose(page, 'Ampliar painel');
        assert.equal(await page.locator('#inspector').getAttribute('data-expanded'), '', name);
        await choose(page, 'Reduzir painel');
      }
      await choose(page, 'Assistência de desenho');
      assert.equal(await page.locator('#layers-panel').isVisible(), !compact, name);
      assert.equal(await page.locator('#assist-panel').isVisible(), true, name);
      for (const label of ['Correção de formas', 'Correção de curvas ao segurar', 'Intensidade do Smart Stroke']) {
        assert.ok(await page.locator('#assist-panel').getByLabel(label).isVisible(), name + ' · ' + label);
      }
      await choose(page, 'Recolher assistência');
      if (process.env.STUDIO_ORDER54_CAPTURES) await captureWorkspace(page, name, compact);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), viewport.width);
      assert.deepEqual(errors, []);
    } finally { await context.close(); }
  }
});

async function captureWorkspace(page, platform, compact) {
  const capture = (theme, state) => page.screenshot({
    path: join(process.env.STUDIO_ORDER54_CAPTURES, platform + '-' + theme.toLowerCase() + '-' + state + '.png'),
    animations: 'disabled', scale: 'css'
  });
  for (const id of ['brush', 'layers']) {
    if (await page.locator('#' + id + '-panel').isVisible()) {
      await choose(page, id === 'brush' ? 'Recolher pincéis' : 'Recolher camadas');
    }
  }
  if (!await control(page, 'Galeria').isVisible()) await choose(page, 'Mais ações do desenho');
  await choose(page, 'Galeria');
  await choose(page, 'Novo desenho');
  await page.getByRole('textbox', { name: 'Nome', exact: true }).fill('Estudo de personagem');
  await page.getByRole('spinbutton', { name: 'Largura (px)' }).fill('960');
  await page.getByRole('spinbutton', { name: 'Altura (px)' }).fill('1200');
  await choose(page, 'Criar desenho');
  await ready(page);
  const paper = await page.locator('#paper').boundingBox();
  const trace = async (points) => {
    for (const [index, [x, y]] of points.entries()) {
      await page.mouse.move(paper.x + x * paper.width, paper.y + y * paper.height, { steps: index ? 2 : 1 });
      if (!index) await page.mouse.down();
    }
    await page.mouse.up();
  };
  const ellipse = (x, y, rx, ry, start = 0, end = 2 * Math.PI) => Array.from({ length: 29 }, (_, i) => {
    const a = start + i / 28 * (end - start);
    return [x + Math.cos(a) * rx, y + Math.sin(a) * ry];
  });
  await trace(ellipse(.52, .43, .26, .21));
  await trace(ellipse(.34, .22, .092, .12, -.1, 5.4));
  await trace(ellipse(.66, .24, .086, .135, 4.33, 8.58));
  await trace(ellipse(.45, .40, .045, .06));
  await trace(ellipse(.63, .40, .045, .06));
  await trace(ellipse(.46, .40, .016, .034, .4, 5.82));
  await trace(ellipse(.64, .40, .016, .034, .4, 5.82));
  await trace(ellipse(.56, .49, .083, .05));
  await trace(ellipse(.54, .53, .105, .06, .08, Math.PI - .08));
  await trace([[.39,.62],[.31,.68],[.25,.78],[.26,.87],[.35,.84],[.52,.91],[.70,.84],[.76,.87],[.78,.78],[.72,.70],[.65,.61]]);
  await trace([[.25,.78],[.38,.77],[.52,.82],[.68,.77],[.78,.78]]);
  await trace([[.12,.32],[.16,.34],[.17,.385],[.19,.347],[.225,.33],[.185,.316],[.17,.275],[.157,.311],[.12,.32]]);
  await choose(page, 'Camadas');
  await nameLayer(page, 'Contorno');
  await choose(page, 'Adicionar camada');
  await choose(page, 'Camada vazia');
  await nameLayer(page, 'Detalhes');
  await choose(page, 'Recolher camadas');
  await ready(page);
  for (const theme of ['Classic', 'Glass', 'Dark', 'Light']) {
    await choose(page, 'Configurações');
    await page.getByRole('radio', { name: theme, exact: true }).check();
    await choose(page, 'Fechar');
    await page.locator('#brush-library-open picture[data-ready] img').waitFor();
    await capture(theme, 'editor');
    await choose(page, 'Assistência de desenho');
    await page.locator('#assist-panel').getByRole('combobox', { name: 'Correção de formas' }).selectOption('auto');
    await page.locator('#assist-panel picture[data-ready] img').first().waitFor();
    await capture(theme, 'assistencia');
    await choose(page, 'Recolher assistência');
    if (!compact) await choose(page, 'Biblioteca de pincéis');
    await choose(page, 'Camadas');
    await capture(theme, 'camadas');
    await choose(page, 'Recolher camadas');
    if (!compact) await choose(page, 'Recolher pincéis');
  }
}
