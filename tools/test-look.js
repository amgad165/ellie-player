// Checks the color themes, the automatic Christmas theme and the three layouts, in English and Arabic.   node tools/test-look.js [1280x720]
'use strict';
const state = require('./sample-provider')(5203);
require('./harness').run(5204, 9354, async ({ SCALE, sleep, check, cdp, ev, key, leave, until, look, count, active, screenName, focus, playing, click, clickOn, LEFT, UP, RIGHT, DOWN, OK, BACK }) => {
  const ready = `!!(window.IPTV&&IPTV.App&&document.querySelector('.screen.active')&&!document.querySelector('#loader.boot'))`, attr = (a) => ev(`document.documentElement.getAttribute('data-${a}')`), is = (cls) => ev(`!!IPTV.Nav.current&&IPTV.Nav.current.classList.contains('${cls}')`);
  const reload = async () => { await cdp('Page.reload'); await sleep(500); await until(ready); }, set = (o) => ev(`(function(){var o=${JSON.stringify(o)};Object.keys(o).forEach(function(k){IPTV.Store.setSetting(k,o[k])});IPTV.look.apply()})()`);
  const color = (v) => ev(`getComputedStyle(document.documentElement).getPropertyValue('--${v}').trim()`), text = (sel) => ev(`(document.querySelector('${active}${sel}')||{}).textContent||''`);
  const theme = (date) => ev(`IPTV.look.theme(new Date(${date}))`);
  // boxes that leave the screen or lie on each other
  const outside = () => ev(`[].filter.call(document.querySelectorAll('.screen.active .btn,.screen.active .chip,.screen.active .nav-item,.screen.active h1,.screen.active .look,.screen.active .tile,.screen.active .row,.screen.active .about-title > *,.screen.active .setting .r'),function(e){if(!e.offsetParent||e.closest('.list-in,[data-scroll]'))return false;var r=e.getBoundingClientRect();return r.width&&(r.left<0||r.right>innerWidth+1||r.bottom>innerHeight||r.top<0)}).map(function(e){return e.className+' '+e.textContent.slice(0,30)})`);
  const crossing = () => ev(`(function(){var l=[].filter.call(document.querySelectorAll('.screen.active .page-title,.screen.active .tools .chip,.screen.active .cats,.screen.active .items,.screen.active .about-title,.screen.active .guide:not(.long),.screen.active .nav.side,.screen.active .search-side,.screen.active .search-area,.screen.active .setting-list,.screen.active .look-page'),function(e){return e.offsetParent}),o=[];l.forEach(function(a,i){l.slice(i+1).forEach(function(b){if(a.contains(b)||b.contains(a))return;var p=a.getBoundingClientRect(),q=b.getBoundingClientRect(),x=Math.min(p.right,q.right)-Math.max(p.left,q.left),y=Math.min(p.bottom,q.bottom)-Math.max(p.top,q.top);if(x>2&&y>2)o.push(a.className+' / '+b.className)})});return o})()`);
  const view = async (name) => { await sleep(500); await look(name); const o = await outside(), c = await crossing(); check(name + ' fits', !o.length && !c.length, [o, c]); };
  const go = async (id) => { await ev(`IPTV.App.go('${id}')`); await until(`document.querySelectorAll('${active}.li').length>3`); await sleep(300); };

  // is a Christmas picture shown there?
  const deco = (sel, part) => ev(`(function(){var e=document.querySelector('${active}${sel}')||document.querySelector('${sel}');if(!e)return false;var s=getComputedStyle(e,'${part || ''}');return getComputedStyle(e).display!=='none'&&s.content!=='none'&&/xmas/.test(s.backgroundImage)})()`);

  /* ---------- themes ---------- */
  for (const [d, want] of [['2026,11,19,23,59', 'midnight'], ['2026,11,20', 'christmas'], ['2026,11,31', 'christmas'], ['2027,0,1', 'christmas'], ['2027,0,7,23,59', 'christmas'], ['2027,0,8', 'midnight'], ['2027,6,1', 'midnight'], ['2027,11,25', 'christmas']])
    check('theme on ' + d.split(',').map((x, i) => (i === 1 ? Number(x) + 1 : x)).join('-') + ': ' + want, await theme(d) === want, await theme(d));
  await set({ theme: 'pink', xmasSkip: 2026 });
  check('an own color picked at Christmas wins until January 7', await theme('2026,11,25') === 'pink' && await theme('2027,0,5') === 'pink' && await theme('2027,2,1') === 'pink');
  check('and the next Christmas begins by itself again', await theme('2027,11,24') === 'christmas');
  await set({ theme: 'nonsense', layout: 'nonsense' }); check('unknown values give the default', await theme('2027,6,1') === 'midnight' && await attr('layout') === 'cinema');
  // from here on the calendar of the page is a summer day, then Christmas
  const clock = async (d) => { await ev(`(function(){if(!window._season)window._season=IPTV.look.season;IPTV.look.season=function(x){return window._season(x||new Date(${d}))};IPTV.look.apply()})()`); };
  await set({ theme: 'midnight', xmasSkip: 0, layout: 'cinema' }); await clock('2027,6,1');

  await ev(`IPTV.App.login({type:'xtream',name:'Big',server:'http://localhost:5203',username:'u',password:'p'},true)`);
  await until(`document.querySelectorAll('[data-group=row-new-series] .card').length>5&&!!IPTV.App.lib.peek('live')`);
  await ev(`(function(){var S=IPTV.Store,p=IPTV.App.profile.id,v=IPTV.App.lib.peek('vod').items;v.slice(3,5).forEach(function(m,i){S.setResume(p,'vod:'+m.id,{item:m,pos:30,dur:600,ts:Date.now()-i})});S.toggleFav(p,IPTV.App.lib.peek('live').items[40])})()`);
  check('the default is today\'s look', await attr('layout') === 'cinema' && await color('ink') === '#08090c' && await color('focus') === '#ffffff');

  await go('settings').catch(() => 0); await ev(`IPTV.Nav.focus(document.querySelector('.to-look'))`); await key(OK);
  check('Settings opens Appearance', await ev(screenName) === 'appearance' && await count('.colors .look') === 7 && await count('.look') === 10); await view('appearance');
  check('it starts on the color in use', await text('.look.focused .name') === 'Midnight blue');
  await key(RIGHT); await key(OK); check('OK uses a color at once', await attr('theme') === 'pink' && await color('blue') === '#ff5c93' && await text('.colors .selected .name') === 'Pink');
  check('the logo keeps its own colors', await ev(`getComputedStyle(document.querySelector('.nav .mark svg')).backgroundColor`) === 'rgb(255, 240, 244)');
  await key(LEFT, 3); await key(RIGHT, 6); await key(OK); check('Christmas can be chosen on any day', await attr('theme') === 'christmas' && await deco('.nav','::before')); await look('christmas');
  await key(LEFT, 4); await key(OK); check('purple', await attr('theme') === 'purple');
  await clock('2026,11,24'); check('Christmas begins while the app is open', await attr('theme') === 'christmas');
  await ev(`IPTV.App.back()`); await key(OK); check('the page says that it ends by itself', /January 7/.test(await text('.note')) && await text('.colors .selected .name') === 'Christmas');
  await key(LEFT, 6); await key(RIGHT, 3); await key(OK); check('another color can be used at Christmas', await attr('theme') === 'green');
  await key(RIGHT, 3); await key(OK); check('and Christmas again', await attr('theme') === 'christmas');
  await clock('2027,0,8'); check('afterwards the own color is back', await attr('theme') === 'green');
  await clock('2027,6,1');

  /* ---------- Classic ---------- */
  await key(DOWN); check('DOWN goes to the layouts', await ev(`!!IPTV.Nav.current.closest('[data-group=layouts]')`), await ev(focus)); await key(LEFT, 3); await key(RIGHT);
  const t0 = Date.now(); await key(OK); check('Classic is used at once (' + (Date.now() - t0) + ' ms)', await attr('layout') === 'classic' && await ev(screenName) === 'appearance' && await text('.look.focused .name') === 'Classic', await ev(focus)); await view('classic-appearance');
  await key(BACK); check('BACK goes to Settings, on the same button', await ev(screenName) === 'settings' && await is('to-look')); await view('classic-settings');
  await key(BACK); check('and Home', await ev(screenName) === 'home'); await until(`document.querySelectorAll('${active}.name-row').length>5`); await view('classic-home');
  check('Home is a list with the title beside it', await is('name-row') && /WALL|Inception/.test(await ev(focus)) && (await text('.about-title .t')).length > 3, [await ev(focus), await text('.about-title')]);
  await key(UP); check('headings are never chosen', await is('name-row')); await key(DOWN, 2); check('DOWN jumps over a heading', await is('name-row') && /Channel 41/.test(await ev(focus)), await ev(focus)); await sleep(300); check('a channel shows its guide', /Channel 41/.test(await text('.about-title .guide .t')));
  await key(UP); check('UP jumps back over it', await is('name-row') && !/Channel/.test(await ev(focus)), await ev(focus)); await key(DOWN, 2);
  const here = await ev(focus); await key(LEFT); check('LEFT opens the menu on Home', await is('nav-item') && await ev(focus) === 'Home', await ev(focus)); await key(RIGHT); check('RIGHT returns to the same line', await ev(focus) === here, [here, await ev(focus)]);
  await key(BACK); check('BACK returns to the top', await is('name-row') && await ev(`IPTV.List.of(IPTV.Nav.current).last`) === 1); await key(BACK); check('then asks before leaving', /Exit/.test(await ev(`document.getElementById('dialog').textContent`))); await key(BACK);

  await key(LEFT); await key(DOWN); await key(OK); await sleep(900); await key(BACK); check('Home by BACK after using the menu: on its list', await ev(screenName) === 'home' && await is('name-row') && await ev(`document.querySelector('.screen.active').contains(IPTV.Nav.current)`), await ev(focus));
  await key(LEFT); await key(DOWN, 2); check('the menu goes up and down', await ev(focus) === 'Movies', await ev(focus)); await key(OK); await until(`document.querySelectorAll('${active}.name-row').length>5`); await view('classic-movies');
  await key(RIGHT); await key(DOWN, 3); check('movies are a light list', await is('name-row') && await count('.name-row') < 30, await count('.name-row')); await sleep(700); check('with the story beside it', /A story/.test(await text('.about-title .plot')));
  const film = await ev(focus); await key(LEFT); check('LEFT goes to the categories', await is('cat')); await key(LEFT); check('and once more to the menu, which shows its names', await is('nav-item') && await ev(`document.querySelector('${active}.nav.side.open .nav-item span').offsetWidth>30`)); await look('classic-menu'); await key(RIGHT); check('RIGHT goes back to the categories', await is('cat') && !await count('.nav.open'));
  await key(RIGHT); check('and to the same movie', await ev(focus) === film, [film, await ev(focus)]); await key(UP, 5); check('UP reaches the sort button', /Sort/.test(await ev(focus)), await ev(focus)); await key(DOWN);
  await key(OK); check('OK opens the details', await ev(screenName) === 'details'); await view('classic-details'); await key(BACK); check('BACK returns to the list', await is('name-row'));
  await go('live'); await view('classic-live'); await key(RIGHT); await key(DOWN); check('a channel has its star', await ev(`!!IPTV.Nav.current._fav`)); await key(OK); check('a channel plays', await until(playing, 60000)); check('the menus are not over the video', await ev(`getComputedStyle(document.querySelector('.nav')).visibility`) === 'hidden'); await leave(); check('and BACK returns to it', await is('row') && /Channel 2/.test(await ev(focus)), await ev(focus));
  await go('series'); await key(RIGHT); await key(OK); await until(`document.querySelectorAll('${active}.episodes .row').length===2`); await view('classic-series'); await key(RIGHT, 2); check('episodes are reached', await is('row')); await key(LEFT); check('LEFT goes to the buttons, not to the menu', await is('btn'), await ev(focus)); await key(LEFT, 2); check('then to the menu', await is('nav-item'));
  await ev(`IPTV.App.go('search')`); await sleep(900); await view('classic-search'); await key(LEFT); check('search: LEFT of the first key is the menu', await is('nav-item')); await key(RIGHT); check('and back', await is('key'));
  await ev(`IPTV.App.go('pc')`); await view('classic-pc');

  /* ---------- Simple ---------- */
  const layout = async (id) => { await ev(`IPTV.App.go('settings')`); await ev(`document.querySelector('.to-look')._onSelect()`); await ev(`document.querySelector('[data-id=${id}]')._onSelect()`); await sleep(200); };
  await layout('simple'); check('Simple', await attr('layout') === 'simple' && await text('.look.focused .name') === 'Simple'); await view('simple-appearance'); await key(BACK, 2); await sleep(200);
  check('Home has four buttons', await count('.tile') === 4 && await is('tile') && await ev(focus) === 'Live TV'); await view('simple-home');
  await key(RIGHT); await key(DOWN); check('one is for what was started', /Continue watching.*(WALL|Inception)/.test(await ev(focus)), await ev(focus)); await key(OK); check('two started movies are shown as pictures', await ev(screenName) === 'going' && await count('.card') === 2); await view('simple-continue');
  await key(OK); check('and continue', await until(`IPTV.Player.isOpen()`)); await until(playing, 60000); await leave(); await sleep(300); check('BACK returns to them', await ev(screenName) === 'going' && await is('card'), await ev(focus)); await key(BACK); check('and to the same button', await is('tile') && /Continue/.test(await ev(focus)));
  await key(LEFT); await key(UP); await key(OK); await until(`document.querySelectorAll('${active}.big').length>5`); await view('simple-live');
  check('favorite channels are first', /Channel 41/.test(await text('.big')) && await count('.big .icon:not(.hidden)') === 1, await text('.big')); check('tiles stand in rows', await ev(`(function(){var t=document.querySelectorAll('${active}.big');return t[0].getBoundingClientRect().top===t[1].getBoundingClientRect().top})()`));
  await key(RIGHT); await key(405); check('the yellow key marks a channel', await ev(`!IPTV.Nav.current.querySelector('.icon').classList.contains('hidden')&&IPTV.Store.favorites(IPTV.App.profile.id).live.length===2`)); await key(405); await key(OK); check('a channel plays there too', await until(playing, 60000)); await leave(); check('BACK returns to the channels', await is('big'), await ev(focus));
  await key(UP); check('UP goes to the buttons', await is('chip')); await key(RIGHT, 3); check('the last one is for categories', await ev(focus) === 'Categories', await ev(focus)); await key(OK); check('it lists them large', await ev(screenName) === 'pick' && await count('.row') > 8); await view('simple-categories');
  await key(DOWN, 3); const cat = await ev(`IPTV.Nav.current.querySelector('.n').textContent`); await key(OK); await sleep(300); check('a category opens', await ev(screenName) === 'browse' && (await text('.chip.selected')) === 'Category: ' + cat && await is('big'), [cat, await text('.chip.selected'), await ev(focus)]); await view('simple-category');
  await key(BACK); check('BACK goes straight home', await ev(screenName) === 'home');
  await go('vod'); check('large posters', await is('card') && await count('.card') < 40); await view('simple-movies'); await key(DOWN); await key(OK); check('details', await ev(screenName) === 'details'); await view('simple-details'); await key(BACK); check('back at the poster', await is('card'));
  await key(UP, 2); await key(RIGHT); await key(OK); check('no favorites yet', /No favorites/.test(await text('.empty')) && await is('chip'), [await text('.empty'), await ev(focus)]); await key(BACK);
  await key(UP); await key(RIGHT, 6); check('Settings are reached at the top', await ev(`IPTV.Nav.current.getAttribute('aria-label')`) === 'Settings'); await key(DOWN); check('DOWN returns to the buttons', await is('tile'));

  /* ---------- kept after a restart, Arabic, only a computer ---------- */
  // the loading screen
  await cdp('Page.reload'); const boot = `!!document.querySelector('#loader.boot')`;
  check('the loading screen is there from the first moment', await until(`!!document.querySelector('#loader-logo .play')&&${boot}`, 4000)); await sleep(650); await look('boot');
  check('it covers the screen, with the name', await ev(`(function(){var r=document.getElementById('loader').getBoundingClientRect();return r.left===0&&r.top===0&&Math.abs(r.width-innerWidth)<2&&Math.abs(r.height-innerHeight)<2&&/Ellie Pro Player/.test(document.getElementById('loader').textContent)})()`));
  check('it goes away by itself', await until(`!document.querySelector('#loader.boot')&&document.getElementById('loader').classList.contains('hidden')`, 8000));
  check('Home is ready behind it', await ev(`!!IPTV.App.lib.peek('vod')`));
  await ev(`IPTV.util.showLoader('Connecting…')`); await sleep(400); await look('loader'); await ev(`IPTV.util.hideLoader()`); check('the loader closes', await ev(`document.getElementById('loader').classList.contains('hidden')`));
  await reload(); await until(`document.querySelectorAll('.tile').length===4`); check('the layout is kept after a restart', await attr('layout') === 'simple' && await ev(screenName) === 'home');
  await set({ lang: 'ar', layout: 'classic', theme: 'pink', xmasSkip: 2026 }); await reload(); await until(`document.querySelectorAll('${active}.name-row').length>5`); await sleep(300);
  check('Arabic: the menu is on the right', await ev(`document.querySelector('${active}.nav.side').getBoundingClientRect().right`) === 1920 * SCALE); await view('ar-classic-home');
  await key(RIGHT); check('RIGHT opens it', await is('nav-item')); await key(LEFT); check('LEFT returns', await is('name-row')); await go('vod'); await view('ar-classic-movies');
  await layout('simple'); await key(BACK, 2); await view('ar-simple-home'); check('the first button is on the right', await ev(`document.querySelector('${active}.tile').getBoundingClientRect().right`) > 1700 * SCALE); await go('live'); await view('ar-simple-live'); await layout('cinema'); await view('ar-appearance');
  check('no text was missing', await ev(`Object.keys(IPTV.i18n.missing).length`) === 0, await ev(`Object.keys(IPTV.i18n.missing)`));
  await set({ lang: 'en' }); await reload();
  for (const l of ['classic', 'simple', 'cinema']) {
    await set({ layout: l }); await ev(`IPTV.App.login({type:'pc',name:'PC'},true)`); await until(`IPTV.App.profile&&IPTV.App.profile.type==='pc'&&${screenName}==='pc'`); await key(BACK); await sleep(200);
    check(l + ' works with only a computer', await ev(screenName) === 'home' && await ev(`!!IPTV.Nav.current&&document.querySelector('.screen.active').contains(IPTV.Nav.current)`) && !/Live TV/.test(await text('.nav')), await ev(focus)); await view('pc-only-' + l);
  }

  /* ---------- the Christmas pictures ---------- */
  check('all Christmas pictures can be shown', await ev(`Promise.all(['tree.webp','snow.svg','snow-large.svg','ornaments.svg','ornaments-large.svg','hat.svg'].map(function(f){return new Promise(function(r){var i=new Image();i.onload=function(){r(i.naturalWidth>0)};i.onerror=function(){r(false)};i.src='xmas/'+f})})).then(function(l){return l.every(Boolean)})`));
  await ev(`(function(){var p=IPTV.Store.profiles().filter(function(x){return x.type==='xtream'})[0];IPTV.App.login(p)})()`); await until(`IPTV.App.profile&&IPTV.App.profile.type==='xtream'&&!!IPTV.App.lib.peek('vod')`);
  for (const lang of ['en', 'ar']) for (const l of ['cinema', 'classic', 'simple']) {
    const n = 'xmas-' + lang + '-' + l;
    await set({ lang, layout: l, theme: 'christmas', xmasSkip: 0 }); await cdp('Page.reload'); await until(`!!document.querySelector('#loader-logo .play')&&${boot}`, 4000); await sleep(450);
    if (l === 'cinema') { check(n + ': tree and snow on the loading screen', await deco('.boot .xmas') && await deco('.boot .xmas', '::before') && await deco('.boot .loader-mark', '::after') && await ev(`document.querySelector('.loader-greet').offsetHeight>20`)); await look(n + '-boot'); }
    await until(ready); await until(`${screenName}==='home'&&!!document.querySelector('${active}.${l === 'cinema' ? 'card' : l === 'classic' ? 'name-row' : 'tile'}')`); await sleep(500); await view(n);
    check(n + ': hat on the logo', await deco('.nav .mark', '::after'));
    if (l === 'cinema') check(n + ': the tree is beside the title, behind everything', await deco('.xmas', '::before') && await ev(`(function(){var a=document.querySelector('${active}.xmas').getBoundingClientRect(),h=document.querySelector('${active}.hero .btn').getBoundingClientRect();return a.right<h.left||a.left>h.right})()`));
    if (l === 'cinema') check(n + ': the tree touches neither the poster nor the menu', await ev(`(function(){var s=${SCALE},x=document.querySelector('${active}.xmas'),c=getComputedStyle(x,'::before'),r=x.getBoundingClientRect(),a=r.left/s+parseFloat(c.left),b=a+parseFloat(c.width),t=r.top/s+parseFloat(c.top),p=document.querySelector('${active}.side-poster');p.classList.remove('hidden');var q=p.getBoundingClientRect();p.classList.add('hidden');return a>=0&&b<=1920&&q.width>100&&(q.right/s<=a||q.left/s>=b)&&t>=document.querySelector('${active}.nav').getBoundingClientRect().bottom/s})()`));
    if (l !== 'cinema') check(n + ': no tree over the page', !await count('.xmas'));
    check(n + (l === 'classic' ? ': the tree' : ': the ornaments') + ' touch no button', await deco('.nav', '::before') && await ev(`(function(){var s=${SCALE},n=document.querySelector('${active}.nav'),c=getComputedStyle(n,'::before'),r=n.getBoundingClientRect(),a=r.left/s+parseFloat(c.left),b=a+parseFloat(c.width),t=r.top/s+parseFloat(c.top),d=t+parseFloat(c.height);return a>=0&&b<=1920&&d<=1080&&[].every.call(n.querySelectorAll('.nav-item,.clock,.app-name'),function(e){var q=e.getBoundingClientRect();return !q.width||q.right/s<=a||q.left/s>=b||q.bottom/s<=t||q.top/s>=d})})()`));
    if (l !== 'simple') { await go('vod'); await view(n + '-movies'); check(n + ': no tree in the lists', !await count('.xmas') && !(l === 'classic' && await deco('.nav.side', '::before'))); }
    if (lang === 'en' && l === 'cinema') {
      for (const id of ['live', 'search', 'settings', 'pc']) { await ev(`IPTV.App.go('${id}')`); await sleep(500); await view(n + '-' + id); }
      await set({ xmasSkip: await ev(`IPTV.look.season()`), theme: 'midnight' }); await ev(`IPTV.App.go('home')`); await sleep(300);
      check('no Christmas picture with another color', await attr('theme') === 'midnight' && !await deco('.xmas') && !await deco('.nav', '::before') && !await deco('.nav .mark', '::after'));
    }
  }
  check('no text was missing at Christmas', await ev(`Object.keys(IPTV.i18n.missing).length`) === 0, await ev(`Object.keys(IPTV.i18n.missing)`));
  state.close();
});
