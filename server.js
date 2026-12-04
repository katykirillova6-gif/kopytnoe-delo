// Сервер сайта «Копытное дело»: отдаёт статику и принимает заявки с формы (POST /send.php).
// Без внешних зависимостей. Настройки читаются из переменных окружения (в коде паролей нет):
//   SMTP_USER  — почтовый ящик, от имени которого уходит письмо (например, hoof.business@mail.ru)
//   SMTP_PASS  — пароль для внешних приложений от этого ящика
//   MAIL_TO    — куда присылать заявки (по умолчанию = SMTP_USER)
//   SMTP_HOST, SMTP_PORT — по умолчанию smtp.mail.ru:465 (SSL)
//   PORT       — порт сервера (задаёт платформа)
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const tls = require('tls');

const ROOT = __dirname;
const PORT = Number(process.env.PORT) || 3000;
const SMTP_HOST = process.env.SMTP_HOST || 'smtp.mail.ru';
const SMTP_PORT = Number(process.env.SMTP_PORT) || 465;
const SMTP_SECURE = process.env.SMTP_SECURE !== '0'; // 0 — только для локального теста
const SMTP_USER = process.env.SMTP_USER || '';
const SMTP_PASS = process.env.SMTP_PASS || '';
const MAIL_TO = process.env.MAIL_TO || SMTP_USER;

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml',
  '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.pdf': 'application/pdf',
};
// В отдачу попадают только эти пути: служебные файлы (server.js, .git, send.php и т.д.) наружу не отдаются.
const PUBLIC_FILES = new Set(['/index.html', '/privacy.html', '/consent.html', '/robots.txt', '/sitemap.xml', '/favicon.ico']);
const PUBLIC_DIRS = ['/assets/', '/css/', '/js/'];

const LABELS = {
  source: 'Откуда', topic: 'Тема', name: 'Имя', phone: 'Телефон', org: 'Организация',
  place: 'Где находится хозяйство', heads: 'Поголовье', role: 'Должность', company: 'Компания',
  region: 'Регион', torg: 'Хозяйство', tregion: 'Регион', tcount: 'Сколько человек обучать', comment: 'Комментарий',
};

function json(res, code, body) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}
const clean = (v) => String(v == null ? '' : v).replace(/<[^>]*>/g, '').replace(/[\r\n]+/g, ' ').trim();

function readBody(req, limit = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > limit) { reject(new Error('too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

// Разбор multipart/form-data (форма уходит через FormData) и urlencoded.
function parseBody(raw, contentType) {
  const out = {};
  const m = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentType || '');
  if (m) {
    const boundary = '--' + (m[1] || m[2]);
    for (const part of raw.split(boundary)) {
      const h = part.indexOf('\r\n\r\n');
      if (h < 0) continue;
      const nm = /name="([^"]*)"/.exec(part.slice(0, h));
      if (!nm || /filename=/.test(part.slice(0, h))) continue;
      out[nm[1]] = part.slice(h + 4).replace(/\r\n$/, '');
    }
  } else {
    for (const [k, v] of new URLSearchParams(raw)) out[k] = v;
  }
  return out;
}

