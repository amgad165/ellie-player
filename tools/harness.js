// Runs the app in headless Chrome at 1920x1080 and offers remote-control style helpers to the tests.
'use strict';
const { spawn } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const OUT = path.join(__dirname, '..', 'store', 'screenshots');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** run(port, debugPort, async (t) => { t.check('...', ok) ... }) ends the process with 0 or 1. */
exports.run = (PORT, DEBUG, body) => (async () => {
  let failed = 0;
  const check = (name, ok, extra) => { if (!ok) failed++; console.log((ok ? 'ok    ' : 'FAIL  ') + name + (ok || extra === undefined ? '' : '  -> ' + JSON.stringify(extra))); };
  fs.mkdirSync(OUT, { recursive: true });
  const server = spawn(process.execPath, [path.join(__dirname, 'dev-server.js')], { env: { ...process.env, PORT } });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'iptv-shots-'));
  const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=' + DEBUG, '--user-data-dir=' + dir, '--window-size=1920,1080',
    '--autoplay-policy=no-user-gesture-required', '--mute-audio', '--no-first-run', 'about:blank']);
  let ws;
  try {
    let page;
    for (let i = 0; i < 40 && !page; i++) {
      await sleep(250);
      try { page = (await (await fetch(`http://127.0.0.1:${DEBUG}/json`)).json()).find((t) => t.type === 'page'); } catch (e) { /* starting */ }
    }
    ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((r) => { ws.onopen = r; });
    let id = 0; const pending = {}, errors = [];
    ws.onmessage = (m) => {
      const d = JSON.parse(m.data);
      if (d.id) pending[d.id](d);
      else if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
    };
    const cdp = (method, params = {}) => new Promise((r) => { pending[++id] = r; ws.send(JSON.stringify({ id, method, params })); });
    const ev = async (expression) => {
      const r = (await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result;
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    };
    const key = async (code, n = 1) => { for (let i = 0; i < n; i++) { await cdp('Input.dispatchKeyEvent', { type: 'rawKeyDown', windowsVirtualKeyCode: code }); await cdp('Input.dispatchKeyEvent', { type: 'keyUp', windowsVirtualKeyCode: code }); await sleep(80); } };
    const type = (text) => cdp('Input.insertText', { text });
    const mouse = (t, x, y, more) => cdp('Input.dispatchMouseEvent', { type: t, x, y, ...more });
    const until = async (expr, ms = 30000) => { for (let t = 0; t < ms; t += 250) { if (await ev(expr)) return true; await sleep(250); } return false; };
    const shot = async (name, dir) => fs.writeFileSync(path.join(dir || OUT, name + '.png'), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).result.data, 'base64'));
    const screenName = `document.querySelector('.screen.active').getAttribute('data-screen')`;
    const focus = `(IPTV.Nav.current ? IPTV.Nav.current.textContent : '')`;
    const playing = `(function(){var v=document.getElementById('video');return !v.paused&&v.currentTime>0.5&&v.videoWidth>0})()`;
    const [LEFT, UP, RIGHT, DOWN, OK, BACK] = [37, 38, 39, 40, 13, 27];

    await cdp('Network.enable'); await cdp('Runtime.enable'); await cdp('Page.enable');
    await cdp('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
    await cdp('Page.navigate', { url: `http://localhost:${PORT}/` });
    await until(`!!(window.IPTV && IPTV.App && document.querySelector('.screen.active'))`);

    const menu = async (n) => { await key(UP, 6); await key(LEFT, 7); await key(RIGHT, n); await key(OK); };   // 0 Home, 1 Live TV, 2 Movies, 3 Series, 4 My PC, 5 Search, 6 Settings
    const click = async (x, y) => { await mouse('mouseMoved', x, y); await mouse('mousePressed', x, y, { button: 'left', clickCount: 1 }); await mouse('mouseReleased', x, y, { button: 'left', clickCount: 1 }); await sleep(200); };
    const clickOn = async (sel) => { const r = await ev(`(function(){var b=document.querySelector('${sel}').getBoundingClientRect();return [b.left+b.width/2,b.top+b.height/2]})()`); await click(r[0], r[1]); };
    const look = async (name) => { if (process.env.LOOK) await shot(name, process.env.LOOK); };   // LOOK=folder saves extra pictures for reviewing
    const active = '.screen.active ';
    const count = (sel) => ev(`document.querySelectorAll('${active}${sel}').length`);

    await body({ PORT, OUT, dir, sleep, check, cdp, ev, key, type, mouse, until, shot, look, menu, click, clickOn, count, active, screenName, focus, playing, errors, LEFT, UP, RIGHT, DOWN, OK, BACK });
    check('no script errors', errors.length === 0, errors);
  } finally {
    if (ws) ws.close();
    chrome.kill(); server.kill(); await sleep(800);
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* still locked by Chrome */ }
  }
  console.log(failed ? failed + ' check(s) failed' : 'all checks passed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
