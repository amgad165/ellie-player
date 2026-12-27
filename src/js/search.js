/* Search: our own keyboard on the left, results on the right while typing. */
(function () {
  'use strict';
  var IPTV = window.IPTV, T = IPTV.t, u = IPTV.util, h = u.h, Store = IPTV.Store, Nav = IPTV.Nav, UI = IPTV.ui, KEY = IPTV.KEY;
  var LAYOUT = {
    en: 'abcdefghijklmnopqrstuvwxyz1234567890'.split(''),
    ar: 'ابتثجحخدذرزسشصضطظعغفقكلمنهويةىءئؤ'.split('')
  };
  var TYPES = ['vod', 'series', 'live', 'pc'];
  var ORDER = [['best', T('Best match')], ['new', T('Newest first')], ['rating', T('Top rated')]];
  var lang = IPTV.i18n.lang;      // stays as chosen until the app is closed

  function Search() {
    var App = IPTV.App, pid = App.profile.id;
    var input = h('input.focusable', { type: 'text', placeholder: T('Movie, series or channel'), autocomplete: 'off', spellcheck: 'false', dir: 'auto' });
    var keysEl = h('div.keys', { 'data-group': 'keys', 'data-row': '1' });
    var chips = h('div.tools', { 'data-group': 'filters' });
    var note = h('div.search-note', { dir: 'auto' });
    var area = h('div.search-area');
    var el = UI.screen('search', [UI.topNav('search'), h('div.search-side', null, [h('div.search-box.field', null, [input]), keysEl,
      h('div.hint', { text: T('Press OK on the text box to use the keyboard of your TV.') })]), chips, note, area]);
    var data = null, timer = null, result = null, filter = 'all', order = 'best', rows = null;

    /* ---------- keyboard ---------- */
    function key(label, act, cls, aria) { return h('div.key' + (cls ? '.' + cls : ''), { focusable: true, onSelect: act, 'aria-label': aria }, [label]); }
    function drawKeys(focusName) {
      keysEl.innerHTML = ''; keysEl.dir = lang === 'ar' ? 'rtl' : 'ltr';
      LAYOUT[lang].forEach(function (c) { keysEl.appendChild(key(c, function () { put(c); })); });
      for (var i = LAYOUT[lang].length; i < 36; i++) keysEl.appendChild(h('div.key.none'));
      var other = key(lang === 'en' ? 'عربي' : IPTV.i18n.names.en, function () { lang = lang === 'en' ? 'ar' : 'en'; drawKeys('lang'); }, 'w2');
      keysEl.appendChild(key(T('Space'), function () { put(' '); }, 'w2'));
      keysEl.appendChild(key(u.icon('erase', 34), erase, 'w1', T('Delete')));
      keysEl.appendChild(key(T('Clear'), function () { input.value = ''; changed(); }, 'w1b'));
      keysEl.appendChild(other);
      if (focusName === 'lang') Nav.focus(other);
    }
    function put(c) { if (c === ' ' && !/\S$/.test(input.value)) return; input.value += c; changed(); }
    function erase() { input.value = input.value.slice(0, -1); changed(); }
    function changed() { clearTimeout(timer); timer = setTimeout(run, 140); }

    /* ---------- results ---------- */
    function ensure() {
      if (data) return Promise.resolve(data);
      var pc = IPTV.PC.link() ? IPTV.PC.library(300000).then(function (d) {
        d.videos.forEach(function (v) { v.n = ' ' + IPTV.text.norm(v.name) + ' '; });
        return d.videos;
      }, function () { return []; }) : [];
      return Promise.all(['vod', 'series', 'live'].map(function (t) { return UI.ready(t).then(function (d) { return d.items; }, function () { return []; }); }).concat([pc]))
        .then(function (r) { return (data = { vod: r[0], series: r[1], live: r[2], pc: r[3] }); });
    }

    function run() {
      var q = input.value.trim();
      if (!data) { note.textContent = T('Preparing search…'); clear(); }
      ensure().then(function () {
        if (!el.parentNode || q !== input.value.trim()) return;
        result = q.length > 1 || /[^\x00-\x7f]/.test(q) ? IPTV.search(q, data) : null;
        if (filter !== 'all' && (!result || !result[filter].length)) filter = 'all';
        draw();
      });
    }
    function clear() { area.innerHTML = ''; area._list = null; rows = null; }

    function open(it, t, hits) {
      var q = input.value.trim();
      if (q) Store.addSearch(pid, q);
      if (t === 'live') UI.playLiveList(hits, hits.indexOf(it));
      else if (t === 'pc') UI.playPc(hits, hits.indexOf(it), (Store.getResume(pid, 'vod:' + it.id) || {}).pos || 0);
      else App.push(IPTV.Screens.Details(it));
    }

    function draw() {
      clear(); chips.innerHTML = '';
      if (!result) { note.textContent = ''; suggestions(); return; }
      if (!result.total) { note.textContent = T('No results for “{0}”.', input.value.trim()); return; }
      note.textContent = result.corrected ? T('Showing results for “{0}”', result.corrected) : '';
      var types = TYPES.filter(function (t) { return result[t].length; });
      function chip(id, label) {
        chips.appendChild(h('div.chip' + (filter === id ? '.selected' : ''), { focusable: true, text: label, onSelect: function () {
          filter = id; draw(); Nav.focus(chips.querySelectorAll('.chip')[id === 'all' ? 0 : types.indexOf(id) + 1]);
        } }));
      }
      if (types.length > 1) chip('all', T('All'));
      types.forEach(function (t) { chip(t, UI.TYPE_LABEL[t] + ' ' + result[t].length); });
      var only = filter !== 'all' ? filter : types.length === 1 ? types[0] : null;
      if (only) grid(only); else overview(types);
    }

    function overview(types) {
      // channels first when the words fit them better than any film, for example "bein sport"
      rows = UI.Rows({ onUp: toChips });
      area.appendChild(rows.el);
      rows.set(types.map(function (t) {
        var hits = result[t];
        return { id: t, kind: t === 'live' ? 'channel' : t === 'pc' ? 'wide' : 'poster', title: UI.TYPE_LABEL[t], items: hits.slice(0, 30).map(function (it) { return { item: it, onSelect: function () { open(it, t, hits); } }; }) };
      }));
    }

    function grid(t) {
      var hits = result[t];
      if (t === 'vod' || t === 'series') {
        chips.appendChild(UI.sortChip(ORDER, order, function (v) { order = v; clear(); grid2(); }));
        grid2();
      } else grid2();
      function grid2() {
        var box = h('div.search-grid', { 'data-group': 'results' }), live = t === 'live', pc = t === 'pc', list = order === 'best' || live || t === 'pc' ? hits : UI.sortItems(hits, order);
        area.appendChild(box);
        new IPTV.List({ el: box, items: list, cols: live ? 4 : pc ? 3 : 5, w: live ? 286 : pc ? 365 : 224, h: live ? 130 : pc ? 284 : 366, margin: 24, pad: 60, render: function (it) {
          if (!live) return (pc ? UI.wideCard : UI.posterCard)(it, function () { open(it, t, list); }, { lazy: true, history: true });
          var logo = u.channelLogo(it, true), tile = h('div.ch-tile', { focusable: true, onSelect: function () { open(it, t, list); } }, [logo, h('div.n', { dir: 'auto', text: it.name })]);
          tile._load = logo._load;
          return tile;
        } });
      }
    }

    /** Before typing: what was searched and watched last, and what is new. */
    function suggestions() {
      rows = UI.Rows({});
      area.appendChild(rows.el);
      function cards(l) { return l.map(function (it) { return { item: it, onSelect: function () { App.push(IPTV.Screens.Details(it)); } }; }); }
      rows.set([
        { id: 'past', kind: 'text', title: T('Recent searches'), items: Store.searches(pid).map(function (q) { return { name: q, onSelect: function () { input.value = q; run(); Nav.focusFirst(keysEl); } }; }) },
        { id: 'seen', kind: 'poster', title: T('Recently watched'), items: cards(Store.history(pid).map(function (x) { return x.item; }).filter(function (it) { return it.type === 'vod' || it.type === 'series'; }).slice(0, 12)) },
        { id: 'new', kind: 'poster', title: T('New movies'), items: data ? cards(IPTV.unique(UI.sortItems(data.vod, 'new').slice(0, 30)).slice(0, 18)) : [] }
      ]);
    }
    function toResults() {
      var box = area.querySelector('.search-grid');
      if (box && box._list) box._list.focus(box._list.last);
      else if (rows && rows.count()) rows.focus(0);
    }
    function toChips() { var c = chips.querySelector('.chip.selected') || chips.querySelector('.chip'); if (c) Nav.focus(c); return !!c; }

    input.addEventListener('input', changed);

    return {
      name: 'search', el: el,
      onShow: function (first) {
        if (!first) { if (!result) draw(); if (!Nav.current || !el.contains(Nav.current)) Nav.focusFirst(keysEl); return; }
        drawKeys(); Nav.focusFirst(keysEl); run();
      },
      /** A USB or Bluetooth keyboard and the number keys write directly. */
      onKey: function (code, e) {
        if (code === (IPTV.rtl ? KEY.LEFT : KEY.RIGHT) && keysEl.contains(Nav.current)) {     // past the last key: into the results
          if (!Nav.move('right')) toResults();
          return true;
        }
        if (code === 8 && input.value) { erase(); return true; }
        if (e && e.key && e.key.length === 1 && !e.ctrlKey && !e.altKey && code !== KEY.ENTER) { put(e.key); return true; }
        return false;
      },
      onBack: function () {
        // From the results, BACK first returns to the keyboard.
        if (area.contains(Nav.current) || chips.contains(Nav.current)) { Nav.focus(Nav.memory.keys && keysEl.contains(Nav.memory.keys) ? Nav.memory.keys : keysEl.firstChild); return true; }
        return false;
      },
      onLeave: function () { clearTimeout(timer); }
    };
  }

  IPTV.Screens.Search = Search;
})();
