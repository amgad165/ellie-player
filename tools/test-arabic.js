// Checks the Arabic interface: every text translated, the mirrored layout, and the remote.   node tools/test-arabic.js
'use strict';
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const JS = path.join(__dirname, '..', 'src', 'js');
// Texts in the source that have no Arabic, before starting the browser
const dictSrc = fs.readFileSync(path.join(JS, 'i18n.js'), 'utf8'), without = [];
for (const f of fs.readdirSync(JS)) for (const m of fs.readFileSync(path.join(JS, f), 'utf8').matchAll(/\bT\('((?:[^'\\]|\\.)*)'/g)) if (!dictSrc.includes(`'${m[1]}': '`)) without.push(f + ': ' + m[1]);
execFileSync(process.execPath, [path.join(__dirname, 'make-rtl.js'), '--check'], { stdio: 'inherit' });
const state = require('./sample-provider')(5192);

require('./harness').run(5186, 9338, async ({ SCALE, sleep, check, cdp, ev, key, until, look, count, active, screenName, focus, playing, UP, LEFT, RIGHT, DOWN, OK, BACK }) => {
  check('every text in the source has a translation', !without.length, without);
  const ready = `!!(window.IPTV&&IPTV.App&&document.querySelector('.screen.active')&&!document.querySelector('#loader.boot'))`;
  // Latin words on the screen that are neither names nor from the provider, and boxes that leave the screen
  const latin = async (allow) => ev(`(function(){var out=[],w=document.createTreeWalker(document.getElementById('stage'),4),n;while(n=w.nextNode()){var p=n.parentElement;if(!p.offsetParent||getComputedStyle(p).visibility==='hidden')continue;var t=n.textContent.replace(/Ellie( Pro Player| for PC)?|IPTV|Xtream Codes|M3U|OpenSubtitles(\\.com)?|opensubtitles\\.com|HLS|MPEG-TS|OK|CH|PIN|English|HD|Full|4K|https?:\\S*|\\S+@\\S+|amgad\\S*/g,' ');if(/[a-z]{2}/i.test(t)&&!(${allow || '/^$/'}).test(n.textContent))out.push(n.textContent)}return out})()`);
  const outside = () => ev(`[].filter.call(document.querySelectorAll('.screen.active .btn,.screen.active .chip,.screen.active .nav-item,.screen.active h1,.screen.active input,.screen.active .setting *,.screen.active .policy *,.osd:not(.hidden) .btn,#dialog .box *'),function(e){if(!e.offsetParent||e.closest('.list-in'))return false;var r=e.getBoundingClientRect();return r.width&&(r.left<0||r.right>innerWidth+1||r.bottom>innerHeight||r.top<0)}).map(function(e){return e.textContent.slice(0,40)})`);
  const view = async (name, allow) => { await sleep(500); await look('ar-' + name); const l = await latin(allow), o = await outside(); check(name + ' is Arabic', !l.length, l); check(name + ' stays on the screen', !o.length, o); };
  const go = async (n) => { await key(UP, 6); await key(RIGHT, 7); await key(LEFT, n); await key(OK); };      // as harness menu(), mirrored
  const names = '/Silent|Broken|Golden|Hidden|Last|Crimson|Frozen|Electric|Lonely|Savage|Show|Channel|Category|Big|Part|story|series|Inception|Sinners|Karate|nception|Language|Spider|Fast|Harry|WALL|Pok/';

  check('starts in English on an English TV', await ev(`document.documentElement.dir`) === 'ltr');
  await ev(`[].filter.call(document.querySelectorAll('.lang .btn'),function(b){return 1})[0]._onSelect()`); await sleep(600); await until(ready);
  check('the button on the first page switches to Arabic', await ev(`document.documentElement.dir+document.documentElement.lang+getComputedStyle(document.querySelector('.brand-panel')).right`) === 'rtlar0px');
  await view('add-playlist'); await ev(`document.querySelectorAll('.segment')[2]._onSelect()`); await view('add-pc');
  await key(BACK); await view('exit'); await key(BACK);

  await ev(`IPTV.App.login({type:'xtream',name:'Big',server:'http://localhost:5192',username:'u',password:'p'},true)`);
  await until(`document.querySelectorAll('[data-group=row-new-series] .card').length>5`); await view('home', names);
  await key(DOWN); const right = await ev(`IPTV.Nav.current.getBoundingClientRect().right`); check('rows start on the right', right > 1700 * SCALE, right);
  await key(LEFT, 9); check('LEFT moves along the row', /19990/.test(await ev(focus)), await ev(focus)); check('the row scrolls and keeps the title visible', await ev(`(function(){var r=IPTV.Nav.current.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth})()`));
  await key(RIGHT); check('RIGHT moves back', /19991/.test(await ev(focus)), await ev(focus)); await key(BACK);

  await go(2); check('menu opens Movies', await ev(screenName) === 'browse'); await until(`document.querySelectorAll('${active}.card').length>5`); await view('movies', names);
  await key(LEFT); check('LEFT goes from the categories to the titles', await ev(`IPTV.Nav.current.classList.contains('card')`)); await key(LEFT); await key(DOWN); await key(RIGHT, 2); check('RIGHT returns to the categories', await ev(`IPTV.Nav.current.classList.contains('cat')`));
  await key(LEFT); await key(OK); await view('details', names); await key(BACK);
  await go(1); await until(`document.querySelectorAll('${active}.row').length>5`); await view('live', names);
  await key(LEFT); await key(LEFT); check('star is left of the channel', await ev(`IPTV.Nav.current.classList.contains('star')`)); await key(RIGHT);
  await key(OK); await until(playing, 60000); await view('live-player', names);
  await until(`IPTV.Store.history(IPTV.App.profile.id).some(function(x){return x.type==='live'||x.item&&x.item.type==='live'})`, 40000); await sleep(500); await key(UP); await sleep(700); await until(playing, 30000); await key(RIGHT); check('RIGHT opens the recent channels', /آخر القنوات/.test(await ev(`document.getElementById('player-panel').textContent`))); await view('recent', names); await key(BACK, 2);

  await go(5); await view('search', names); check('search starts with Arabic letters', await ev(`document.querySelector('.key').textContent`) === 'ا');
  await ev(`(function(){var i=document.querySelector('${active}input');i.value='inceptoin';i.dispatchEvent(new Event('input'))})()`); await sleep(700); await view('results', names);
  await key(LEFT, 8); check('LEFT goes from the keyboard to the results', /Inception/.test(await ev(focus)), await ev(focus)); await key(OK); await sleep(500);
  await key(OK); check('movie plays', await until(playing, 60000)); await view('player', names);
  check('the timeline runs from left to right', await ev(`(function(){var a=document.getElementById('osd-pos').getBoundingClientRect(),b=document.getElementById('osd-dur').getBoundingClientRect();return a.left<b.left})()`));
  const t0 = await ev(`document.getElementById('video').currentTime`); await key(RIGHT, 3); await sleep(300); await look('ar-seek'); await sleep(1500); check('RIGHT still goes forward', await ev(`document.getElementById('video').currentTime`) > t0 + 20);
  await key(UP); await view('goto', names); await key(BACK, 2); await sleep(300);
  await go(3); await until(`document.querySelectorAll('${active}.card').length>5`); await key(LEFT); await key(OK); await until(`document.querySelectorAll('${active}.episodes .row').length===2`); await view('series', names);
  await key(BACK, 2); await go(4); await view('pc'); await key(BACK); await go(6); await view('settings', names);
  await ev(`[].filter.call(document.querySelectorAll('${active}.btn'),function(b){return /الخصوصية/.test(b.textContent)})[0]._onSelect()`); await view('privacy'); await key(BACK);

  // names of categories
  const cn = (list) => ev(`(function(){var o=IPTV.text.catNames(${JSON.stringify(list.map((name, id) => ({ id, name })))});return Object.keys(o).map(function(k){return o[k]}).join(' / ')})()`);
  const short = await cn(['NETFLIX 2026 | نتفلكس', 'NETFLIX | نتفلكس', 'Gaza || غزه', 'SPORTS', 'RAMADAN | 2026 | أطفال', 'EN DUB | مدبلج', 'AR DUB | مدبلج']);
  check('categories named twice show the Arabic half, unless two would be equal', short === 'نتفلكس 2026 / نتفلكس / غزه / SPORTS / رمضان 2026 أطفال / EN DUB | مدبلج / AR DUB | مدبلج', short);
  await ev(`IPTV.App.lib.peek('vod').cats[0].name='أفلام بوكس أوفيس العالمية 2026';IPTV.App.lib.peek('vod').view=null;IPTV.App.go('vod')`); await sleep(500); await key(RIGHT, 6); for (let i = 0; i < 4 && !(await ev(`IPTV.Nav.current.classList.contains('long')`)); i++) await key(DOWN); await sleep(700); await look('ar-long-name');
  check('a long category name is complete when chosen', await ev(`(function(){var n=document.querySelector('.cat.long.focused .n');return !!n&&n.scrollHeight<=n.clientHeight+3&&n.scrollWidth<=n.clientWidth+1})()`), await ev(focus));

  check('no text was missing', await ev(`Object.keys(IPTV.i18n.missing).length`) === 0, await ev(`Object.keys(IPTV.i18n.missing)`));
  await ev(`IPTV.App.go('settings')`); await ev(`[].filter.call(document.querySelectorAll('${active}.chip'),function(b){return b.textContent==='English'})[0]._onSelect()`); await sleep(800); await until(ready);
  check('back to English in Settings', await ev(`document.documentElement.dir`) === 'ltr' && await until(`!!document.querySelector('.hero')&&/Details|Resume/.test(document.querySelector('.hero').textContent)`));
  state.close();
});
