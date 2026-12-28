// Checks online subtitles with a stand-in for OpenSubtitles.com and Ellie for PC.   node tools/test-subtitles.js
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
const provider = require('./sample-provider')(5193), fixture = require('./pc-fixture');
const S = { breakSearch: 0, breakDownload: 0, badFile: false, searches: [], downloads: [], logins: 0, free: 1, tokens: 0, valid: '', headers: null };
const sub = (id, language, release, more, file) => ({ id: String(id), attributes: { language, release, download_count: id, nb_cd: 1, feature_details: { title: 'Inception' }, files: [{ file_id: id }], ...more } });
const send = (r, status, body, type) => { r.writeHead(status, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Api-Key, Authorization, Content-Type, X-User-Agent', 'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS', 'Content-Type': type || 'application/json' }); r.end(typeof body === 'string' ? body : JSON.stringify(body)); };
const api = http.createServer((q, r) => {
  const url = new URL(q.url, 'http://x'), p = url.pathname.replace('/api/v1', ''); let text = '';
  q.on('data', (d) => { text += d; }); q.on('end', () => {
    if (q.method === 'OPTIONS') return send(r, 204, '');
    if (p.startsWith('/file/') && S.badFile) return send(r, 200, '<html>not a subtitle</html>', 'text/html');
    if (p.startsWith('/file/')) return send(r, 200, `\ufeff1\r\n00:00:00,000 --> 00:01:40,000\r\n<i>First ${p.slice(6)}</i>\r\n\r\n2\r\n00:01:40,000 --> ${p === '/file/11' ? '00:40:00,000' : '00:10:50,000'}\r\nمرحبا من الإنترنت\r\n`, 'text/plain; charset=utf-8');
    if (q.headers['api-key'] !== 'test-key') return send(r, 403, { message: 'You cannot consume this service' });
    if (p === '/subtitles') {
      const s = Object.fromEntries(url.searchParams); S.searches.push({ ...s, raw: url.search }); S.headers = q.headers;
      if (S.breakSearch-- > 0) return send(r, 503, {});
      if (s.languages === 'fr') return send(r, 200, { data: [sub(71, 'fr', 'Inception.FRENCH')] });
      if (s.query === 'nothing here') return send(r, 200, { data: [] });
      if (s.tmdb_id || s.parent_tmdb_id) return send(r, 200, { data: s.tmdb_id ? [] : [sub(41, 'ar', 'Show.S01E01.WEB')] });     // the number of the provider is unknown: the name is tried next
      if (s.moviehash) return send(r, 200, { data: [sub(51, 'en', 'The.Movie.2019.1080p.BluRay.x264-GRP', { moviehash_match: true }), sub(52, 'ar', 'The.Movie.2019.WEBRip')] });
      return send(r, 200, { data: [sub(11, 'en', 'Inception.2010.1080p.BluRay.x264-A.Very.Long.Release.Name.That.Does.Not.Fit'), sub(12, 'en', 'Inception.2010.WEB<br />Second line', { ai_translated: true }), sub(13, 'ar', 'Inception.2010.720p.BluRay'), sub(14, 'ar', 'Inception.2010.BRRip'), sub(15, 'ar', 'Two discs', { nb_cd: 2 })] });
    }
    if (p === '/login') { S.logins++; const b = JSON.parse(text); if (b.password !== 'right') return send(r, 401, { message: 'Error, invalid username/password' }); S.valid = 'token' + ++S.tokens; return send(r, 200, { user: { allowed_downloads: 20 }, base_url: 'vip-api.opensubtitles.com', token: S.valid, status: 200 }); }
    if (p === '/logout') return send(r, 200, {});
    if (p === '/download') {
      if (S.breakDownload-- > 0) return send(r, 502, 'bad gateway', 'text/plain');
      const auth = (q.headers.authorization || '').replace('Bearer ', '');
      if (auth && auth !== S.valid) return send(r, 401, { message: 'invalid token' });
      if (!auth && S.free-- <= 0) return send(r, 406, { message: 'You have downloaded your allowed 5 subtitles for 24h.', reset_time: '07 hours and 30 minutes' });
      if (S.accountFull) return send(r, 406, { message: 'quota', reset_time: '07 hours and 30 minutes' });
      const id = JSON.parse(text).file_id; S.downloads.push(id); return send(r, 200, { link: `http://localhost:5197/file/${id}`, remaining: 3 });
    }
    send(r, 404, {});
  });
}).listen(5197);

// the documented file hash, calculated a second way
const refHash = (f) => { const b = fs.readFileSync(f), m = (1n << 64n) - 1n; let h = BigInt(b.length); for (const o of [0, b.length - 65536]) for (let i = 0; i < 65536; i += 8) h = (h + b.readBigUInt64LE(o + i)) & m; return h.toString(16).padStart(16, '0'); };

let pc;
require('./harness').run(5187, 9339, async ({ SCALE, sleep, check, ev, key, leave, type, until, look, active, focus, playing, UP, LEFT, RIGHT, DOWN, OK, BACK }) => {
  pc = await fixture.start(47833);
  try {
  const txt = (sel) => ev(`(document.querySelector('${sel}')||{}).textContent||''`), panel = '#player-panel', shown = `document.getElementById('player-subs').textContent`, dialog = `document.getElementById('dialog').textContent`, ready = `!!(window.IPTV&&IPTV.App&&document.querySelector('.screen.active')&&!document.querySelector('#loader.boot'))`;
  const on = () => ev(`IPTV.config.subtitles={key:'test-key',api:'http://localhost:5197/api/v1'};1`);
  const login = async () => { await ev(`IPTV.App.login({type:'xtream',name:'Big',server:'http://localhost:5193',username:'u',password:'p'},true)`); await until(`document.querySelectorAll('[data-group=row-new-series] .card').length>5`); };
  const openMenu = async () => { await key(DOWN); await key(RIGHT, 7); await key(LEFT); check('Subtitles button is before the last one', /Subtitles|الترجمة/.test(await txt('.osd .btn.focused')), await txt('.osd .controls')); await key(OK); };
  const pickRow = async (re) => { const i = await ev(`[].findIndex.call(document.querySelectorAll('${panel} .row'),function(r){return ${re}.test(r.textContent)})`), n = await ev(`[].findIndex.call(document.querySelectorAll('${panel} .row'),function(r){return r.classList.contains('focused')})`); if (i < 0) return check('row ' + re, false, await txt(panel)); await key(i > n ? DOWN : UP, Math.abs(i - n)); await key(OK); };
  const results = () => until(`/OpenSubtitles\\.com/.test(document.querySelector('${panel}').textContent)&&!document.querySelector('${panel} .wait')`, 15000);
  const alert = () => txt(panel + ' .alert'), added = `/Subtitle added/.test(document.getElementById('toast').textContent)`;
  const fits = (sel) => ev(`[].every.call(document.querySelectorAll('${sel}'),function(e){var r=e.getBoundingClientRect();return !r.width||(r.left>=0&&r.right<=innerWidth+1&&r.top>=0&&r.bottom<=innerHeight)})`);

  // names and file hash
  const g = JSON.parse(await ev(`JSON.stringify(['Breaking.Bad.S01E02.720p.BluRay','Sinners (2025)','AR - The Town 2010','NETFLIX | نتفلكس','2012','Show / 3x07','The.Movie.2019.1080p.BluRay.x264','IT - Chapter Two','Blade Runner 2049 (2017)','أحمد نوتردام'].map(IPTV.Subs.guess))`));
  const want = [{ season: 1, episode: 2, name: 'Breaking Bad' }, { year: 2025, name: 'Sinners' }, { year: 2010, name: 'The Town' }, { name: 'NETFLIX' }, { name: '2012' }, null, { year: 2019, name: 'The Movie' }, { name: 'IT - Chapter Two' }, { year: 2017, name: 'Blade Runner 2049' }, { name: 'أحمد نوتردام' }];
  want.forEach((w, i) => { if (w) check('name: ' + w.name, JSON.stringify(Object.entries(w).sort()) === JSON.stringify(Object.entries(g[i]).sort()), g[i]); });

  const hosts = JSON.parse(await ev(`JSON.stringify([['https://api.opensubtitles.com/api/v1','vip-api.opensubtitles.com'],['https://api.opensubtitles.com/api/v1','evil.com/x.opensubtitles.com'],['http://localhost:5197/api/v1','vip-api.opensubtitles.com']].map(function(a){return IPTV.Subs.hostFor(a[0],a[1])}))`));
  check('members use their own host, never a foreign one', hosts[0] === 'https://vip-api.opensubtitles.com/api/v1' && hosts[1] === 'https://api.opensubtitles.com/api/v1' && /^http:.*5197/.test(hosts[2]), hosts);

  // without the key of the app there is nothing to see
  await ev(`IPTV.config.subtitles.key='';1`); await login(); await ev(`IPTV.App.push(IPTV.Screens.Details(IPTV.App.lib.find('vod',4)))`); await sleep(500); await key(OK); check('movie plays', await until(playing, 60000));
  await key(DOWN); check('no key: no Subtitles button', !/Subtitles/.test(await txt('.osd .controls'))); await leave(); await on(); await ev(`IPTV.App.go('home');IPTV.App.push(IPTV.Screens.Details(IPTV.App.lib.find('vod',4)))`); await sleep(500);
  await key(OK); await until(playing, 60000); await openMenu(); await pickRow('/Search online/');
  check('results come with the credit', await results(), await txt(panel)); await look('subs-results');
  check('id of the provider first, then the name', S.searches.length === 2 && S.searches[0].tmdb_id === '27205' && S.searches[1].query === 'inception', S.searches);
  check('languages, order and app name are sent as asked', S.searches[1].raw === '?languages=ar,en&query=inception' && /^Ellie Player v/.test(S.headers['x-user-agent']), [S.searches[1].raw, S.headers['x-user-agent']]);
  const rows = (await ev(`[].map.call(document.querySelectorAll('${panel} .row'),function(r){return r.textContent})`)).slice(1);
  check('language and name are above the results, the first result is chosen', /Language.*Arabic and English/.test(await txt(panel + ' .row')) && /another name/.test(rows[0]) && /^Arabic/.test(await txt(panel + ' .row.focused')), rows);
  check('Arabic first, then English, computer translations last, no two-disc files', /^Arabic.*720p|^Arabic.*BRRip/.test(rows[1]) && /^Arabic/.test(rows[2]) && /1080p/.test(rows[3]) && /computer/.test(rows[4]) && /WEB Second line$/.test(rows[4]) && rows.length === 5, rows);
  // one failure is repaired by the automatic second try, two are explained in the list
  S.breakDownload = 1; await key(OK); check('progress is shown in the list', await until(`!!document.querySelector('${panel} .row .wait')`, 3000)); await look('subs-adding'); check('the second try is announced', await until(`/Trying once more/.test(document.querySelector('${panel}').textContent)`, 3000));
  check('subtitle appears', await until(`${shown}.length>0`, 10000), await txt('#toast')); await look('subs-on'); check('SRT is read, without codes', /^First 1[34]$|^مرحبا/.test(await ev(shown)), await ev(shown));

  // timing
  await leave(); await key(OK); await sleep(200); if (!await ev(playing)) await ev(`IPTV.Player.isOpen()`);
  if (!await ev(`IPTV.Player.isOpen()`)) { await sleep(500); await key(OK); await until(playing, 60000); }
  check('saved: shown again without a new download', await until(`${shown}.length>0`, 10000) && S.downloads.length === 1, S.downloads);
  await until(playing, 60000); await ev(`document.getElementById('video').currentTime=100.3`); await until(`document.getElementById('video').readyState>2`); await key(OK); await sleep(300);
  await ev(`document.getElementById('video').currentTime=100.3`); await until(`/مرحبا/.test(${shown})`, 15000); check('second line at its time', /مرحبا/.test(await ev(shown)), await ev(shown));
  S.free = 9; await openMenu(); await pickRow('/Search online/'); await results(); check('a saved subtitle is marked', /On this TV/.test(await txt(panel)), await txt(panel));
  S.breakDownload = 2; await pickRow('/720p/'); check('failure is explained in the list', await until(`!!document.querySelector('${panel} .alert')`, 9000) && /could not be added.*problem \(502\).*OK to try again/.test(await alert()) && /720p.*Failed/.test(await txt(panel + ' .row.focused')), [await alert(), await txt(panel + ' .row.focused')]); await look('subs-failed'); check('the old subtitle stays', /مرحبا/.test(await ev(shown)));
  S.badFile = true; await key(OK); check('damaged file is explained', await until(`/damaged/.test((document.querySelector('${panel} .alert')||{}).textContent)`, 9000), await alert()); S.badFile = false;
  await key(OK); check('OK tries again and adds it', await until(added, 9000) && S.downloads.includes(13), [S.downloads, await txt('#toast')]); check('list closes after adding', await ev(`document.querySelector('${panel}').classList.contains('hidden')`));
  // search failures and language
  S.breakSearch = 9; await openMenu(); await pickRow('/Search online/'); check('search failure is explained', await until(`/search did not work/.test((document.querySelector('${panel} .alert')||{}).textContent)`, 9000), await txt(panel)); await look('subs-search-failed'); S.breakSearch = 0;
  await pickRow('/Try again/'); check('Try again searches again', await results() && await until(`document.querySelectorAll('${panel} .row').length>4`, 5000), await txt(panel));
  await pickRow('/^Language/'); check('languages are listed', /Arabic and English.*Arabic.*English.*French/.test(await txt(panel))); await look('subs-languages'); await key(DOWN, 3); await key(OK);
  check('only the chosen language is found', await until(`/French.*FRENCH/.test(document.querySelector('${panel}').textContent)`, 8000) && S.searches[S.searches.length - 1].languages === 'fr' && !/Arabic/.test(await txt(panel)), await txt(panel));
  await pickRow('/^Language/'); await key(UP, 3); await key(OK); await results(); await key(BACK); check('BACK goes one step back', /^Subtitles/.test(await txt(panel)), await txt(panel)); await key(BACK); S.free = 0; S.downloads.length = 1;
  await openMenu(); await look('subs-menu'); await pickRow('/Adjust timing/'); await key(RIGHT); await sleep(400);
  check('later: the line waits', /First/.test(await ev(shown)) && /\+0\.5/.test(await txt('#player-tune')), [await ev(shown), await txt('#player-tune')]); await look('subs-tune'); check('timing bar fits', await fits('#player-tune, #player-tune *'));
  await key(LEFT, 2); await sleep(400); check('earlier: the line comes back', /مرحبا/.test(await ev(shown)) && /−0\.5/.test(await txt('#player-tune')), await txt('#player-tune')); await key(OK); check('OK closes the bar', await ev(`document.getElementById('player-tune').classList.contains('hidden')`));

  // free downloads used: sign in
  await openMenu(); await pickRow('/Search online/'); await results(); await pickRow('/1080p/');
  check('sign-in is offered after the free downloads', await until(`/free downloads.*20 a day/.test(${dialog})`, 8000), await ev(dialog)); await look('subs-signin');
  await key(OK); await type('someone'); await key(OK); await key(OK); await type('wrong'); await key(OK); await key(OK); check('wrong password is explained', await until(`/Wrong username/.test(document.getElementById('toast').textContent)`, 8000), await txt('#toast')); await key(BACK, 2);
  check('back in the player', await ev(`IPTV.Player.isOpen()&&document.getElementById('dialog').classList.contains('hidden')`));
  await openMenu(); await pickRow('/Search online/'); await results(); await pickRow('/1080p/'); await until(`/20 a day/.test(${dialog})`, 8000);
  await key(OK); await type('someone'); await key(OK); await key(OK); await type('right'); await key(OK); await key(OK);
  check('signed in: the download goes on', await until(added, 8000) && S.downloads.includes(11), S.downloads); check('subtitle of another version is noticed', /another version/.test(await txt('#toast')), await txt('#toast')); await sleep(300); await look('subs-other');
  S.valid = 'ended'; const before = S.logins; await openMenu(); await pickRow('/Search online/'); await results(); await pickRow('/WEB/');
  await sleep(1500); check('an ended sign-in is renewed by itself', S.downloads.includes(12) && S.logins === before + 1, [S.downloads, S.logins]);
  S.accountFull = true; await ev(`IPTV.Subs.download({id:'99',lang:'ar'}).then(function(){window.Q='ok'},function(e){window.Q=e.userMessage})`); check('used-up account says when it goes on', await until(`/07 hours/.test(window.Q||'')`, 8000), await ev(`window.Q`)); S.accountFull = false; await sleep(5500);

  // another name
  await openMenu(); await pickRow('/Search online/'); await results(); await pickRow('/another name/'); await until(`/another name/.test(${dialog})`); check('video waits while typing', await ev(`document.getElementById('video').paused`));
  await ev(`document.querySelector('#dialog input').value='Nothing here'`); await key(DOWN); await key(OK); check('typed name is used, nothing found is explained', await until(`/Nothing found.*another language/.test(document.querySelector('${panel}').textContent)`, 8000) && S.searches[S.searches.length - 1].query === 'nothing here', S.searches[S.searches.length - 1]); await look('subs-none');
  await key(BACK, 3); await ev(`IPTV.Player.isOpen()&&IPTV.Player.close()`); await sleep(300);

  // episode
  await ev(`IPTV.App.go('home');IPTV.App.push(IPTV.Screens.Details(IPTV.App.lib.find('series',7)))`); await until(`document.querySelectorAll('${active}.episodes .row').length===2`); await key(OK); await until(playing, 60000); await openMenu(); await pickRow('/Search online/'); await results();
  const e = S.searches[S.searches.length - 1]; check('episode is searched by series, season and number', e.query === 'show 7' && e.season_number === '1' && e.episode_number === '1', e); await key(BACK, 2); await ev(`IPTV.Player.close()`); await sleep(400);

  // exact file of the PC
  await ev(`IPTV.PC.probe('127.0.0.1:47833',5000).then(function(i){return IPTV.PC.pair(i,'${pc.code}')}).then(function(){return IPTV.PC.library()}).then(function(l){window.L=l;return 1})`);
  await ev(`(function(){var v=L.videos.filter(function(x){return /Holiday/.test(x.name)});IPTV.Player.open({kind:'pc',list:v,index:0,source:IPTV.PC.source,profileId:IPTV.App.profile.id})})()`); await until(playing, 30000);
  await openMenu(); await pickRow('/Search online/'); await results(); const q = S.searches[S.searches.length - 1], file = path.join(pc.videos, 'Holiday clip.mp4');
  check('PC video is matched by its file', q.moviehash === refHash(file), [q, refHash(file)]); check('exact match is marked', /Made for this file/.test(await txt(panel)), await txt(panel)); await look('subs-exact'); await key(BACK); await ev(`IPTV.Player.close()`); await sleep(400);

  // settings, Arabic
  await ev(`IPTV.App.go('settings')`); await sleep(400); await look('subs-settings'); check('Settings shows the account', /Signed in to OpenSubtitles as someone/.test(await txt(active + '.settings')) || /as someone/.test(await txt(active)), 1); const end = `[].filter.call(document.querySelectorAll('.screen.active .setting:last-child *'),function(e){return e.getBoundingClientRect().bottom>${1060 * SCALE}}).length`; await key(DOWN, 8); await sleep(300); check('Settings scrolls to its end', /Privacy policy/.test(await ev(focus)) && await ev(end) === 0, [await ev(focus), await ev(end)]); await look('subs-settings-end');
  await ev(`[].filter.call(document.querySelectorAll('.screen.active .btn'),function(b){return b.textContent==='Privacy policy'})[0]._onSelect()`); check('privacy page names the service and fits', /OpenSubtitles/.test(await txt('.policy')) && await fits('.policy *'), await ev(`document.querySelector('.policy').getBoundingClientRect().bottom`)); await look('subs-privacy'); await key(BACK);
  await ev(`IPTV.Store.setSetting('lang','ar');location.reload()`); await sleep(900); await until(ready); await on(); await sleep(1200); await ev(`IPTV.App.lib.get('vod').then(function(){return 1})`);
  await ev(`IPTV.App.push(IPTV.Screens.Details(IPTV.App.lib.find('vod',4)))`); await sleep(500); await key(OK); await until(playing, 60000); await openMenu(); await look('subs-ar-menu'); await pickRow('/بحث على الإنترنت/'); await results(); await sleep(300); await look('subs-ar-results'); await key(BACK, 2); await openMenu(); await pickRow('/ضبط/'); await sleep(200); await look('subs-ar-tune'); await key(OK); await leave();
  await ev(`IPTV.App.go('settings')`); await sleep(400); await look('subs-ar-settings'); await key(DOWN, 8); await sleep(300); check('Arabic settings scroll to their end', /الخصوصية/.test(await ev(focus)) && await ev(end) === 0, await ev(end)); await look('subs-ar-settings-end');
  await ev(`[].filter.call(document.querySelectorAll('.screen.active .btn'),function(b){return /الخصوصية/.test(b.textContent)})[0]._onSelect()`); check('Arabic privacy page fits', await fits('.policy *')); await key(BACK);
  check('nothing is missing in Arabic', await ev(`Object.keys(IPTV.i18n.missing).length`) === 0, await ev(`Object.keys(IPTV.i18n.missing)`));
  await ev(`IPTV.Subs.logout();IPTV.Store.deleteProfile(IPTV.App.profile.id)`); await sleep(300); check('deleting the playlist deletes its subtitles', await ev(`Object.keys(localStorage).filter(function(k){return /subs/.test(k)&&localStorage[k]!=='null'}).length`) === 0, await ev(`Object.keys(localStorage)`));
  } finally { await pc.stop ? await pc.stop() : await pc.kill(); provider.close(); api.close(); api.closeAllConnections(); }
});