// Минимальный SMTP-клиент (SSL, AUTH LOGIN).
function sendMail({ from, to, subject, text }) {
  return new Promise((resolve, reject) => {
    const connect = SMTP_SECURE
      ? () => tls.connect({ host: SMTP_HOST, port: SMTP_PORT, servername: SMTP_HOST })
      : () => require('net').connect({ host: SMTP_HOST, port: SMTP_PORT });
    const sock = connect();
    sock.setEncoding('utf8');
    sock.setTimeout(20000, () => { sock.destroy(); reject(new Error('SMTP timeout')); });
    let buf = ''; let waiter = null;
    sock.on('data', (d) => {
      buf += d;
      const lines = buf.split('\r\n');
      if (lines.length < 2) return;
      const last = lines[lines.length - 2];
      if (/^\d{3} /.test(last) && waiter) { const w = waiter; waiter = null; const reply = buf; buf = ''; w(reply); }
    });
    sock.on('error', reject);
    const reply = () => new Promise((r) => { waiter = r; });
    const cmd = async (line, ok) => {
      sock.write(line + '\r\n');
      const r = await reply();
      if (!String(r).startsWith(ok)) throw new Error('SMTP: ' + String(r).trim().slice(0, 200));
    };
    (async () => {
      const greet = await reply();
      if (!greet.startsWith('220')) throw new Error('SMTP greeting: ' + greet.slice(0, 100));
      await cmd('EHLO kopytnoe-delo.ru', '250');
      await cmd('AUTH LOGIN', '334');
      await cmd(Buffer.from(SMTP_USER).toString('base64'), '334');
      await cmd(Buffer.from(SMTP_PASS).toString('base64'), '235');
      await cmd('MAIL FROM:<' + from + '>', '250');
      await cmd('RCPT TO:<' + to + '>', '250');
      await cmd('DATA', '354');
      const b64 = (s) => '=?UTF-8?B?' + Buffer.from(s).toString('base64') + '?=';
      const body = Buffer.from(text, 'utf8').toString('base64').replace(/(.{76})/g, '$1\r\n');
      const msg = [
        'From: ' + b64('Сайт Копытное дело') + ' <' + from + '>', 'To: <' + to + '>', 'Subject: ' + b64(subject),
        'Date: ' + new Date().toUTCString(), 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=UTF-8',
        'Content-Transfer-Encoding: base64', '', body, '.',
      ].join('\r\n');
      await cmd(msg, '250');
      sock.write('QUIT\r\n'); sock.end();
      resolve();
    })().catch((e) => { sock.destroy(); reject(e); });
  });
}

async function handleLead(req, res) {
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return json(res, 405, { ok: false, error: 'Метод не поддерживается.' }); }
  let f;
  try { f = parseBody(await readBody(req), req.headers['content-type']); } catch (e) { return json(res, 413, { ok: false, error: 'Слишком большой запрос.' }); }
  if (f.website) return json(res, 200, { ok: true }); // ловушка для ботов
  const name = clean(f.name), phone = clean(f.phone);
  if (!name || !phone) return json(res, 422, { ok: false, error: 'Укажите имя и телефон.' });
  if (!f.agree1 || !f.agree2) return json(res, 422, { ok: false, error: 'Нужно подтвердить согласия.' });

  const lines = [];
  for (const k of Object.keys(LABELS)) {
    if (f[k] == null) continue;
    const v = k === 'comment' ? String(f[k]).replace(/<[^>]*>/g, '').trim() : clean(f[k]);
    if (v) lines.push(LABELS[k] + ': ' + v);
  }
  lines.push('Согласие на обработку данных и политику: да');
  lines.push('Дата: ' + new Date().toLocaleString('ru-RU', { timeZone: 'Europe/Moscow' }) + ' (МСК)');
  const subject = 'Заявка с сайта «Копытное дело»' + (f.topic === 'Обучение' ? ' — Обучение' : '');

  if (!SMTP_USER || !SMTP_PASS || !MAIL_TO) {
    console.error('Почта не настроена: нет SMTP_USER / SMTP_PASS');
    return json(res, 500, { ok: false, error: 'Не удалось отправить заявку. Позвоните: +7 912 455-59-64.' });
  }
  try {
    await sendMail({ from: SMTP_USER, to: MAIL_TO, subject, text: lines.join('\n') });
    return json(res, 200, { ok: true });
  } catch (e) {
    console.error('Ошибка отправки письма:', e.message);
    return json(res, 500, { ok: false, error: 'Не удалось отправить заявку. Позвоните: +7 912 455-59-64.' });
  }
}

function serveStatic(req, res) {
  let p;
  try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch (e) { res.writeHead(400); return res.end(); }
  if (p === '/') p = '/index.html';
  if (p.includes('..') || p.includes('\0')) { res.writeHead(400); return res.end(); }
  const allowed = PUBLIC_FILES.has(p) || PUBLIC_DIRS.some((d) => p.startsWith(d));
  const file = path.join(ROOT, p);
  if (!allowed || !file.startsWith(ROOT + path.sep)) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Не найдено'); }
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Не найдено'); }
    const ext = path.extname(file).toLowerCase();
    const cache = ext === '.html' ? 'no-cache' : 'public, max-age=2592000';
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Content-Length': st.size, 'Cache-Control': cache, 'X-Content-Type-Options': 'nosniff' });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  });
}

http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  if (url === '/send.php' || url === '/send') return void handleLead(req, res);
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
  serveStatic(req, res);
}).listen(PORT, () => console.log('Сайт запущен на порту ' + PORT));
