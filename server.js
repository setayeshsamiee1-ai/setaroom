import http from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { approaches, designPrompt, imageType, readRoomSettings } from './image-design.js';

const packagedPlanner = fileURLToPath(new URL('./public/planner/', import.meta.url));
const publicRoot = process.env.KEEP_SHIFT_ROOT || (existsSync(packagedPlanner) ? packagedPlanner : fileURLToPath(new URL('./', import.meta.url)));
const localSession = randomBytes(32).toString('hex');
const assets = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
  ['/index.html', ['index.html', 'text/html; charset=utf-8']],
  ['/fa/', ['fa/index.html', 'text/html; charset=utf-8']],
  ['/fa/index.html', ['fa/index.html', 'text/html; charset=utf-8']],
  ['/manifest.webmanifest', ['manifest.webmanifest', 'application/manifest+json; charset=utf-8']],
  ['/install-app.js', ['install-app.js', 'text/javascript; charset=utf-8']],
  ['/service-worker.js', ['service-worker.js', 'text/javascript; charset=utf-8']],
  ['/styles.css', ['styles.css', 'text/css; charset=utf-8']],
  ['/layout.js', ['layout.js', 'text/javascript; charset=utf-8']],
  ['/layout-worker.js', ['layout-worker.js', 'text/javascript; charset=utf-8']],
  ['/planner-runtime.js', ['planner-runtime.js', 'text/javascript; charset=utf-8']],
  ['/translations.js', ['translations.js', 'text/javascript; charset=utf-8']],
  ['/photo-design.js', ['photo-design.js', 'text/javascript; charset=utf-8']],
  ['/room-tour.js', ['room-tour.js', 'text/javascript; charset=utf-8']],
  ['/tour-model.js', ['tour-model.js', 'text/javascript; charset=utf-8']],
  ['/room-tour.css', ['room-tour.css', 'text/css; charset=utf-8']],
  ['/assets/sample-bedroom.jpg', ['assets/sample-bedroom.jpg', 'image/jpeg']],
  ['/assets/mark.svg', ['assets/mark.svg', 'image/svg+xml']],
  ['/assets/fonts/setaroom-wordmark.woff2', ['assets/fonts/setaroom-wordmark.woff2', 'font/woff2']],
  ...[180, 192, 512].map(size => ['/assets/app-icon-' + size + '.png', ['assets/app-icon-' + size + '.png', 'image/png']]),
  ['/assets/original.webp', ['assets/original.webp', 'image/webp']],
  ['/assets/original-768.webp', ['assets/original-768.webp', 'image/webp']],
  ['/assets/original-1152.webp', ['assets/original-1152.webp', 'image/webp']],
  ['/assets/rearranged.webp', ['assets/rearranged.webp', 'image/webp']],
  ['/assets/rearranged-768.webp', ['assets/rearranged-768.webp', 'image/webp']],
  ['/assets/rearranged-1152.webp', ['assets/rearranged-1152.webp', 'image/webp']],
  ['/assets/sample-tour-atlas.webp', ['assets/sample-tour-atlas.webp', 'image/webp']],
]);
for (const weight of ['Regular', 'DemiBold', 'Bold']) {
  const font = 'assets/fonts/IRANSansX-' + weight + '.woff2';
  assets.set('/' + font, [font, 'font/woff2']);
}
const maxBytes = 10 * 1024 * 1024;
const unavailable = 'برای ساخت طرح، مدیر برنامه باید کلید OpenAI را روی سرور تنظیم کند.';

function json(res, code, payload) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(payload));
}

