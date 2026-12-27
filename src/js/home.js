/* Home: a large description of the focused title, and rows with what the user most likely wants next. */
(function () {
  'use strict';
  var IPTV = window.IPTV, T = IPTV.t, u = IPTV.util, h = u.h, Store = IPTV.Store, Nav = IPTV.Nav, UI = IPTV.ui;
  var ROW = 24;                                  // titles in a row
  var EVENTS = /highlight|sport|wwe|ufc|wrestling|\u0645\u0628\u0627\u0631\u064a\u0627\u062a|\u0645\u0635\u0627\u0631\u0639/i;   // recordings of matches are not "new movies"

  function Home() {
    var App = IPTV.App, pid = App.profile.id;
    var backdrop = h('div.backdrop'), sidePoster = h('div.side-poster.hidden');
    var hero = h('div.hero', { 'data-group': 'hero' });
    var rows = UI.Rows({ onFocus: preview, onUp: toHero });
    var el = UI.screen('home', [backdrop, h('div.scrim'), sidePoster, UI.topNav('home'), hero, rows.el]);
    var shown = null, featured = null, timer = null, infoCache = {}, loading = false;

    function openItem(item) { if (item.type === 'pc') App.go('pc'); else App.push(IPTV.Screens.Details(item)); }
    function resume(r) { UI.resume(r, function () { render(); }); }
    function epText(r) { return r && r.ep ? T('Season {0}, episode {1}', r.ep.season, r.ep.num) : ''; }

    /* ---------- the description on top ---------- */

    /** e: {item, r}; with buttons only while the user is up there. */
    function drawHero(e, buttons) {
      var item = e && e.item, r = e && e.r, key = item ? item.type + item.id : '';
      clearTimeout(timer);
      hero.innerHTML = '';
      shown = key;
      var poster = item && item.type !== 'pc' && item.type !== 'live' ? item.img : null;
      sidePoster.classList.toggle('hidden', !poster);
      sidePoster.style.backgroundImage = ''; u.bgImage(sidePoster, poster);
      UI.setBackdrop(backdrop, poster || (item && item.type === 'pc' ? item.img : null), item && item.type === 'pc' ? item.img : null);
      var facts = h('div.facts'), plot = h('div.plot', { dir: 'auto' }), actions = h('div.actions');
      if (!item) {
        hero.appendChild(UI.bigTitle(App.profile.name));
        plot.textContent = App.profile.type === 'pc' ? T('Watch the videos of your computer.') : loading ? T('Loading your playlist…') : T('Your playlist is ready. Movies you start and channels you watch will appear here.');
      } else {
        hero.appendChild(UI.bigTitle(item.title || item.name));
        facts.textContent = [epText(r), item.type === 'pc' ? T('On {0}', (IPTV.PC.link() || {}).name || T('your PC')) : item.type === 'live' ? T('Live TV') : UI.factsText(item)].filter(Boolean).join('  ·  ');
      }
      hero.appendChild(facts); hero.appendChild(plot);
      if (buttons) {
        if (r) {
          actions.appendChild(UI.btn(r.dur ? T('Resume, {0}', UI.minLeft(r)) : T('Play next episode'), function () { resume(r); }, 'play'));
          actions.appendChild(UI.btn(item.type === 'pc' ? T('All PC videos') : T('Details'), function () { openItem(item); }));
        } else if (App.profile.type === 'pc') actions.appendChild(UI.btn(T('Open My PC'), function () { App.go('pc'); }, 'play'));
        else {
          if (item) actions.appendChild(UI.btn(T('Details'), function () { openItem(item); }));
          actions.appendChild(UI.btn(T('Watch live TV'), function () { App.go('live'); }, 'play'));
          if (!item) actions.appendChild(UI.btn(T('Browse movies'), function () { App.go('vod'); }));
        }
        hero.appendChild(actions);
      }
      hero._entry = hero.querySelector('.btn');
      if (!item || item.type === 'pc') return;

      function apply(i) {
        if (shown !== key || !facts.parentNode) return;
        if (item.type === 'live') { var g = u.splitEpg(i); if (g.now) { facts.textContent = T('On now until {0}', u.fmtClock(g.now.end)); plot.textContent = g.now.title; } return; }
        var f = {}; Object.keys(i).forEach(function (k) { f[k] = i[k]; });
        if (!Number(f.rating)) f.rating = item.rating;
        facts.textContent = [epText(r), UI.factsText(f)].filter(Boolean).join('  ·  ');
        plot.textContent = i.plot || '';
        if (i.backdrop) UI.setBackdrop(backdrop, poster, i.backdrop);
      }
      if (infoCache[key]) { apply(infoCache[key]); return; }
      // Ask only when the user rests on a title, so moving along a row does not flood the provider.
      timer = setTimeout(function () {
        if (IPTV.Player.isOpen()) return;
        var req = item.type === 'live' ? App.source.shortEpg(item) : item.type === 'series' ? App.source.seriesInfo(item).then(function (d) { return d.info; }) : App.source.vodInfo(item);
        req.then(function (i) { infoCache[key] = i; apply(i); }, function () {});
      }, buttons ? 0 : 400);
    }

    var wait = null;
    function preview(row, e) {
      clearTimeout(wait);
      var key = e.item.type + e.item.id;
      hero.classList.add('small');
      if (key === shown && !hero.querySelector('.btn')) return;
      wait = setTimeout(function () { if (el.classList.contains('active') && rows.el.contains(Nav.current)) drawHero(e, false); }, 160);
    }
    function toHero() {
      clearTimeout(wait);
      rows.top(); hero.classList.remove('small');
      drawHero(featured, true);
      return Nav.focusFirst(hero);
    }

    /* ---------- rows ---------- */
    function entries(items) { return items.slice(0, ROW).map(function (it) { return { item: it, onSelect: function () { openItem(it); } }; }); }

    function list(type) { var d = App.source && UI.lib().peek(type); return d ? UI.allowed(d) : null; }

    /** The rows of one type only change with new lists, not each time Home is shown. */
    function fresh(type) {
      var d = list(type), kept = {};
      if (!d) return [];
      if (d.home) return d.home;
      var names = {};
      d.cats.forEach(function (c) { names[c.id] = c.name; });
      var items = IPTV.unique(d.items.filter(function (it) { return !EVENTS.test(names[it.cat] || ''); })), dated = items.some(function (it) { return it.added; });
      var out = [{ id: 'new-' + type, kind: 'poster', title: type === 'vod' ? (dated ? T('New movies') : T('Movies')) : dated ? T('New series') : T('Series'), items: entries(dated ? UI.sortItems(items, 'new') : items) }];
      out[0].items.forEach(function (e) { kept[e.item.id] = 1; });
      // good films of the last two years of additions, so the row changes with the playlist
      var since = Date.now() / 1000 - 2 * 365 * 86400;
      var top = items.filter(function (it) { var r = Number(it.rating); return r >= 7.2 && r < 9.3 && it.added > since && !kept[it.id]; });
      if (top.length > 7) out.push({ id: 'top-' + type, kind: 'poster', title: type === 'vod' ? T('Top rated movies') : T('Top rated series'), items: entries(UI.sortItems(top, 'rating')) });
      return (d.home = out);
    }

    function render() {
      if (!App.profile || !el.parentNode) return;
      var cw = Store.continueWatching(pid), favs = Store.favorites(pid), open = function (it) { return Store.adultUnlocked || !it.adult; };
      cw.forEach(function (r) { if (r.item.type === 'pc') r.item.img = IPTV.PC.thumb(r.item.id); });     // changes with the address of the PC
      function channels(l) { return l.slice(0, ROW).map(function (it, i) { return { item: it, onSelect: function () { UI.playLiveList(l, i, function () { render(); }); } }; }); }
      var recent = Store.history(pid, 'live').map(function (x) { return x.item; });
      var going = {}; cw.forEach(function (r) { going[r.item.type + r.item.id] = 1; });
      var seen = Store.history(pid).filter(function (x) { return x.item.type !== 'live' && x.item.type !== 'pc' && !going[x.item.type + x.item.id]; }).map(function (x) { return x.item; });
      var movies = fresh('vod'), series = fresh('series');
      rows.set([
        { id: 'cw', kind: 'poster', title: T('Continue watching'), items: cw.map(function (r) {
          return { item: r.item, r: r, progress: r.dur ? r.pos / r.dur : 0, name: r.ep ? T('S{0} E{1}', r.ep.season, r.ep.num) + ' ' + r.item.name : '', onSelect: function () { resume(r); } };
        }) },
        { id: 'favs', kind: 'channel', title: T('Favorite channels'), items: channels(favs.live.filter(open)) },
        { id: 'recent', kind: 'channel', title: T('Recent channels'), items: channels(recent) },
        movies[0], series[0],
        { id: 'mine', kind: 'poster', title: T('My favorites'), items: entries(favs.vod.concat(favs.series).filter(open)) },
        movies[1], series[1],
        { id: 'seen', kind: 'poster', title: T('Recently watched'), items: entries(seen) }
      ].filter(Boolean));
      var first = cw[0] ? { item: cw[0].item, r: cw[0] } : movies[0] && movies[0].items[0] && movies[0].items[0].item.img ? movies[0].items[0] : null;
      featured = first;
      if (!rows.el.contains(Nav.current) || !document.body.contains(Nav.current)) {
        var inHero = hero.contains(Nav.current), lost = !Nav.current || !document.body.contains(Nav.current);
        hero.classList.remove('small');
        drawHero(featured, true);
        if (inHero || lost) Nav.focusFirst(hero);
      }
    }

    function loadLists() {
      if (App.profile.type === 'pc') return;
      loading = true;
      UI.ready('vod').then(render, function () {}).then(function () { return UI.ready('series'); }).then(function () { loading = false; render(); }, function () { loading = false; render(); });
    }

    return {
      name: 'home', el: el,
      onShow: function (first) {
        if (first) loadLists();
        render();
        if (first) Nav.focusFirst(hero);
      },
      onData: function (type) { if (type !== 'live') render(); },
      onBack: function () {
        // From far down, BACK first returns to the top.
        if (rows.el.contains(Nav.current)) { toHero(); return true; }
        App.confirmExit(); return true;
      }
    };
  }

  IPTV.Screens.Home = Home;
})();
