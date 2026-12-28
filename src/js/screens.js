/* All UI screens. Each factory returns {name, el, onShow?, onKey?, onBack?}.
 * App (app.js) keeps them in a stack: push() opens one, back() returns to the previous. */
(function () {
  'use strict';
  var IPTV = window.IPTV, T = IPTV.t, u = IPTV.util, h = u.h, Store = IPTV.Store, Nav = IPTV.Nav;
  var App; // set in init
  var ADULT = /adult|xxx|porn|\+18|18\+|for adults/i;
  var TYPE_LABEL = { live: T('Live TV'), vod: T('Movies'), series: T('Series'), pc: T('My PC') };
  var CHUNK = 60;

  function screen(name, children, cls) {
    return h('div.screen' + (cls ? '.' + cls : ''), { 'data-screen': name }, children);
  }

  /** Render a long list in chunks: more items are added when focus gets near the end. */
  function renderChunked(container, items, renderOne) {
    var shown = 0;
    function more() {
      var end = Math.min(items.length, shown + CHUNK);
      for (var i = shown; i < end; i++) {
        (function (idx) {
          var el = renderOne(items[idx], idx);
          var target = el.classList.contains('focusable') ? el : el.querySelector('.focusable');
          if (target) {
            var prev = target._onFocus;
            target._onFocus = function (t) { if (prev) prev(t); if (idx >= shown - 15 && shown < items.length) more(); };
          }
          container.appendChild(el);
        })(i);
      }
      shown = end;
    }
    more();
  }

  function mark() { var m = h('div.mark'); m.innerHTML = '<svg width="56" height="56" viewBox="0 0 400 400" aria-hidden="true">' + IPTV.look.logo() + '</svg>'; return m; }

  /** The menu on every main screen: at the top, in Classic at the side; in Simple only what its Home does not have. tab: home | live | vod | series | pc | search | settings */
  function topNav(tab) {
    var look = IPTV.look.layout, side = look === 'classic', pcOnly = App.profile && App.profile.type === 'pc';
    var bar = h('div.nav' + (side ? '.side' : ''), { 'data-group': 'nav', 'data-row': '1' }, [mark(), h('div.app-name', { text: IPTV.config.name })]);
    function item(id, children, label) {
      if (side) children = [u.icon(id === 'live' ? 'tv' : id === 'vod' ? 'film' : id, 34), h('span', { text: label || children })];
      var el = h('div.nav-item' + (id === tab ? '.current' : ''), { focusable: true, 'aria-label': label, onSelect: function () {
        if (id === tab && !bar._sub) Nav.move('down'); else App.go(id);
      } }, children);
      if (id === tab) bar._entry = el;
      bar.appendChild(el);
    }
    item('home', T('Home'));
    if (!pcOnly && look !== 'simple') { item('live', T('Live TV')); item('vod', T('Movies')); item('series', T('Series')); }
    if (look !== 'simple') item('pc', T('My PC'));
    bar.appendChild(h('div.space'));
    if (look === 'simple') item('pc', u.icon('pc', 34), T('My PC'));
    item('search', u.icon('search', 34), T('Search')); item('settings', u.icon('settings', 34), T('Settings'));
    bar.appendChild(h('div.clock', { text: u.fmtClock(new Date()) }));
    return bar;
  }

  function btn(label, onSelect, icon, cls) {
    return h('div.btn' + (cls ? '.' + cls : ''), { focusable: true, onSelect: onSelect }, [icon ? u.icon(icon, 28) : null, label]);
  }

  /** extra: progress 0..1, history: look progress and "watched" up, name: other text below, lazy: picture only when the list rests. */
  /** What the pictures and the lists say about a title: progress 0..1, watched, 4K. */
  function marks(item, extra) {
    var m = { progress: extra.progress, seen: false }, group = item.group || [item];
    if (extra.history && item.type === 'vod') group.forEach(function (v) {
      var r = Store.getResume(App.profile.id, 'vod:' + v.id);
      if (r) m.progress = r.pos / r.dur; else if (Store.isWatched(App.profile.id, 'vod:' + v.id)) m.seen = true;
    });
    if (m.progress) m.seen = false;
    m.uhd = group.some(function (v) { return v.tags && v.tags.indexOf('4K') >= 0; });
    return m;
  }

  function posterCard(item, onSelect, extra) {
    extra = extra || {};
    var name = item.title || item.name, m = marks(item, extra), box = h('div.poster', { style: { backgroundColor: u.colorFor(name) } }, [h('div.fallback', { dir: 'auto', text: name })]);
    if (m.progress) box.appendChild(h('div.bar', null, [h('div', { style: { width: Math.round(m.progress * 100) + '%' } })]));
    else if (m.seen) { box.classList.add('seen'); box.appendChild(h('div.seen-mark', null, [u.icon('check', 26)])); }
    if (m.uhd) box.appendChild(h('div.tag', { text: '4K' }));
    var el = h('div.card', { focusable: true, onSelect: onSelect }, [box, h('div.name', { dir: 'auto', text: extra.name || name })]);
    function load() { u.picture(box, item.img); }
    if (extra.lazy) el._load = load; else load();
    return el;
  }

  /** One line of the lists of names in the Classic layout. */
  function nameRow(item, onSelect, extra) {
    extra = extra || {};
    var m = marks(item, extra), logo = item.type === 'live' ? u.channelLogo(item, true) : null, rating = Number(item.rating);
    var el = h('div.row.name-row', { focusable: true, onSelect: onSelect }, [logo, h('div.n', { dir: 'auto', text: extra.name || item.title || item.name }),
      m.seen ? u.icon('check', 26) : null, m.uhd ? h('div.k', { text: '4K' }) : null,
      item.year ? h('div.k', { text: String(item.year).slice(0, 4) }) : null, rating ? h('div.k.score', { text: rating.toFixed(1) }) : null,
      m.progress ? h('div.bar', null, [h('div', { style: { width: Math.round(m.progress * 100) + '%' } })]) : null]);
    if (logo) el._load = logo._load;
    return el;
  }

  function wideCard(item, onSelect, extra) { var c = posterCard(item, onSelect, extra); c.classList.add('wide'); return c; }

  function channelTile(item, onSelect, lazy) {
    var logo = u.channelLogo(item, lazy), el = h('div.ch-tile', { focusable: true, onSelect: onSelect }, [logo, h('div.n', { dir: 'auto', text: item.name })]);
    el._load = logo._load;
    return el;
  }

  function bigTitle(name) { return h('h1.big-title' + (name.length > 34 ? '.long' : name.length > 18 ? '.mid' : ''), { dir: 'auto', text: name }); }

  /** Full-screen picture behind Home and Details: the provider's wide picture, else the poster blurred. */
  function setBackdrop(box, poster, wide) {
    box.innerHTML = '';
    box.classList.remove('has-wide');
    if (!poster && !wide) return;
    var blurred = h('div.blurred'); u.bgImage(blurred, poster);
    box.appendChild(blurred);
    if (!wide || !/^https?:\/\//i.test(wide)) return;
    var img = new Image();
    img.onload = function () {
      if (blurred.parentNode !== box) return;   // another title is shown by now
      var w = h('div.wide'); u.bgImage(w, wide);
      box.appendChild(w); box.classList.add('has-wide');
    };
    img.src = wide;
  }

  function factsText(i) {
    var f = [];
    if (i.year) f.push(String(i.year).slice(0, 4));
    if (i.duration) f.push(u.fmtLength(i.duration));
    if (i.genre) f.push(i.genre);
    if (Number(i.rating)) f.push(T('Rated {0}', Number(i.rating).toFixed(1)));
    if (i.quality) f.push(i.quality);
    return f.filter(Boolean).join('  ·  ');
  }

  function playLiveList(items, idx, onClose) {
    IPTV.Player.open({ kind: 'live', list: items, index: idx, source: App.source, profileId: App.profile.id, onClose: onClose });
  }

  /** Play videos of the connected computer, first checking that it answers. */
  function playPc(videos, idx, startAt, onClose) {
    u.withLoader(T('Connecting to your PC…'), IPTV.PC.connect()).then(function () {
      IPTV.Player.open({ kind: 'pc', list: videos, index: idx, source: IPTV.PC.source, profileId: App.profile.id, startAt: startAt, onClose: onClose });
    }, function (e) {
      App.dialog({ title: T('Your PC cannot be reached'), text: u.errText(e), buttons: [{ label: T('Try again'), action: function () { playPc(videos, idx, startAt, onClose); } }, { label: T('Close') }] });
    });
  }

  /** The texts are put together at the start, so another language means starting again. */
  function setLang(l) { if (l === IPTV.i18n.lang) return; Store.setSetting('lang', l); location.reload(); }
  function langBtn() { return h('div.lang', { 'data-group': 'lang' }, [btn(IPTV.i18n.names[IPTV.rtl ? 'en' : 'ar'], function () { setLang(IPTV.rtl ? 'en' : 'ar'); })]); }

  /** Blue panel with the logo, left of the playlist forms. */
  function brandPanel() {
    var mark = h('div');
    mark.innerHTML = '<svg width="180" height="222" viewBox="94 74 204 252" aria-hidden="true">' + IPTV.look.logo() + '</svg>';
    return h('div.brand-panel', null, [h('div.in', null, [mark, h('div.t', { text: IPTV.config.name }),
      h('div.s', { text: T('Your channels, movies and series in one place.') })])]);
  }

  function visibleCategories(cats) {
    if (!Store.settings().hideAdult) return cats;
    return cats.filter(function (c) { return !ADULT.test(c.name); });
  }

  function itemsAllowed(items, cats) {
    var ok = {}, adult = {};
    cats.forEach(function (c) { ok[c.id] = 1; if (ADULT.test(c.name)) adult[c.id] = 1; });
    if (!Store.settings().hideAdult) {
      items.forEach(function (it) { if (adult[it.cat]) it.adult = true; });   // remembered in favorites/history
      return items;
    }
    return items.filter(function (it) { return ok[it.cat]; });
  }

  /* ---------------- the prepared lists of the open playlist (library.js) ---------------- */
  function lib() {
    if (!App.lib || App.lib.source !== App.source) App.lib = new IPTV.Library(App.source, null);
    return App.lib;
  }
  /** {cats, items} without adult categories while they are locked. */
  function allowed(d) {
    var open = !Store.settings().hideAdult;
    if (d.view && d.view.open === open) return d.view;
    var cats = visibleCategories(d.cats);
    return (d.view = { open: open, cats: cats, items: itemsAllowed(d.items, cats) });
  }
  /** Allowed list of a type; the full-screen loader only appears when it is not in memory yet. */
  function ready(type, text) {
    var l = lib(), d = l.peek(type);
    if (d) return Promise.resolve(allowed(d));
    return (text ? u.withLoader(text, l.get(type)) : l.get(type)).then(allowed);
  }

  /** "1 h 13 min left" */
  function minLeft(r) { return T('{0} left', u.fmtMinutes(Math.max(1, Math.round((r.dur - r.pos) / 60)))); }

  /** Continue a movie, PC video or episode from the history at the second where it stopped. */
  function resume(r, onClose) {
    var pid = App.profile.id;
    if (r.item.type === 'pc') { playPc([r.item], 0, r.pos, onClose); return; }
    if (!r.ep) {
      IPTV.Player.open({ kind: 'vod', list: [r.item], index: 0, source: App.source, profileId: pid, startAt: r.pos, onClose: onClose });
      return;
    }
    u.withLoader(T('Loading episode…'), App.source.seriesInfo(r.item)).then(function (d) {
      var s = d.seasons.filter(function (x) { return x.num === r.ep.season; })[0], after = s && d.seasons[d.seasons.indexOf(s) + 1];
      var idx = s ? s.episodes.findIndex(function (e) { return String(e.id) === String(r.ep.id); }) : -1;
      if (idx < 0) { App.push(Details(r.item)); return; }
      IPTV.Player.open({ kind: 'episode', list: s.episodes, index: idx, source: App.source, profileId: pid, after: after && after.episodes[0],
        series: r.item, startAt: r.pos, onClose: onClose });
    }, function (e) { u.toast(u.errText(e)); });
  }

  /* ---------------- rows of cards that scroll sideways (Home, Search) ----------------
     rows: [{id, title, kind:'poster'|'channel'|'text', items:[{item, name, progress, onSelect}]}] */
  var KIND = { poster: { w: 212, h: 412 }, wide: { w: 346, h: 352 }, channel: { w: 286, h: 226 }, text: { w: 306, h: 176 } };

  function Rows(o) {
    var inner = h('div.rows-in'), el = h('div.rows', null, [inner]), rows = [], sign = '', at = 0;

    function place(k) {
      at = k;
      var y = 0;
      for (var i = 0; i < k; i++) y += KIND[rows[i].kind].h;
      inner.style.transform = 'translate3d(0,' + -y + 'px,0)';
      rows.forEach(function (r, i) { r.el.classList.toggle('past', i < k); });
    }
    function focus(k, i) {
      if (!rows[k]) return false;
      place(k);
      return rows[k].list.focus(i === undefined ? rows[k].list.last : i);
    }
    function card(row, k, e) {
      var c = row.kind === 'channel' ? channelTile(e.item, e.onSelect, true)
        : row.kind === 'text' ? h('div.text-tile', { focusable: true, onSelect: e.onSelect, dir: 'auto' }, [e.name])
          : (row.kind === 'wide' ? wideCard : posterCard)(e.item, e.onSelect, { lazy: true, progress: e.progress, history: !e.progress, name: e.name });
      c._onFocus = function () { if (!Nav.byPointer) place(k); if (o.onFocus) o.onFocus(row, e); };
      return c;
    }

    var me = {
      el: el,
      /** Draws only when something changed; the focused entry keeps the focus, also when it moved. */
      set: function (list) {
        list = list.filter(function (r) { return r.items.length; });
        var s = JSON.stringify(list.map(function (r) { return [r.id, r.title, r.items.map(function (e) { return [e.item ? e.item.id : 0, e.name, Math.round((e.progress || 0) * 100)]; })]; }));
        if (s === sign) return;
        sign = s;
        var had = el.contains(Nav.current) && rows[at] ? { id: rows[at].id, i: rows[at].list.last } : null, old = {};
        rows.forEach(function (r) { old[r.id] = r.list.last; });
        inner.innerHTML = '';
        rows = list;
        rows.forEach(function (r, k) {
          var box = h('div.row-list', { 'data-group': 'row-' + r.id });
          r.el = h('div.shelf', { style: { height: KIND[r.kind].h + 'px' } }, [h('h2', { text: r.title }), box]);
          inner.appendChild(r.el);
          r.list = new IPTV.List({ el: box, items: r.items, w: KIND[r.kind].w, horizontal: true, margin: 60, pad: 60, render: function (e) { return card(r, k, e); },
            onEdge: function (dir) {
              if (dir === 'down') { focus(k + 1); return true; }
              if (dir === 'up') return k ? focus(k - 1) : !!(o.onUp && o.onUp());
              return dir === 'right' || !(o.onLeft && o.onLeft());
            } });
          if (old[r.id]) { r.list.last = Math.min(old[r.id], r.items.length - 1); r.list.reveal(r.list.last, true); }
        });
        var k = had ? rows.findIndex(function (r) { return r.id === had.id; }) : -1;
        if (had && k >= 0) focus(k, had.i); else { place(0); if (had && rows.length) focus(0, 0); }
      },
      focus: focus, top: function () { if (rows.length) place(0); }, count: function () { return rows.length; }
    };
    el._wheel = function (step) { focus(Math.max(0, Math.min(rows.length - 1, at + step))); };
    return me;
  }

  /* ======================= Profiles (playlist list) ======================= */
  function Profiles() {
    var list = h('div.scroll', { 'data-group': 'profiles', 'data-scroll': '1' });
    var actions = h('div.actions');
    var el = screen('profiles', [brandPanel(), h('div.panel', null, [
      h('h1', { text: T('Your playlists') }),
      h('div.lead', { text: T('Choose a playlist to watch. {0} does not include or sell channels.', IPTV.config.name) }),
      h('div.profile-list', null, [list]), actions
    ]), langBtn()]);

    function render() {
      list.innerHTML = ''; actions.innerHTML = '';
      var profiles = Store.profiles();
      profiles.forEach(function (p) {
        list.appendChild(h('div.row', { focusable: true, onSelect: function () { App.login(p); } },
          [h('div.n', { text: p.name }), h('div.k', { text: p.type === 'm3u' ? T('M3U link') : p.type === 'pc' ? T('Computer') : 'Xtream Codes' })]));
      });
      actions.appendChild(btn(T('Add playlist'), function () { App.push(EditProfile(null)); }, 'plus'));
      if (profiles.length) actions.appendChild(btn(T('Edit or delete'), function () { App.push(ManageProfiles()); }));
    }

    return {
      name: 'profiles', el: el,
      onShow: function () { render(); Nav.focusFirst(el); },
      onBack: function () { App.confirmExit(); return true; }
    };
  }

  function ManageProfiles() {
    var list = h('div.scroll', { 'data-scroll': '1' });
    var el = screen('manage', [brandPanel(), h('div.panel', null, [
      h('h1', { text: T('Edit playlists') }),
      h('div.lead', { text: T('Choose a playlist to edit or delete it.') }),
      h('div.profile-list', null, [list]),
      h('div.actions', null, [btn(T('Back'), function () { App.back(); }, 'back')])
    ])]);
    function render() {
      list.innerHTML = '';
      Store.profiles().forEach(function (p) {
        list.appendChild(h('div.row', { focusable: true, onSelect: function () {
          App.dialog({ title: p.name, text: T('What do you want to do with this playlist?'), buttons: [
            { label: T('Edit'), action: function () { App.push(EditProfile(p)); } },
            { label: T('Delete'), action: function () { Store.deleteProfile(p.id); render(); Nav.focusFirst(el); } },
            { label: T('Cancel') }
          ] });
        } }, [h('div.n', { text: p.name })]));
      });
      if (!Store.profiles().length) list.appendChild(h('div.empty', { text: T('No playlists.') }));
    }
    return { name: 'manage', el: el, onShow: function () { render(); Nav.focusFirst(el); } };
  }

  /* ======================= Add / edit playlist ======================= */
  function EditProfile(existing) {
    var p = existing ? JSON.parse(JSON.stringify(existing)) : { type: 'xtream' };
    var fieldsBox = h('div');
    var segments = h('div.segments', { 'data-group': 'type' });
    var inputs = {}, saveBtn = null, demoBtn = null, actions = null;
    var title = h('h1'), lead = h('div.lead'), note = h('div.note');

    function field(key, label, opts) {
      var input = h('input.focusable', { type: (opts && opts.type) || 'text', placeholder: (opts && opts.ph) || '',
        autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', dir: key === 'name' ? null : 'ltr' });
      input.value = p[key] || '';
      inputs[key] = input;
      return h('div.field', null, [h('label', { text: label }), input]);
    }

    function renderFields() {
      segments.innerHTML = '';
      [['xtream', 'Xtream Codes'], ['m3u', T('M3U link')], ['pc', T('My PC')]].slice(0, existing ? 2 : 3).forEach(function (t, i) {
        segments.appendChild(h('div.segment' + (p.type === t[0] ? '.selected' : ''), { focusable: true, text: t[1], onSelect: function () {
          collect(); p.type = t[0]; renderFields(); Nav.focus(segments.children[i]);
        } }));
      });
      fieldsBox.innerHTML = '';
      inputs = {};
      var pcOnly = p.type === 'pc';
      title.textContent = existing ? T('Edit playlist') : pcOnly ? T('Watch from your PC') : T('Add your playlist');
      lead.textContent = pcOnly ? T('Play the videos stored on your own computer.') : T('Enter the details from your TV provider. {0} does not include or sell channels.', IPTV.config.name);
      note.textContent = pcOnly ? T('Videos go straight from your PC to this TV and never leave your home network.') : T('Your login stays on this TV and is sent only to the server of your provider.');
      if (saveBtn) saveBtn.textContent = pcOnly && !existing ? T('Continue') : T('Save and connect');
      if (demoBtn) demoBtn.classList.toggle('hidden', pcOnly);
      segments.classList.toggle('hidden', pcOnly && !!existing);
      if (pcOnly && !existing) {
        fieldsBox.appendChild(h('div.pc-only', { text: T('You need the free program Ellie for PC on your Windows computer. The next page shows how to connect it. You do not need a playlist.') }));
        return;
      }
      fieldsBox.appendChild(field('name', T('Playlist name'), { ph: T('My playlist') }));
      if (p.type === 'm3u') {
        fieldsBox.appendChild(field('url', T('M3U link'), { ph: 'http://example.com/get.php?username=...&type=m3u_plus' }));
      } else if (!pcOnly) {
        fieldsBox.appendChild(field('server', T('Server address'), { ph: 'http://server.com:8080' }));
        fieldsBox.appendChild(h('div.pair', null, [field('username', T('Username')), field('password', T('Password'), { type: 'password' })]));
      }
    }

    function collect() { Object.keys(inputs).forEach(function (k) { p[k] = inputs[k].value.trim(); }); }

    function save() {
      collect();
      if (p.type === 'pc') {
        if (!existing) p = Store.profiles().filter(function (x) { return x.type === 'pc'; })[0] || { type: 'pc' };   // one is enough
        if (!p.name) p.name = T('My PC');
      }
      if (p.type === 'm3u' && !p.url) return u.toast(T('Enter the M3U link'));
      if (p.type === 'xtream' && (!p.server || !p.username || !p.password)) return u.toast(T('Enter server, username and password'));
      if (!p.name) p.name = p.type === 'm3u' ? T('M3U playlist') : (p.username + ' @ ' + IPTV.normalizeServer(p.server).replace(/^https?:\/\//, ''));
      if (p.type === 'xtream') p.server = IPTV.normalizeServer(p.server);
      App.login(p, true);
    }

    /** Free test videos, so the app can be tried without a playlist. Pressed twice, it opens the same one. */
    function demo() {
      var url = IPTV.config.demo;
      App.login(Store.profiles().filter(function (x) { return x.url === url; })[0] || { type: 'm3u', name: T('Demo'), url: url }, true);
    }

    renderFields();
    var el = screen('edit', [brandPanel(), h('div.panel', null, [
      title, lead,
      segments, fieldsBox,
      actions = h('div.actions', { 'data-group': 'edit-actions' }, [
        saveBtn = btn(T('Save and connect'), save),
        existing ? null : demoBtn = btn(T('Try the demo'), demo),
        btn(T('Cancel'), function () { App.back(); }, null, 'quiet'),
        btn(T('Privacy policy'), function () { App.push(Privacy()); }, null, 'quiet')
      ]),
      note
    ]), langBtn()]);
    actions._entry = saveBtn;   // DOWN from any field lands on the main button
    return { name: 'edit', el: el, onShow: function () { if (!Nav.current || !el.contains(Nav.current)) Nav.focusFirst(fieldsBox); } };
  }

  /* ======================= Live TV: guide of the focused channel ======================= */
  function Guide(catName, long) {
    var el = h('div.guide' + (long ? '.long' : '')), timer = null, shown = null, cache = {};

    function draw(it, list) {
      el.innerHTML = '';
      el.appendChild(h('div.head', null, [u.channelLogo(it), h('div', null, [
        h('div.t', { dir: 'auto', text: it.name }),
        h('div.s', { text: [it.num ? T('Channel {0}', it.num) : '', catName(it.cat)].filter(Boolean).join(T(', ')) })
      ])]));
      if (!list) return;
      var g = u.splitEpg(list);
      if (!g.now && !g.next.length) { el.appendChild(h('div.empty', { text: T('No TV guide for this channel.') })); return; }
      if (g.now) {
        el.appendChild(h('div.label.now', { text: T('On now') }));
        el.appendChild(h('div.prog', { dir: 'auto', text: g.now.title }));
        if (g.now.desc) el.appendChild(h('div.desc', { dir: 'auto', text: g.now.desc }));
        el.appendChild(h('div.track', null, [h('div', { style: { width: g.pct + '%' } })]));
        el.appendChild(h('div.times', null, [h('span', { text: u.fmtClock(g.now.start) }), h('span', { text: u.fmtClock(g.now.end) })]));
        if (g.next.length) el.appendChild(h('div.rule'));
      }
      if (g.next.length) {
        el.appendChild(h('div.label', { text: T('Next') }));
        g.next.slice(0, long ? 6 : 3).forEach(function (e) {
          el.appendChild(h('div.nx', null, [h('span', { text: u.fmtClock(e.start) }), h('div', { dir: 'auto', text: e.title })]));
        });
      }
    }

    return {
      el: el,
      show: function (it) {
        if (shown === it) return;
        shown = it;
        clearTimeout(timer);
        var c = cache[it.id];
        if (c && Date.now() - c.ts < 300000) { draw(it, c.list); return; }
        draw(it, null);
        // Wait until the user stops on a channel, so scrolling does not flood the provider with requests.
        timer = setTimeout(function () {
          App.source.shortEpg(it, long ? 8 : 5).then(function (list) {
            cache[it.id] = { ts: Date.now(), list: list };
            if (shown === it) draw(it, list);
          });
        }, 400);
      },
      clear: function () { shown = null; clearTimeout(timer); el.innerHTML = ''; }
    };
  }

  /** Everything the provider knows about a title. */
  function titleInfo(item) {
    return item.type === 'series' ? App.source.seriesInfo(item).then(function (d) { return d.info; }) : App.source.vodInfo(item);
  }

  /* ======================= Classic layout: the chosen title or channel, at the right ======================= */
  function Info(catName) {
    var el = h('div.info'), guide = Guide(catName, true), timer = null, wait = null, shown = null, cache = {};
    function movie(item, sub) {
      var name = item.title || item.name, key = item.type + item.id, poster = h('div.poster', { style: { backgroundColor: u.colorFor(name) } }, [h('div.fallback', { dir: 'auto', text: name })]);
      var facts = h('div.facts', { text: [sub, factsText(item)].filter(Boolean).join('  ·  ') }), plot = h('div.plot', { dir: 'auto', text: item.plot || '' });
      if (item.type === 'pc') poster.classList.add('flat');
      u.picture(poster, item.img);
      [poster, h('div.t', { dir: 'auto', text: name }), facts, plot].forEach(function (x) { el.appendChild(x); });
      if (item.type === 'pc') return;
      function apply(i) {
        if (shown !== item) return;
        var f = {}; Object.keys(i).forEach(function (k) { f[k] = i[k]; });
        if (!Number(f.rating)) f.rating = item.rating;
        facts.textContent = [sub, factsText(f)].filter(Boolean).join('  ·  ');
        plot.textContent = i.plot || item.plot || '';
      }
      if (cache[key]) { apply(cache[key]); return; }
      // Ask only when the user rests on a title, so moving along the list does not flood the provider.
      timer = setTimeout(function () {
        if (IPTV.Player.isOpen()) return;
        titleInfo(item).then(function (i) { cache[key] = i; apply(i); }, function () {});
      }, 400);
    }
    return {
      el: el,
      show: function (item, sub) {
        if (shown === item) return;
        clearTimeout(timer); clearTimeout(wait); shown = item;
        // while the user runs along the list the last title stays; drawing each one would slow the remote down
        wait = setTimeout(function () {
          el.innerHTML = '';
          if (item.type === 'live') { el.appendChild(guide.el); guide.show(item); } else { guide.clear(); movie(item, sub); }
        }, el.firstChild ? 140 : 0);
      },
      clear: function () { shown = null; clearTimeout(timer); clearTimeout(wait); guide.clear(); el.innerHTML = ''; }
    };
  }

  /* ======================= Browse (categories + items) ======================= */
  var SORTS = [['list', T('Provider order')], ['new', T('Newest first')], ['rating', T('Top rated')], ['az', T('A to Z')]];

  function sortItems(items, by) {
    if (by === 'list') return items;
    // Ratings of 9.5 and more come from a handful of votes or are typing mistakes of the provider.
    function r(it) { var x = Number(it.rating) || 0; return x >= 9.5 ? 0.1 : x; }
    return items.slice().sort(by === 'new' ? function (a, b) { return (b.added || 0) - (a.added || 0); }
      : by === 'rating' ? function (a, b) { return r(b) - r(a); }
        : function (a, b) { return a.n < b.n ? -1 : a.n > b.n ? 1 : 0; });
  }
  function sortChip(options, value, onChange) {
    var chip = h('div.chip.sort', { focusable: true, onSelect: function () {
      var i = options.findIndex(function (x) { return x[0] === value; });
      value = options[(i + 1) % options.length][0]; draw(); onChange(value);
    } });
    function draw() { chip.textContent = T('Sort: {0}', options.filter(function (x) { return x[0] === value; })[0][1]); }
    draw();
    return chip;
  }

  /** Simple layout: all categories as big lines; onPick runs after the way back. */
  function PickCategory(cats, selected, nameOf, countOf, onPick) {
    var box = h('div.pick', { 'data-group': 'pick' }), el = screen('pick', [h('h1.page-title', { text: T('Choose a category') }), box], 'simple');
    return { name: 'pick', el: el, onShow: function (first) {
      if (!first) return;
      var list = new IPTV.List({ el: box, items: cats, cols: 2, w: 864, h: 112, margin: 60, pad: 60, render: function (c) {
        return h('div.row' + (c.id === selected ? '.selected' : ''), { focusable: true, onSelect: function () { App.back(); onPick(c.id); } },
          [h('div.n', { dir: 'auto', text: nameOf(c) }), h('div.k', { text: String(countOf(c.id)) })]);
      } });
      list.focus(Math.max(0, cats.findIndex(function (c) { return c.id === selected; })), true);
    } };
  }

  function Browse(type) {
    var look = IPTV.look.layout, classic = look === 'classic', simple = look === 'simple';
    var isLive = type === 'live', pid = App.profile.id;
    var catsEl = h('div.cats', { 'data-group': 'cats' });
    var itemsEl = h('div.items', { 'data-group': 'items' });
    var cats = [], byCat = {}, all = [], selectedCat = null, catNames = {}, catList = null, list = null, shown = [], timer = null;
    var sort = Store.settings().sort;
    var guide = classic ? Info(function (id) { return catNames[id] || ''; }) : isLive && !simple ? Guide(function (id) { return catNames[id] || ''; }) : null;
    var tools = simple ? h('div.tools', { 'data-group': 'tools' }) : isLive ? null : h('div.tools', { 'data-group': 'tools' }, [sortChip(SORTS, sort, function (v) { sort = v; Store.setSetting('sort', v); selectCat(selectedCat); })]);
    var el = screen('browse', [topNav(type), h('h1.page-title', { text: TYPE_LABEL[type] }), tools, simple ? null : catsEl, itemsEl,
      guide ? guide.el : null,
      isLive && !simple ? h('div.hints', null, [h('b', { text: 'OK' }), T('Watch'), h('span.yellow'), T('Add or remove favorite'), h('b.gap', { text: 'CH +/−' }), T('Page up or down')]) : null
    ], (isLive ? 'live' : 'titles') + (look === 'cinema' ? '' : '.' + look));

    function load() {
      return ready(type, isLive ? T('Loading channels…') : type === 'vod' ? T('Loading movies…') : T('Loading series…')).then(function (d) {
        if (!el.parentNode) return;
        byCat = {}; all = IPTV.unique(d.items);
        d.items.forEach(function (it) { (byCat[it.cat] = byCat[it.cat] || []).push(it); });
        Object.keys(byCat).forEach(function (k) { byCat[k] = IPTV.unique(byCat[k]); });
        catNames = isLive ? {} : IPTV.text.catNames(d.cats);        // in live TV the first half often names the source
        if (isLive) d.cats.forEach(function (c) { catNames[c.id] = c.name; });
        cats = [{ id: '__all', name: T('All') }, { id: '__fav', name: T('Favorites') }];
        if (Store.history(pid, type).length) cats.push({ id: '__seen', name: isLive ? T('Recent channels') : T('Recently watched') });
        cats = cats.concat(d.cats.filter(function (c) { return byCat[c.id]; }));
        // back to where the user left this section
        var was = Store.view(pid, type), at = was ? cats.findIndex(function (c) { return c.id === was.cat; }) : -1;
        selectedCat = at < 0 ? '__all' : was.cat;
        if (simple) {
          selectCat(selectedCat);
          var n = was ? shown.findIndex(function (it) { return String(it.id) === String(was.id); }) : 0;
          if (list) list.focus(Math.max(0, n), true); else Nav.focusFirst(tools);
          return;
        }
        catList = new IPTV.List({ el: catsEl, items: cats, h: classic ? 68 : 78, margin: 78, pad: 60, render: catRow, onEdge: function (dir) {
          if (dir !== 'right') return false;
          clearTimeout(timer);
          var c = cats[catList.last];
          if (c.id !== selectedCat) selectCat(c.id);
          if (list) list.focus(list.last, true);
          return true;      // to the titles, not to the sort button above them
        } });
        catList.last = Math.max(0, at); catList.reveal(catList.last, true);
        selectCat(selectedCat);
        if (at < 0 || !shown.length) { catList.focus(catList.last, true); return; }
        var i = shown.findIndex(function (it) { return String(it.id) === String(was.id); });
        list.focus(i < 0 ? Math.min(was.i, shown.length - 1) : i, true);
      }, function (e) {
        if (!el.parentNode) return;   // user already left this screen
        App.dialog({ title: T('Could not load {0}', TYPE_LABEL[type]), text: u.errText(e), buttons: [{ label: T('Try again'), action: load }, { label: T('Back'), action: function () { App.back(); } }] });
      });
    }

    function favorites() { return Store.favorites(pid)[type].filter(function (it) { return Store.adultUnlocked || !it.adult; }).map(current); }
    function current(it) { return lib().find(type, it.id) || it; }

    function itemsFor(catId) {
      if (catId === '__fav') return favorites();
      if (catId === '__seen') return Store.history(pid, type).map(function (x) { return current(x.item); });
      return catId === '__all' ? all : byCat[catId] || [];
    }
    function count(id) { return itemsFor(id).length; }

    function catRow(c) {
      var name = catNames[c.id] || c.name;
      return h('div.cat' + (c.id === selectedCat ? '.selected' : '') + (name.length > 17 ? '.long' : ''), { focusable: true,
        // Resting on a category already shows it; OK or RIGHT goes into it.
        onFocus: function () { clearTimeout(timer); if (c.id !== selectedCat) timer = setTimeout(function () { if (el.parentNode) selectCat(c.id); }, 260); },
        onSelect: function () { clearTimeout(timer); if (c.id !== selectedCat) selectCat(c.id); if (list) list.focus(0, true); }
      }, [h('span.n', { dir: 'auto', text: name }), h('span.c', { text: String(count(c.id)) })]);
    }

    /** Simple: the two usual lists, and one button for all categories. */
    function drawTools() {
      var had = tools.contains(Nav.current) ? Array.prototype.indexOf.call(tools.children, Nav.current) : -1, own = selectedCat !== '__all' && selectedCat !== '__fav';
      function chip(id, text, act) { tools.appendChild(h('div.chip' + (selectedCat === id ? '.selected' : ''), { focusable: true, text: text, dir: 'auto', onSelect: act || function () { selectCat(id); } })); }
      function pick(id) { selectCat(id); if (list) list.focus(0, true); else Nav.focusFirst(tools); }
      tools.innerHTML = '';
      chip('__all', T('All')); chip('__fav', T('Favorites'));
      var c = cats.filter(function (x) { return x.id === selectedCat; })[0];
      chip(own ? selectedCat : '', own && c ? T('Category: {0}', catNames[c.id] || c.name) : T('Categories'), function () {
        App.push(PickCategory(cats, selectedCat, function (x) { return catNames[x.id] || x.name; }, count, pick));
      });
      if (had >= 0) Nav.focus(tools.children[had]);
    }

    function refreshCats() { if (catList) catList.redraw(); }

    function selectCat(id, keep) {
      selectedCat = id;
      if (catList) cats.forEach(function (c, i) { var x = catList.live[i]; if (x) x.classList.toggle('selected', c.id === id); });
      var before = keep && list ? list.last : 0;
      list = null; itemsEl._list = null; itemsEl.innerHTML = '';
      shown = id === '__seen' || isLive ? itemsFor(id) : sortItems(itemsFor(id), sort);
      // the channels somebody marked are the ones they want: first in the Simple layout
      if (simple && isLive && id === '__all') { var favs = favorites(), isFav = {}; favs.forEach(function (f) { isFav[f.id] = 1; }); shown = favs.concat(shown.filter(function (f) { return !isFav[f.id]; })); }
      if (simple) drawTools();
      if (guide) { guide.clear(); if (shown.length) guide.show(shown[0]); }
      if (!shown.length) {
        itemsEl.appendChild(h('div.empty', { text: id === '__fav' ? (isLive ? T('No favorites yet. Press the yellow button on a channel to add it.') : T('No favorites yet. Open a title and choose Favorite.')) : T('Nothing here.') }));
        return;
      }
      function open(it, i) { return function () { save(i); App.push(Details(it)); }; }
      function toTools(dir) { if (dir === 'up') Nav.focus(tools.querySelector('.selected') || tools.firstChild); return dir === 'up'; }      // always the buttons, not whatever is nearest
      list = simple ? new IPTV.List(isLive ? { el: itemsEl, items: shown, cols: 4, w: 436, h: 250, margin: 24, pad: 60, onEdge: toTools, render: bigChannel }
        : { el: itemsEl, items: shown, cols: 5, w: 349, h: 552, margin: 24, pad: 60, onEdge: toTools, render: function (it, i) { return posterCard(it, open(it, i), { lazy: true, history: true }); } })
        : classic && !isLive ? new IPTV.List({ el: itemsEl, items: shown, h: 72, margin: 72, pad: 40, render: function (it, i) {
          var row = nameRow(it, open(it, i), { history: true }); row._onFocus = function () { guide.show(it); }; return row;
        } })
        : isLive ? new IPTV.List({ el: itemsEl, items: shown, h: classic ? 72 : 90, margin: 90, pad: 40, render: liveRow })
        : new IPTV.List({ el: itemsEl, items: shown, cols: 5, w: 276, h: 416, margin: 24, pad: 60, render: function (it, i) {
          return posterCard(it, open(it, i), { lazy: true, history: true });
        } });
      if (before) { list.last = Math.min(before, shown.length - 1); list.reveal(list.last, true); }
    }

    function save(i) {
      if (list) i = i === undefined ? list.last : i;
      if (selectedCat && shown[i]) Store.setView(pid, type, { cat: selectedCat, id: shown[i].id, i: i });
    }

    /** Simple: a channel as a big button. The yellow key marks it as favorite, as in the other layouts. */
    function bigChannel(it, idx) {
      var tile = channelTile(it, function () { play(idx); }, true), star = u.icon('star', 34, true);
      tile.classList.add('big'); star.classList.toggle('hidden', !Store.isFav(pid, it)); tile.appendChild(star);
      tile._fav = { _onSelect: function () {
        var on = Store.toggleFav(pid, it);
        star.classList.toggle('hidden', !on);
        u.toast(on ? T('Added to favorites') : T('Removed from favorites'), 1500);
      } };
      return tile;
    }

    function liveRow(it, idx) {
      var fav = h('div.star', { focusable: true, 'aria-label': T('Favorite'), onFocus: function () { guide.show(it); } });
      function draw(on) { fav.innerHTML = ''; fav.appendChild(u.icon('star', 28, on)); fav.classList.toggle('on', on); }
      draw(Store.isFav(pid, it));
      fav._onSelect = function () {
        var on = Store.toggleFav(pid, it);
        draw(on); refreshCats();
        u.toast(on ? T('Added to favorites') : T('Removed from favorites'), 1500);
      };
      var logo = u.channelLogo(it, true);
      var main = h('div.row', { focusable: true, onFocus: function () { guide.show(it); }, onSelect: function () { play(idx); } },
        [h('div.num', { text: it.num ? String(it.num) : '' }), logo, h('div.n', { dir: 'auto', text: it.name })]);
      main._fav = fav;
      var box = h('div.live-item', null, [main, fav]);
      box._load = logo._load;
      return box;
    }

    function play(idx) {
      save(idx);
      playLiveList(shown, idx, function (last) {
        // favorites may have changed in the player; return focus to the channel that was playing last
        var i = shown.findIndex(function (c) { return String(c.id) === String(last.id); });
        list.redraw(); refreshCats();
        list.focus(i < 0 ? idx : i, true); save();
      });
    }

    return {
      name: 'browse', el: el,
      onShow: function (first) {
        if (first) { load(); return; }
        if (!cats.length) return;
        refreshCats();
        if (selectedCat === '__fav' || selectedCat === '__seen') { var i = list ? list.last : 0; selectCat(selectedCat, true); if (list) list.focus(i, true); else if (catList) catList.focus(catList.last, true); else Nav.focusFirst(tools); }
        else if (list) list.redraw();          // progress and watched marks may be new
      },
      onLeave: function () { clearTimeout(timer); if (list && list.last) save(); },
      onKey: function (code) {
        // Yellow key toggles favorite on a channel (standard LG remote).
        if (code === 405 && Nav.current && Nav.current._fav) { Nav.current._fav._onSelect(); return true; }
        return false;
      },
      onBack: function () {
        // From the items, BACK first returns to the category list.
        if (Nav.current && itemsEl.contains(Nav.current) && catList) {
          save();
          catList.focus(Math.max(0, cats.findIndex(function (c) { return c.id === selectedCat; })), true); return true;
        }
        return false;
      }
    };
  }

  /* ======================= Details (movie / series) ======================= */
  function Details(item) {
    var isSeries = item.type === 'series', pid = App.profile.id;
    item = lib().find(item.kind === 'series' ? 'series' : item.type, item.id) || item;     // entries of the history know less
    var versions = item.group || [item];
    // the version that was started, then the kind of version chosen last time
    item = versions.filter(function (v) { return Store.getResume(pid, 'vod:' + v.id); })[0]
      || (versions.length > 1 && versions.filter(function (v) { return is4k(v) === Store.settings().prefer4k; })[0]) || item;
    var backdrop = h('div.backdrop');
    var sidePoster = h('div.side-poster' + (item.img ? '' : '.hidden')); u.bgImage(sidePoster, item.img);
    var facts = h('div.facts', { text: factsText(item) });
    var plot = h('div.plot', { dir: 'auto', text: item.plot || '' }), cast = h('div.cast', { dir: 'auto' });
    var stopped = h('div.stopped.hidden');
    var picks = h('div.picks', { 'data-group': 'versions' });
    var actions = h('div.actions', { 'data-group': 'actions' });
    var seasonsEl = h('div.seasons', { 'data-group': 'seasons', 'data-scroll': '1' });
    var episodesEl = h('div.episodes', { 'data-group': 'episodes' });
    var bar = topNav(isSeries || item.kind === 'series' ? 'series' : 'vod');
    bar._sub = true;   // choosing the current section here goes back to its list
    var el = screen('details', [backdrop, h('div.scrim'), sidePoster, bar,
      h('div.meta', null, [bigTitle(item.title || item.name), facts, plot, cast, stopped, picks, actions]),
      isSeries ? h('div.ep-side', null, [seasonsEl, episodesEl]) : null], 'details' + (isSeries ? '.series-mode' : ''));
    var info = null, seasons = [], season = null, epList = null;
    setBackdrop(backdrop, item.img);

    function is4k(v) { return !!v.tags && v.tags.indexOf('4K') >= 0; }

    function favBtn() {
      var b = h('div.btn', { focusable: true });
      function marked() { return versions.filter(function (v) { return Store.isFav(pid, v); })[0]; }
      function draw() {
        var on = !!marked();
        b.innerHTML = '';
        b.appendChild(u.icon('star', 28, on));
        b.appendChild(document.createTextNode(on ? T('In favorites') : T('Favorite')));
      }
      draw();
      b._onSelect = function () { Store.toggleFav(pid, marked() || item); draw(); };
      return b;
    }

    function renderFacts(i) {
      var f = {}; Object.keys(i).forEach(function (k) { f[k] = i[k]; });
      if (!f.rating) f.rating = item.rating;
      facts.textContent = factsText(f);
      if (i.plot) plot.textContent = i.plot;
      if (i.cast) cast.textContent = String(i.cast).split(',').slice(0, 4).join(',');
      if (i.cover && !item.img) { sidePoster.classList.remove('hidden'); u.bgImage(sidePoster, i.cover); }
      if (i.backdrop || i.cover) setBackdrop(backdrop, item.img || i.cover, i.backdrop);
    }

    /* ---- movies ---- */
    function playMovie(startAt) {
      var it = Store.slim(item); it.ext = info && info.ext ? info.ext : item.ext;
      IPTV.Player.open({ kind: 'vod', list: [it], index: 0, source: App.source, profileId: pid, startAt: startAt,
        onClose: function () { renderMovieActions(); } });
    }

    /** "4K", "HD", "Dubbed"...; the same label twice gets the name of its category. */
    function renderVersions() {
      picks.innerHTML = '';
      if (versions.length < 2) return;
      var d = lib().peek('vod'), names = {}, used = {};
      if (d) names = IPTV.text.catNames(d.cats);
      function label(v) { return v.tags.map(function (x) { return T(x); }).join(T(', ')) || T('Standard'); }
      versions.forEach(function (v) { used[label(v)] = (used[label(v)] || 0) + 1; });
      var shown = {};
      versions.slice(0, 5).forEach(function (v, i) {
        var name = used[label(v)] > 1 && names[v.cat] ? (v.tags.length ? label(v) + T(', ') : '') + names[v.cat] : label(v);
        shown[name] = (shown[name] || 0) + 1;
        if (shown[name] > 1) name += ' (' + shown[name] + ')';     // the same category holds it twice
        picks.appendChild(h('div.chip' + (v === item ? '.selected' : ''), { focusable: true,
          text: name,
          onSelect: function () {
            if (v === item) return;
            item = v; info = null;
            if (is4k(v) || versions.some(is4k)) Store.setSetting('prefer4k', is4k(v));
            renderVersions(); renderMovieActions(true); loadInfo();
            Nav.focus(picks.children[i]);
          } }));
      });
    }

    function renderMovieActions(stay) {
      actions.innerHTML = '';
      stopped.innerHTML = '';
      var key = 'vod:' + item.id, r = Store.getResume(pid, key), seen = Store.isWatched(pid, key);
      stopped.classList.toggle('hidden', !r);
      if (r) {
        stopped.appendChild(h('div.track', null, [h('div', { style: { width: Math.round(r.pos / r.dur * 100) + '%' } })]));
        stopped.appendChild(h('div', { text: T('Stopped at {0}, {1}', u.fmtTime(r.pos), minLeft(r)) }));
        actions.appendChild(btn(T('Resume'), function () { playMovie(r.pos); }, 'play'));
        actions.appendChild(btn(T('From start'), function () { playMovie(0); }));
      } else {
        actions.appendChild(btn(T('Play'), function () { playMovie(0); }, 'play'));
      }
      actions.appendChild(favBtn());
      actions.appendChild(btn(seen ? T('Watched') : T('Mark watched'), function () {
        Store.setWatched(pid, key, !seen);
        if (!seen) Store.setResume(pid, key, null);      // also leaves "Continue watching"
        renderMovieActions(true);
        var all = actions.querySelectorAll('.focusable'); Nav.focus(all[all.length - 1]);
      }, seen ? 'check' : null, 'quiet'));
      if (!stay) Nav.focusFirst(actions);
    }

    function loadInfo() {
      var me = item;
      App.source.vodInfo(item).then(function (i) { if (me === item) { info = i; renderFacts(i); } }, function () {});
    }

    /* ---- series ---- */
    function lastWatchedEpisode() {
      return Store.continueWatching(pid).filter(function (r) { return r.ep && String(r.item.id) === String(item.id); })[0] || null;
    }

    function renderSeries() {
      actions.innerHTML = '';
      var last = lastWatchedEpisode();
      if (last) {
        actions.appendChild(btn(T(last.pos > 1 ? 'Continue {0}' : 'Next: {0}', T('S{0} E{1}', last.ep.season, last.ep.num)), function () {
          var s = seasons.filter(function (x) { return x.num === last.ep.season; })[0];
          if (!s) return;
          var idx = s.episodes.findIndex(function (e) { return String(e.id) === String(last.ep.id); });
          playEpisode(s, Math.max(0, idx), last.pos);
        }, 'play'));
      } else if (season && season.episodes.length) {
        actions.appendChild(btn(T('Play {0}', T('S{0} E{1}', season.num, season.episodes[0].num)), function () { playEpisode(season, 0, 0); }, 'play'));
      }
      actions.appendChild(favBtn());
      seasonsEl.innerHTML = '';
      seasons.forEach(function (s) {
        seasonsEl.appendChild(h('div.chip' + (season === s ? '.selected' : ''), { focusable: true, text: T('Season {0}', s.num), onSelect: function () {
          season = s; renderSeries(); renderEpisodes();
          Nav.focus(seasonsEl.children[seasons.indexOf(s)]);
        } }));
      });
      if (!seasons.length) seasonsEl.appendChild(h('div.empty', { text: T('No episodes available.') }));
    }

    function renderEpisodes() {
      episodesEl.innerHTML = ''; episodesEl._list = null;
      if (!season) return;
      var last = lastWatchedEpisode(), at = last ? season.episodes.findIndex(function (e) { return String(e.id) === String(last.ep.id); }) : -1;
      epList = new IPTV.List({ el: episodesEl, items: season.episodes, h: 92, margin: 92, pad: 40, render: function (ep, idx) {
        var r = Store.getResume(pid, 'ep:' + ep.id), seen = Store.isWatched(pid, 'ep:' + ep.id), begun = r && r.pos > 1;
        var row = h('div.row' + (seen ? '.seen' : ''), { focusable: true, onSelect: function () { playEpisode(season, idx, begun ? r.pos : 0); } }, [
          h('div.num', { text: String(ep.num) }),
          h('div.n', { dir: 'auto', text: ep.title }),
          begun ? h('div.dur', { text: T('Stopped at {0}', u.fmtTime(r.pos)) }) : (ep.duration ? h('div.dur', { text: u.fmtLength(ep.duration) }) : null),
          seen && !begun ? u.icon('check', 28) : null
        ]);
        if (begun) row.appendChild(h('div.bar', null, [h('div', { style: { width: Math.round(r.pos / r.dur * 100) + '%' } })]));
        return row;
      } });
      if (at > 0) { epList.last = at; epList.reveal(at, true); }
    }

    function playEpisode(s, idx, startAt) {
      var after = seasons[seasons.indexOf(s) + 1];
      IPTV.Player.open({ kind: 'episode', list: s.episodes, index: idx, source: App.source, profileId: pid, after: after && after.episodes[0],
        series: item, startAt: startAt, onClose: function (last) {
          season = seasons.filter(function (x) { return x.num === last.season; })[0] || season;
          renderSeries(); renderEpisodes(); Nav.focusFirst(actions);
        } });
    }

    function load() {
      if (!isSeries) { renderVersions(); renderMovieActions(); loadInfo(); return; }
      renderSeries(); Nav.focusFirst(actions);
      seasonsEl.innerHTML = ''; seasonsEl.appendChild(h('div.empty', { text: T('Loading episodes…') }));
      App.source.seriesInfo(item).then(function (d) {
        if (!el.parentNode) return;
        info = d.info; renderFacts(d.info);
        seasons = d.seasons;
        var last = lastWatchedEpisode();
        season = (last && seasons.filter(function (x) { return x.num === last.ep.season; })[0]) || seasons[0] || null;
        var here = el.classList.contains('active') && (!Nav.current || actions.contains(Nav.current));
        renderSeries(); renderEpisodes();
        if (here) Nav.focusFirst(actions);
      }, function (e) {
        if (!el.parentNode) return;
        App.dialog({ title: T('Could not load series'), text: u.errText(e), buttons: [{ label: T('Try again'), action: load }, { label: T('Back'), action: function () { App.back(); } }] });
      });
    }

    return { name: 'details', el: el, onShow: function (first) { if (first) load(); } };
  }

  /* ======================= Settings ======================= */
  function Settings() {
    var box = h('div.setting-list', { 'data-scroll': '1' });
    var el = screen('settings', [topNav('settings'), h('h1.page-title', { text: T('Settings') }), box]);

    function setting(title, sub, controls) {
      box.appendChild(h('div.setting', null, [h('div.l', null, [h('div.t', { text: title }), sub ? h('div.s', { text: sub }) : null]), h('div.r', null, controls)]));
    }
    function chips(options, value, onPick) {
      return options.map(function (opt) {
        return h('div.chip' + (opt[0] === value ? '.selected' : ''), { focusable: true, text: opt[1], onSelect: function () { onPick(opt[0]); render(true); } });
      });
    }

    function accountText() {
      var a = App.account || {}, parts = [];
      if (a.expires) parts.push(T('Expires {0}', u.fmtDate(a.expires)));
      else if (a.status) parts.push(T('Subscription: {0}', T(a.status)));
      if (a.maxConn) parts.push(Number(a.maxConn) === 1 ? T('1 device at a time') : T('{0} devices at a time', a.maxConn));
      return parts.join(T(', '));
    }

    /** Adult verification: the first use creates a 4-digit PIN, later uses ask for it. */
    function askPin() {
      var saved = Store.pin();
      var input = h('input.focusable', { type: 'password', maxlength: '4', placeholder: T('4 digits'), autocomplete: 'off' });
      App.dialog({
        title: saved ? T('Enter your PIN') : T('Create a parental PIN'),
        text: saved ? T('Adult categories stay visible until the app is closed.') : T('You must be 18 or older. This PIN will be needed each time to show adult categories.'),
        input: input,
        buttons: [{ label: 'OK', action: function () {
          var v = input.value;
          if (!/^\d{4}$/.test(v)) return u.toast(T('The PIN must be 4 digits'));
          if (saved && v !== saved) return u.toast(T('Wrong PIN'));
          if (!saved) Store.setPin(v);
          Store.adultUnlocked = true;
          render(true);
        } }, { label: T('Cancel') }]
      });
    }

    function render(keepFocus) {
      var idx = keepFocus ? Array.prototype.indexOf.call(box.querySelectorAll('.focusable'), Nav.current) : 0;
      var s = Store.settings();
      box.innerHTML = '';
      var pcOnly = App.profile.type === 'pc';
      setting(pcOnly ? T('Playlist') : App.profile.name, pcOnly ? T('You are only using the videos of your computer.') : accountText(), [
        btn(pcOnly ? T('Add playlist') : T('Switch playlist'), function () { App.logout(); }),
        pcOnly ? null : btn(T('Reload lists'), function () { App.reloadSource(); }),
        btn(T('Clear history'), function () {
          App.dialog({ title: T('Clear your history?'), text: T('Continue watching, recently watched, watched marks and recent searches of this playlist are removed. Favorites stay.'), buttons: [
            { label: T('Clear'), action: function () { Store.clearHistory(App.profile.id); u.toast(T('History cleared')); } }, { label: T('Cancel') }] });
        })
      ]);
      var pc = IPTV.PC.link();
      if (pc) setting(T('My PC'), T('Connected to {0}', pc.name), [btn(T('Disconnect'), function () {
        App.dialog({ title: T('Disconnect {0}?', pc.name), text: T('Your videos stay on the PC. To watch them here again you need a new code.'), buttons: [
          { label: T('Disconnect'), action: function () { IPTV.PC.unlink(); render(true); } }, { label: T('Cancel') }] });
      })]);
      setting(T('Appearance'), T('Colors and layout of the app.'), [btn(T('Change'), function () { App.push(Appearance()); }, null, 'to-look')]);
      if (App.profile.type !== 'pc') setting(T('Live TV format'), T('Change this only if channels do not play.'),
        chips([['m3u8', T('HLS (recommended)')], ['ts', 'MPEG-TS']], s.liveFormat, function (v) { Store.setSetting('liveFormat', v); }));
      setting(T('Adult categories'), T('Hidden until you enter your parental PIN.'),
        chips([[true, T('Hidden')], [false, T('Shown (PIN required)')]], s.hideAdult,
          function (v) { if (v) Store.adultUnlocked = false; else if (!Store.adultUnlocked) askPin(); }));
      if (IPTV.Subs.available()) {
        var sa = Store.subsAccount();
        setting(T('Online subtitles'), sa ? T('Signed in to OpenSubtitles as {0}', sa.user) : T('5 downloads a day, more with a free account of opensubtitles.com.'), [
          sa ? btn(T('Sign out'), function () { IPTV.Subs.logout(); render(true); })
            : btn(T('Sign in'), function () { IPTV.Subs.signIn(T('Create the free account on your phone or computer at opensubtitles.com.'), function (ok) { if (ok) render(true); }); })]);
      }
      setting('Language / اللغة', null, chips([['en', IPTV.i18n.names.en], ['ar', IPTV.i18n.names.ar]], IPTV.i18n.lang, setLang));
      setting(T('About'), T('{0} is a media player. It does not include, sell or recommend any channels, playlists or content. Make sure you have the right to watch the content of the playlist you add.', IPTV.config.name + ' ' + IPTV.config.version), [btn(T('Privacy policy'), function () { App.push(Privacy()); })]);
      var all = box.querySelectorAll('.focusable');
      Nav.focus(all[Math.max(0, Math.min(idx, all.length - 1))]);
    }

    return { name: 'settings', el: el, onShow: function (first) { if (first) render(false); } };
  }

  /* ======================= Appearance (js/look.js) ======================= */
  /** Small drawings of the layouts, in the colors of the chosen theme. b = [x, y, w, h, class] on 320 x 180. */
  function sketch(id) {
    var b = [], i;
    function row(n, x, y, w, hh, gap, cls) { for (i = 0; i < n; i++) b.push([x + i * (w + gap), y, w, hh, i ? 'c' : cls || 'f']); }
    function lines(n, x, y, w, gap, first) { for (i = 0; i < n; i++) b.push([x, y + i * gap, i % 3 === 1 ? w * .8 : w, 5, i || !first ? 'm' : 'f']); }
    if (id === 'cinema') {
      b.push([16, 12, 14, 14, 'b']); for (i = 0; i < 4; i++) b.push([42 + i * 34, 17, 24, 5, i ? 'm' : 'x']);
      b.push([16, 56, 120, 14, 'x'], [16, 78, 90, 5, 'm'], [16, 92, 52, 14, 'f'], [232, 32, 56, 80, 'c']); row(7, 16, 124, 36, 50, 7);
    } else if (id === 'classic') {
      b.push([0, 0, 70, 180, 's'], [12, 12, 14, 14, 'b']); for (i = 0; i < 6; i++) b.push([12, 42 + i * 18, i % 2 ? 40 : 30, 5, i ? 'm' : 'x']);
      b.push([84, 14, 60, 8, 'x']); lines(4, 84, 34, 104, 15, true); b.push([84, 100, 60, 8, 'x']); lines(4, 84, 120, 104, 15);
      b.push([210, 14, 94, 118, 'c'], [210, 142, 70, 6, 'x'], [210, 156, 90, 5, 'm']);
    } else b.push([16, 12, 14, 14, 'b'], [282, 15, 9, 9, 'm'], [298, 15, 9, 9, 'm'], [16, 38, 140, 62, 'f'], [164, 38, 140, 62, 'c'], [16, 108, 140, 62, 'c'], [164, 108, 140, 62, 'c']);
    return h('div.pv.sketch', null, b.map(function (r) { var s = { width: r[2] / 3.2 + '%', height: r[3] / 1.8 + '%', top: r[1] / 1.8 + '%' }; s[IPTV.rtl ? 'right' : 'left'] = r[0] / 3.2 + '%'; return h('div.' + r[4], { style: s }); }));
  }

  /** onLayout: opened again after another layout was chosen, so stay on it. */
  function Appearance(onLayout) {
    var Look = IPTV.look, bar = topNav('settings'), themes = h('div.looks.colors', { 'data-group': 'themes' }), layouts = h('div.looks', { 'data-group': 'layouts' }), note = h('div.muted.note');
    var el = screen('appearance', [bar, h('h1.page-title', { text: T('Appearance') }), h('div.look-page', null, [h('h2', { text: T('Colors') }), themes, note, h('h2', { text: T('Layout') }), layouts])]);
    bar._sub = true;
    function card(o, preview, act) { return h('div.look', { focusable: true, onSelect: act, 'data-id': o.id }, [preview, h('div.name', null, [u.icon('check', 28), o.name]), o.text ? h('div.s', { text: o.text }) : null]); }
    function draw() {
      [[themes, Look.theme()], [layouts, Look.layout]].forEach(function (x) { Array.prototype.forEach.call(x[0].children, function (c) { c.classList.toggle('selected', c.getAttribute('data-id') === x[1]); }); });
      note.textContent = !Look.season() ? T('The Christmas colors come by themselves from December 20 to January 7.')
        : Look.theme() === 'christmas' ? T('Merry Christmas! Your own color comes back after January 7.') : T('Choose Christmas to use its colors until January 7.');
    }
    Look.themes.forEach(function (t) {
      themes.appendChild(card(t, h('div.pv', { 'data-theme': t.id }, [h('div.a'), h('div.b'), h('div.c'), h('div.d')]), function () { Look.setTheme(t.id); draw(); }));
    });
    Look.layouts.forEach(function (l) {
      layouts.appendChild(card(l, sketch(l.id), function () { if (l.id === Look.layout) return; Look.setLayout(l.id); App.relayout(); }));
    });
    return { name: 'appearance', el: el, onShow: function (first) {
      draw();
      if (first) Nav.focus((onLayout ? layouts : themes).querySelector('.selected'));
    } };
  }

  /* ======================= Privacy policy ======================= */
  function Privacy() {
    var n = IPTV.config.name;
    var parts = [
      [T('What is stored'), T('Your playlists (server, username, password or M3U link), favorites, watch history, recent searches, settings, parental PIN and a copy of the playlist are stored only on this TV.')],
      [T('My PC'), T('If you connect a computer, videos go straight from it to this TV inside your home network. The TV keeps the name, address and connection key of the PC.')],
      [T('What is sent'), T('Your login is sent only to the server you entered, to load your lists and play streams. If its address starts with http://, that connection is not encrypted. Posters and logos load from the addresses in your playlist.')],
      [T('Online subtitles'), T('Only when you search for subtitles, the name of the video, for PC videos also a code computed from the file, and your account of opensubtitles.com, if you sign in, are sent to OpenSubtitles.com. The account and the subtitles are kept on this TV.')],
      [T('What we collect'), T('{0} has no account, ads, analytics or tracking. We do not receive or sell any of your data.', n)],
      [T('Delete your data'), T('Delete a playlist to remove its login, favorites and history. Uninstall the app to remove everything.')]
    ];
    if (IPTV.config.contact) parts.push([T('Contact'), IPTV.config.contact]);
    var el = screen('privacy', [
      App.profile ? topNav('settings') : null,
      h('h1.page-title', { text: T('Privacy policy') }),
      h('div.policy', null, parts.map(function (p) { return h('div', null, [h('h2', { text: p[0] }), h('p', { text: p[1] })]); })
        .concat([btn(T('Back'), function () { App.back(); }, 'back')]))
    ]);
    if (App.profile) el.querySelector('.nav')._sub = true;
    return { name: 'privacy', el: el, onShow: function () { Nav.focusFirst(el); } };
  }

  IPTV.ui = { screen: screen, topNav: topNav, btn: btn, posterCard: posterCard, renderChunked: renderChunked, playPc: playPc, Rows: Rows, lib: lib, ready: ready,
    allowed: allowed, resume: resume, minLeft: minLeft, bigTitle: bigTitle, setBackdrop: setBackdrop, factsText: factsText, wideCard: wideCard,
    nameRow: nameRow, Info: Info, titleInfo: titleInfo, playLiveList: playLiveList, sortItems: sortItems, sortChip: sortChip, TYPE_LABEL: TYPE_LABEL };
  IPTV.Screens = {
    init: function (app) { App = app; },
    Profiles: Profiles, EditProfile: EditProfile, Browse: Browse, Details: Details, Settings: Settings, Appearance: Appearance
  };
})();
