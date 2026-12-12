// node store/screenshots/make.mjs <attachment.png> <message.png> <web-page.png>
// Pass - for a slide to leave as it is.
// Takes three Proton screenshots (dark theme, 1280x800 window at 2x) and draws the store screenshots
// with slides.html in headless Firefox. Set FIREFOX if it isn't in /Applications.
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir = import.meta.dirname;
const OUT = ['0-proton.png', '1-message.png', '2-web-page.png'];
const shots = process.argv.slice(2);
if (shots.length !== OUT.length) {
  console.error('usage: node store/screenshots/make.mjs <attachment.png> <message.png> <web-page.png>, - to skip one');
  process.exit(1);
}

const server = createServer((req, res) => {
  const path = new URL(req.url, 'http://x').pathname;
  const shot = path.match(/^\/shot\/([1-3])$/);
  if (path === '/slides.html') res.end(readFileSync(join(dir, 'slides.html')));
  else if (shot) res.end(readFileSync(shots[shot[1] - 1]));
  else res.writeHead(404).end();
}).listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));

const profile = mkdtempSync(join(tmpdir(), 'slides-firefox-'));
const firefox = spawn(process.env.FIREFOX ?? '/Applications/Firefox.app/Contents/MacOS/firefox',
  ['--headless', '--no-remote', '--profile', profile, '--remote-debugging-port', '9334'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

try {
  // An attempt made while Firefox is starting can hang, so each one gets a second.
  let ws;
  for (let i = 0; i < 40 && !ws; i++) {
    await sleep(500);
    ws = await new Promise((resolve) => {
      const s = new WebSocket('ws://127.0.0.1:9334/session');
      const t = setTimeout(() => { s.close(); resolve(null); }, 1000);
      s.addEventListener('open', () => { clearTimeout(t); resolve(s); });
      s.addEventListener('error', () => { clearTimeout(t); resolve(null); });
    });
  }
  if (!ws) throw new Error('Firefox did not accept a connection within 20 seconds');

  let id = 0;
  const pending = new Map();
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    const done = pending.get(m.id);
    if (typeof done !== 'function') return;
    pending.delete(m.id);
    done(m);
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    setTimeout(() => reject(new Error(`${method}: no answer within 15 seconds`)), 15000);
    pending.set(++id, (m) => (m.type === 'error' ? reject(new Error(`${method}: ${m.message}`)) : resolve(m.result)));
    ws.send(JSON.stringify({ id, method, params }));
  });

  await send('session.new', { capabilities: {} });
  const { context } = await send('browsingContext.create', { type: 'tab' });
  const base = `http://127.0.0.1:${server.address().port}`;
  for (const [i, name] of OUT.entries()) {
    if (shots[i] === '-') continue;
    await send('browsingContext.navigate', { context, url: `${base}/slides.html?${i + 1}`, wait: 'complete' });
    const r = await send('script.evaluate', { expression: 'window.result', target: { context }, awaitPromise: true });
    if (r.type === 'exception') throw new Error(`${name}: ${r.exceptionDetails.text}`);
    writeFileSync(join(dir, name), Buffer.from(r.result.value.split(',')[1], 'base64'));
    console.log('saved', name);
  }
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
} finally {
  firefox.kill();
  server.close();
  await sleep(1000);
  rmSync(profile, { recursive: true, force: true });
  process.exit();
}
