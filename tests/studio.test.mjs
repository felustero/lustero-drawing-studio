import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';
import { after, before, test } from 'node:test';
import { chromium, devices } from 'playwright';

const prefix = '/lustero-drawing-studio/';
const types = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json',
  '.png': 'image/png', '.webp': 'image/webp', '.mp4': 'video/mp4'
};
let browser;
let server;
let url;
let workerVersion = '0.1.0';

before(async () => {
  server = createServer(async (request, response) => {
    const path = new URL(request.url, 'http://localhost').pathname;
    if (!path.startsWith(prefix)) { response.writeHead(404).end(); return; }
    const file = path.slice(prefix.length) || 'index.html';
    try {
      let body = await readFile(new URL('../docs/' + file, import.meta.url));
      if (file === 'sw.js') body = body.toString().replace("VERSION = '0.1.0'", `VERSION = '${workerVersion}'`);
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
  page.on('pageerror', (error) => errors.push(error));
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
    await page.getByRole('button', { name: 'Lápis', exact: true }).click();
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
    assert.equal(await stabilization.inputValue(), '100');
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
});

test('camadas, referência, exportação PNG e backup restaurável', async () => {
  const { context, page, errors } = await open();
  try {
    await stroke(page);
    const original = await opaquePixels(page);
    await page.getByRole('button', { name: 'Adicionar camada', exact: true }).click();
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
    await page.locator('#image-file').setInputFiles({ name: 'Referência.png', mimeType: 'image/png', buffer: bytes });
    await page.getByRole('button', { name: 'Referência', exact: true }).waitFor();
    assert.equal(await page.locator('.layer').count(), 3);

    await page.getByRole('button', { name: 'Exportar', exact: true }).click();
    const backupEvent = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Backup editável', exact: true }).click();
    const backup = await backupEvent;
    const record = JSON.parse(await readFile(await backup.path(), 'utf8'));
    assert.equal(record.version, 1);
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
    assert.equal(await opaquePixels(page), savedComposite);
    assert.equal(await page.locator('.layer').count(), 3);
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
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
    assert.ok(art > 4500);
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
    await page.getByRole('button', { name: 'Enquadrar tela' }).tap();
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
    workerVersion = '0.1.1-test';
    await page.evaluate(async () => (await navigator.serviceWorker.ready).update());
    await page.waitForFunction(async () => Boolean((await navigator.serviceWorker.ready).waiting));
    await page.close();
    const next = await context.newPage();
    await next.goto(url);
    await ready(next);
    await next.waitForFunction(async () => {
      const keys = await caches.keys();
      return keys.includes('lustero-studio-0.1.1-test') && !keys.includes('lustero-studio-0.1.0');
    });
    assert.equal(await opaquePixels(next), connectedArt);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
    await rm(profile, { recursive: true, force: true });
  }
});
