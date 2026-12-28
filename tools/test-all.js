// Runs all checks, three at a time.   node tools/test-all.js [1280x720]     (without a size: both sizes and Ellie for PC)
'use strict';
const { spawn, execFileSync } = require('child_process'), path = require('path');
const size = process.argv[2], ui = ['screenshots', 'test-player', 'test-smart', 'test-watch', 'test-arabic', 'test-subtitles', 'test-options', 'test-look'];
if (!size) execFileSync(process.execPath, [path.join(__dirname, '..', 'pc', 'build.js')], { stdio: 'inherit' });
// the same test never runs twice at once: it uses fixed ports
const jobs = (size ? ui.map((t) => [t, size]) : [...ui.map((t) => [t, '1920x1080']), ['test-pc', ''], ...ui.map((t) => [t, '1280x720']), ['test-mypc', '']]);
let bad = 0; const busy = new Set();
const run = ([t, s]) => new Promise((done) => {
  busy.add(t); let out = '';
  const p = spawn(process.execPath, [path.join(__dirname, t + '.js')].concat(s || []));
  p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; });
  p.on('close', (c) => {
    busy.delete(t); if (c) bad++;
    console.log((c ? 'FAIL  ' : 'ok    ') + t + ' ' + s + '  (' + (out.match(/^ok /gm) || []).length + ' checks)');
    if (c) console.log(out.split('\n').filter((l) => !/^ok /.test(l)).join('\n'));
    done();
  });
});
const free = (t) => !busy.has(t) && !(/pc$|subt|opti/.test(t) && [...busy].some((b) => /pc$|subt|opti/.test(b)));
const worker = async () => { while (jobs.length) { const i = jobs.findIndex((j) => free(j[0])); if (i < 0) await new Promise((r) => setTimeout(r, 300)); else await run(jobs.splice(i, 1)[0]); } };
Promise.all([worker(), worker(), worker()]).then(() => { console.log(bad ? bad + ' failed' : 'everything passed'); process.exit(bad ? 1 : 0); });
