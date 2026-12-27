// Makes the two TV packages LG wants, from the same source:   node tools/package.js
//   uhd_1920x1080  4K TVs        fhd_1280x720  Full HD TVs
'use strict';
const { execFileSync } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'out');
const CLI = path.join(ROOT, 'node_modules', '@webos-tools', 'cli', 'bin', 'ares-package.js');

execFileSync(process.execPath, [path.join(__dirname, 'make-rtl.js')], { stdio: 'inherit' });     // the Arabic layout follows app.css
fs.mkdirSync(OUT, { recursive: true });
for (const [name, w, h] of [['uhd', 1920, 1080], ['fhd', 1280, 720]]) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ellie-package-')), src = path.join(tmp, 'src');
  fs.cpSync(path.join(ROOT, 'src'), src, { recursive: true });
  const edit = (file, from, to) => {
    const f = path.join(src, file), s = fs.readFileSync(f, 'utf8');
    if (!s.includes(from)) throw new Error(`${file}: "${from}" not found`);
    fs.writeFileSync(f, s.replace(from, to));
  };
  edit('appinfo.json', '"resolution": "1920x1080"', `"resolution": "${w}x${h}"`);
  edit('index.html', 'width=1920, height=1080', `width=${w}, height=${h}`);
  const info = JSON.parse(fs.readFileSync(path.join(src, 'appinfo.json'), 'utf8'));
  execFileSync(process.execPath, [CLI, '--no-minify', src, '-o', tmp], { stdio: ['ignore', 'ignore', 'inherit'] });
  const file = `${info.id}_${info.version}_${name}_${w}x${h}.ipk`;
  fs.copyFileSync(path.join(tmp, `${info.id}_${info.version}_all.ipk`), path.join(OUT, file));
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('out/' + file);
}
