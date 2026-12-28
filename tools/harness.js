// Runs the app in headless Chrome at 1920x1080 (or 1280x720, the Full HD TV package: node tools/x.js 1280x720) and offers remote-control style helpers to the tests.
'use strict';
const { spawn } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const [W, H] = (process.argv[2] || '1920x1080').split('x').map(Number), SCALE = W / 1920;
// the store pictures are always 1920x1080; other sizes go to a temporary folder
const OUT = SCALE === 1 ? path.join(__dirname, '..', 'store', 'screenshots') : path.join(os.tmpdir(), 'ellie-shots-' + W + 'x' + H);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** run(port, debugPort, async (t) => { t.check('...', ok) ... }) ends the process with 0 or 1. */
exports.run = (PORT, DEBUG, body) => (async () => {
  let failed = 0;
  const check = (name, ok, extra) => { if (!ok) failed++; console.log((ok ? 'ok    ' : 'FAIL  ') + name + (ok || extra === undefined ? '' : '  -> ' + JSON.stringify(extra))); };
  fs.mkdirSync(OUT, { recursive: true });
  const server = spawn(process.execPath, [path.join(__dirname, 'dev-server.js')], { env: { ...process.env, PORT } });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'iptv-shots-'));
  const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=' + DEBUG, '--user-data-dir=' + dir, `--window-size=${W},${H}`,
    '--autoplay-policy=no-user-gesture-required', '--mute-audio', '--no-first-run', 'about:blank']);
  let ws;
  try {
    let page;
    for (let i = 0; i < 120 && !page; i++) {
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
    /** Out of the player: BACK hides the bar if it is there, the next BACK leaves. */
    const leave = async () => { if (await ev(`!document.getElementById('osd').classList.contains('hidden')`)) await key(27); await key(27); if (await ev(`IPTV.Player.isOpen()`)) check('BACK leaves the player', false, await ev(`document.getElementById('osd').className`)); };
    const type = (text) => cdp('Input.insertText', { text });
    const mouse = (t, x, y, more) => cdp('Input.dispatchMouseEvent', { type: t, x: x * SCALE, y: y * SCALE, ...more });   // x, y on the 1920x1080 design
    const until = async (expr, ms = 30000) => { for (let t = 0; t < ms; t += 250) { if (await ev(expr)) return true; await sleep(250); } return false; };
    const shot = async (name, dir) => fs.writeFileSync(path.join(dir || OUT, name + '.png'), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).result.data, 'base64'));
    const started = `!!(window.IPTV && IPTV.App && document.querySelector('.screen.active') && !document.querySelector('#loader.boot'))`;   // the loading screen is gone
    const screenName = `document.querySelector('.screen.active').getAttribute('data-screen')`;
    const focus = `(IPTV.Nav.current ? IPTV.Nav.current.textContent : '')`;
    const playing = `(function(){var v=document.getElementById('video');return !v.paused&&v.currentTime>0.5&&v.videoWidth>0})()`;
    const [LEFT, UP, RIGHT, DOWN, OK, BACK] = [37, 38, 39, 40, 13, 27];

    await cdp('Network.enable'); await cdp('Runtime.enable'); await cdp('Page.enable');
    await cdp('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
    // PLAIN: pictures for the store show the normal colors, also at Christmas
    if (process.env.PLAIN) await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `if(!localStorage.getItem('iptvp.settings')){var d=new Date();localStorage.setItem('iptvp.settings',JSON.stringify({xmasSkip:d.getMonth()?d.getFullYear():d.getFullYear()-1}))}` });
    await cdp('Page.navigate', { url: `http://localhost:${PORT}/` });
    await until(started);

    const menu = async (n) => { await key(UP, 6); await key(LEFT, 7); await key(RIGHT, n); await key(OK); };   // 0 Home, 1 Live TV, 2 Movies, 3 Series, 4 My PC, 5 Search, 6 Settings
    const click = async (x, y) => { await mouse('mouseMoved', x, y); await mouse('mousePressed', x, y, { button: 'left', clickCount: 1 }); await mouse('mouseReleased', x, y, { button: 'left', clickCount: 1 }); await sleep(200); };
    const clickOn = async (sel) => { const r = await ev(`(function(){var b=document.querySelector('${sel}').getBoundingClientRect();return [b.left+b.width/2,b.top+b.height/2]})()`); await click(r[0] / SCALE, r[1] / SCALE); };
    const look = async (name) => { if (process.env.LOOK) await shot(name, process.env.LOOK); };   // LOOK=folder saves extra pictures for reviewing
    const active = '.screen.active ';
    const count = (sel) => ev(`document.querySelectorAll('${active}${sel}').length`);

    await body({ SCALE, PORT, OUT, dir, started, sleep, check, cdp, ev, key, leave, type, mouse, until, shot, look, menu, click, clickOn, count, active, screenName, focus, playing, errors, LEFT, UP, RIGHT, DOWN, OK, BACK });
    check('page has the size ' + W + 'x' + H, await ev(`innerWidth===${W}&&innerHeight===${H}&&document.documentElement.scrollWidth<=${W}`));
    check('no script errors', errors.length === 0, errors);
  } finally {
    if (ws) ws.close();
    chrome.kill(); server.kill(); await sleep(800);
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* still locked by Chrome */ }
  }
  console.log(failed ? failed + ' check(s) failed' : 'all checks passed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