async function design(req, res, url) {
  if (!process.env.OPENAI_API_KEY) return json(res, 503, { error: unavailable });
  const approach = approaches.get(url.searchParams.get('layout'));
  const tour = url.pathname === '/api/panorama';
  if (!tour && !approach) return json(res, 400, { error: 'یک چیدمان معتبر انتخاب کنید.' });
  let settings;
  try { settings = readRoomSettings(req.headers['x-room-settings']); }
  catch { return json(res, 400, { error: 'Invalid room settings' }); }
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBytes) return json(res, 413, { error: 'حجم عکس باید حداکثر ۱۰ مگابایت باشد.' });
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks);
  const type = imageType(bytes);
  if (!type || type !== req.headers['content-type']) return json(res, 415, { error: 'عکس JPG، PNG یا WebP انتخاب کنید.' });
  const disconnected = new AbortController();
  res.once('close', () => disconnected.abort());
  const signal = AbortSignal.any([disconnected.signal, AbortSignal.timeout(300000)]);
  const form = new FormData();
  form.set('model', process.env.OPENAI_IMAGE_MODEL || 'gpt-image-2');
  form.set('image', new Blob([bytes], { type }), 'room.' + type.split('/')[1]);
  form.set('output_format', 'webp');
  form.set('quality', 'medium');
  if (tour && form.get('model') === 'gpt-image-2') form.set('size', '2048x1024');
  form.set('prompt', designPrompt(tour, approach, settings));
  const response = await fetch('https://api.openai.com/v1/images/edits', {
    method: 'POST', headers: { Authorization: 'Bearer ' + process.env.OPENAI_API_KEY },
    body: form, signal,
  });
  if (!response.ok) {
    if (response.status === 429) {
      const { error } = await response.json().catch(() => ({}));
      if (error?.code === 'credit_balance_exhausted') {
        return json(res, 502, {
          code: error.code,
          error: 'اعتبار API حساب OpenAI تمام شده است. برای ادامه، اعتبار حساب را افزایش دهید.',
        });
      }
    }
    const messages = {
      400: 'سرویس ویرایش عکس درخواست را نپذیرفت. عکس دیگری امتحان کنید یا تنظیمات مدل را بررسی کنید.',
      401: 'کلید سرویس طراحی معتبر نیست. تنظیمات سرور را بررسی کنید.',
      403: 'دسترسی سرور به مدل ویرایش تصویر فعال نیست.',
      429: 'سهمیه یا ظرفیت سرویس طراحی کافی نیست. بعداً دوباره امتحان کنید.',
    };
    return json(res, 502, { error: messages[response.status] || 'سرویس طراحی در دسترس نیست. دوباره تلاش کنید.' });
  }
  const result = await response.json();
  const image = result.data?.[0]?.b64_json;
  if (!image) return json(res, 502, { error: 'سرویس تصویری برنگرداند. دوباره تلاش کنید.' });
  res.writeHead(200, { 'Content-Type': 'image/webp', 'Cache-Control': 'no-store' });
  res.end(Buffer.from(image, 'base64'));
}

const port = Number(process.env.PORT || 4317);
const host = '127.0.0.1';
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (!['localhost', host].includes(req.headers.host?.split(':')[0])) return json(res, 403, {error: 'Invalid host'});
    if (url.pathname.startsWith('/api/') && req.headers.origin === 'null') {
      res.setHeader('Access-Control-Allow-Origin', 'null');
      res.setHeader('Vary', 'Origin');
      if (req.method === 'OPTIONS') {
        res.writeHead(204, { 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Content-Type, X-Room-Session, X-Room-Settings' });
        return res.end();
      }
      if (req.headers['x-room-session'] !== localSession) return json(res, 403, {error: 'Invalid file session'});
    }
    if (req.method === 'POST' && ['/api/design', '/api/panorama'].includes(url.pathname)) {
      // Only accept requests addressed to this local studio.
      if (req.headers.origin && req.headers.origin !== 'null' && req.headers.origin !== 'http://' + req.headers.host) {
        return json(res, 403, { error: 'مبدأ درخواست معتبر نیست.' });
      }
      return await design(req, res, url);
    }
    if (req.method === 'GET' && url.pathname === '/api/status') {
      return json(res, 200, { ready: Boolean(process.env.OPENAI_API_KEY) });
    }
    if (req.method === 'GET' && url.pathname === '/fa') {
      res.writeHead(308, { Location: '/fa/' });
      return res.end();
    }
    const asset = assets.get(url.pathname);
    if (req.method !== 'GET' || !asset) return json(res, 404, { error: 'یافت نشد.' });
    const contents = await readFile(resolve(publicRoot, asset[0]));
    res.writeHead(200, { 'Content-Type': asset[1], 'X-Content-Type-Options': 'nosniff' });
    res.end(contents);
  } catch (error) {
    if (!res.destroyed && !res.headersSent) {
      if (error.code === 'ENOENT') json(res, 404, { error: 'یافت نشد.' });
      else json(res, 502, { error: 'ارتباط با سرویس برقرار نشد. دوباره تلاش کنید.' });
    }
  }
}).listen(port, host, async () => {
  const base = 'http://' + host + ':' + server.address().port;
  try {
    await writeFile(resolve(publicRoot, 'local-connection.js'), 'window.keepShiftLocal = ' + JSON.stringify({base, token: localSession}) + ';\n');
  } catch {
    console.warn('Direct-file connection unavailable. Open the studio at its local HTTP address.');
  }
  console.log('setaroom: ' + base);
});
