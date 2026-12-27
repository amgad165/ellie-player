// Checks Home, saved lists, search and long lists with a large sample provider.   node tools/test-smart.js
'use strict';
const state = require('./sample-provider')(5190);
require('./harness').run(5184, 9336, async ({ sleep, check, cdp, ev, key, until, look, menu, count, active, screenName, focus, playing, UP, LEFT, RIGHT, DOWN, OK, BACK }) => {
  const time = `document.getElementById('video').currentTime`, has = (sel) => ev(`(document.querySelector('${sel}')||{}).textContent||''`);
  const search = async (q) => { await ev(`(function(){var i=document.querySelector('${active}input');i.value=${JSON.stringify(q)};i.dispatchEvent(new Event('input'))})()`); await sleep(700); };
  await ev(`IPTV.App.login({type:'xtream',name:'Big',server:'http://localhost:5190',username:'u',password:'p'},true)`);
  check('Home shows new movies', await until(`document.querySelectorAll('[data-group=row-new-vod] .card').length>5`), await ev(`document.body.textContent.slice(0,300)`));
  check('Home shows new series', await until(`document.querySelectorAll('[data-group=row-new-series] .card').length>5`)); await sleep(700); await look('home');
  await key(DOWN); check('DOWN goes into the first row', /19999/.test(await ev(focus)), await ev(focus)); await key(RIGHT, 9); check('row scrolls sideways', /19990/.test(await ev(focus)), await ev(focus)); await sleep(700); await look('home-row');
  await key(DOWN); check('next row', /Show/.test(await ev(focus)), await ev(focus)); await key(BACK); check('BACK returns to the top of Home', await ev(`IPTV.Nav.current.classList.contains('btn')`));

  // saved lists
  await until(`!!IPTV.App.lib.peek('live')`, 20000); await sleep(3500);
  const calls = state.calls.get_vod_streams; await cdp('Page.reload'); await sleep(300);
  check('second start opens Home from the saved lists', await until(`window.IPTV&&IPTV.App&&IPTV.App.profile&&document.querySelectorAll('[data-group=row-new-vod] .card').length>5`, 8000));
  await sleep(6000); check('fresh lists are not downloaded again', state.calls.get_vod_streams === calls, state.calls);
  check('all movies came back', await ev(`IPTV.App.lib.peek('vod').items.length`) === 20000);

  // search
  await menu(5); check('search opens on its keyboard', await ev(`IPTV.Nav.current.classList.contains('key')`)); await sleep(900); await look('search-empty');
  await key(OK); check('a key writes', await ev(`document.querySelector('${active}input').value`) === 'a');
  const first = `(function(){var c=document.querySelector('${active}.card .name');return c?c.textContent:''})()`;
  for (const [q, want] of [['spider man', /Spider-Man/], ['spiderman', /Spider-Man/], ['fast furious', /Fast & the Furious/], ['potter harry', /Harry Potter/], ['inceptoin', /Inception/], ['wall e', /WALL/], ['احمد', /أحمد/], ['مؤسسه', /المؤسسة/], ['pokemon', /Pokémon/], ['sinners', /^Sinners$/]]) {
    await search(q); check('search: ' + q, want.test(await ev(first)), await ev(first));
  }
  check('4K and normal copy are one result', await count('.card') === 1); await look('search');
  await search('karate kid'); check('different films with one name stay apart', await count('.card') === 2, await count('.card'));
  await search('river'); check('results are drawn only where visible', await count('.card') < 60 && /Movies \d+/.test(await has('.tools')) || await count('.card') < 60, await count('.card'));
  const ms = await ev(`(function(){var l=IPTV.App.lib,d={vod:l.peek('vod').items,series:l.peek('series').items,live:l.peek('live').items},t=performance.now();for(var i=0;i<10;i++)IPTV.search('golden garden',d);return (performance.now()-t)/10})()`);
  check('search is quick (' + Math.round(ms) + ' ms)', ms < 60);
  await search('sinners'); await ev(`document.querySelector('${active}.card')._onSelect()`); await until(`${screenName}==='details'`); await sleep(600);
  check('versions can be chosen', await ev(`(function(){var n=[].map.call(document.querySelectorAll('.picks .chip'),function(c){return c.textContent});return n.length===2&&n[0]!==n[1]})()`) && /4K/.test(await has('.picks')), await has('.picks')); await look('versions');
  await key(BACK); check('search is still there after BACK', await ev(`document.querySelector('${active}input').value`) === 'sinners'); await search('');
  check('recent searches are offered', /sinners/.test(await has('[data-group=row-past]'))); await key(BACK, 3);

  // long list and coming back to it
  await ev(`IPTV.App.go('vod')`); await until(`document.querySelectorAll('${active}.card').length>5`); await key(RIGHT); await key(DOWN, 12); await key(RIGHT, 2); await sleep(500);
  const at = await ev(focus); check('long grid stays light', await count('.card') < 50, await count('.card')); await look('grid');
  await key(34); check('CH- moves one page', await ev(focus) !== at); await key(33); check('CH+ moves back', await ev(focus) === at, [at, await ev(focus)]);
  await ev(`IPTV.App.go('home')`); await ev(`IPTV.App.go('vod')`); await sleep(500); check('section reopens at the same movie', await ev(focus) === at, [at, await ev(focus)]);
  await key(BACK); await key(DOWN); await sleep(600); check('resting on a category shows it', /Nothing|No favorites/.test(await has(active + '.items'))); await key(DOWN); await sleep(600); check('category is previewed', await count('.items .card') > 5);
  await key(RIGHT); check('RIGHT goes to the titles', await ev(`IPTV.Nav.current.classList.contains('card')`)); await key(UP); check('UP reaches the sort button', /Sort/.test(await ev(focus)));
  await key(OK); check('sort changes the order', /Newest/.test(await ev(focus)) && Number((await ev(first)).split(' ').pop()) > 19000, await ev(first)); await key(BACK);

  state.close();
});
