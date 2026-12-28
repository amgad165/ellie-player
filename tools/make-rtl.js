// Mirrors src/css/app.css into src/css/app-rtl.css for Arabic.   node tools/make-rtl.js [--check]
// A rule with the comment "ltr" directly after its "{" is copied as it is (video timeline, scaled layers).
'use strict';
const fs = require('fs'), path = require('path');
const DIR = path.join(__dirname, '..', 'src', 'css'), OUT = path.join(DIR, 'app-rtl.css');
const swap = (s) => s.replace(/\b(left|right)\b/g, (x) => (x === 'left' ? 'right' : 'left'));
const neg = (v) => (parseFloat(v) === 0 ? v : v[0] === '-' ? v.slice(1) : '-' + v);

function declaration(d) {
  const m = /^(\s*)([\w-]+)(\s*:\s*)([\s\S]*)$/.exec(d);
  if (!m) return d;
  let [, sp, prop, colon, val] = m;
  if (prop === 'letter-spacing') return null;               // Arabic letters are joined
  if (/(^|-)(left|right)$/.test(prop)) prop = swap(prop);
  else if (prop === 'margin' || prop === 'padding') { const v = val.trim().split(/\s+/); if (v.length === 4) val = [v[0], v[3], v[2], v[1]].join(' '); }
  else if (prop === 'text-align' || prop === 'float') val = swap(val);
  else if (prop === 'transform') val = val.replace(/(translateX\(|translate3d\()(-?[\d.]+(?:px|%)?)/g, (x, f, n) => f + neg(n));
  else if (/^background/.test(prop)) val = val.replace(/linear-gradient\(90deg/g, 'linear-gradient(270deg');
  return sp + prop + colon + val;
}
exports.mirror = (css) => '/* Made by tools/make-rtl.js from app.css. Do not edit. */\n' + css.replace(/\r\n/g, '\n')
  .replace(/\{([^{}]*)\}/g, (all, body) => (/^\s*\/\* ltr/.test(body) ? all : '{' + body.replace(/\/\*[\s\S]*?\*\//g, '').split(/;(?![^(]*\))/).map(declaration).filter((x) => x !== null).join(';') + '}'));

if (require.main === module) {
  const css = exports.mirror(fs.readFileSync(path.join(DIR, 'app.css'), 'utf8'));
  const old = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8').replace(/\r\n/g, '\n') : '';
  if (process.argv[2] === '--check') { if (old !== css) { console.error('app-rtl.css is out of date: node tools/make-rtl.js'); process.exit(1); } } else fs.writeFileSync(OUT, css);
}
