/* All UI screens. Each factory returns {name, el, onShow?, onKey?, onBack?}.
 * App (app.js) keeps them in a stack: push() opens one, back() returns to the previous. */
(function () {
  'use strict';
  var IPTV = window.IPTV, u = IPTV.util, h = u.h, Store = IPTV.Store, Nav = IPTV.Nav;
  var App; // set in init
  var ADULT = /adult|xxx|porn|\+18|18\+|for adults/i;
  var TYPE_LABEL = { live: 'Live TV', vod: 'Movies', series: 'Series', pc: 'My PC' };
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

  /** Top menu shown on every main screen. tab: home | live | vod | series | pc | search | settings */
  function topNav(tab) {
    var bar = h('div.nav', { 'data-group': 'nav', 'data-row': '1' }, [h('div.mark'), h('div.app-name', { text: IPTV.config.name })]);
    function item(id, children, label) {
      var el = h('div.nav-item' + (id === tab ? '.current' : ''), { focusable: true, 'aria-label': label, onSelect: function () {
        if (id === tab && !bar._sub) Nav.move('down'); else App.go(id);
      } }, children);
      if (id === tab) bar._entry = el;
      bar.appendChild(el);
    }
    item('home', 'Home');
    if (!App.profile || App.profile.type !== 'pc') { item('live', 'Live TV'); item('vod', 'Movies'); item('series', 'Series'); }
    item('pc', 'My PC');
    bar.appendChild(h('div.space'));
    item('search', u.icon('search', 34), 'Search'); item('settings', u.icon('settings', 34), 'Settings');
    bar.appendChild(h('div.clock', { text: u.fmtClock(new Date()) }));
    return bar;
  }

  function btn(label, onSelect, icon, cls) {
    return h('div.btn' + (cls ? '.' + cls : ''), { focusable: true, onSelect: onSelect }, [icon ? u.icon(icon, 28) : null, label]);
  }

  function posterBox(item) {
    var el = h('div.poster', { style: { backgroundColor: u.colorFor(item.name) } }, [h('div.fallback', { text: item.name })]);
    u.picture(el, item.img);
    return el;
  }

  function posterCard(item, onSelect, extra) {
    var box = posterBox(item);
    if (extra && extra.progress) box.appendChild(h('div.bar', null, [h('div', { style: { width: Math.round(extra.progress * 100) + '%' } })]));
    return h('div.card', { focusable: true, onSelect: onSelect }, [box, h('div.name', { text: item.name })]);
  }

  function wideCard(item, onSelect) { var c = posterCard(item, onSelect); c.classList.add('wide'); return c; }

  function channelTile(item, onSelect) {
    return h('div.ch-tile', { focusable: true, onSelect: onSelect }, [u.channelLogo(item), h('div.n', { text: item.name })]);
  }

  function bigTitle(name) { return h('h1.big-title' + (name.length > 34 ? '.long' : name.length > 18 ? '.mid' : ''), { text: name }); }

  /** Full-screen picture behind Home and Details: the provider's wide picture, else the poster blurred. */
  function setBackdrop(box, poster, wide) {
    box.innerHTML = '';
    box.classList.remove('has-wide');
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
    if (i.rating) f.push('Rated ' + Number(i.rating).toFixed(1));
    return f.filter(Boolean).join('  ·  ');
  }

  function playLiveList(items, idx, onClose) {
    IPTV.Player.open({ kind: 'live', list: items, index: idx, source: App.source, profileId: App.profile.id, onClose: onClose });
  }

  /** Play videos of the connected computer, first checking that it answers. */
  function playPc(videos, idx, startAt, onClose) {
    u.withLoader('Connecting to your PC…', IPTV.PC.connect()).then(function () {
      IPTV.Player.open({ kind: 'pc', list: videos, index: idx, source: IPTV.PC.source, profileId: App.profile.id, startAt: startAt, onClose: onClose });
    }, function (e) {
      App.dialog({ title: 'Your PC cannot be reached', text: u.errText(e), buttons: [{ label: 'Try again', action: function () { playPc(videos, idx, startAt, onClose); } }, { label: 'Close' }] });
    });
  }

  /** Blue panel with the logo, left of the playlist forms. */
  function brandPanel() {
    var mark = h('div');
    mark.innerHTML = '<svg width="164" height="204" viewBox="26 20 48 60" aria-hidden="true"><path d="M26 20h48v11H38v38h36v11H26z" fill="#fff"/><path d="M38 37l28 13-28 13z" fill="#6ff0c6"/></svg>';
    return h('div.brand-panel', null, [h('div.in', null, [mark, h('div.t', { text: IPTV.config.name }),
      h('div.s', { text: 'Your channels, movies and series in one place.' })])]);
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

  /* ======================= Profiles (playlist list) ======================= */
  function Profiles() {
    var list = h('div.scroll', { 'data-group': 'profiles', 'data-scroll': '1' });
    var actions = h('div.actions');
    var el = screen('profiles', [brandPanel(), h('div.panel', null, [
      h('h1', { text: 'Your playlists' }),
      h('div.lead', { text: 'Choose a playlist to watch. ' + IPTV.config.name + ' does not include or sell channels.' }),
      h('div.profile-list', null, [list]), actions
    ])]);

    function render() {
      list.innerHTML = ''; actions.innerHTML = '';
      var profiles = Store.profiles();
      profiles.forEach(function (p) {
        list.appendChild(h('div.row', { focusable: true, onSelect: function () { App.login(p); } },
          [h('div.n', { text: p.name }), h('div.k', { text: p.type === 'm3u' ? 'M3U link' : p.type === 'pc' ? 'Computer' : 'Xtream Codes' })]));
      });
      actions.appendChild(btn('Add playlist', function () { App.push(EditProfile(null)); }, 'plus'));
      if (profiles.length) actions.appendChild(btn('Edit or delete', function () { App.push(ManageProfiles()); }));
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
      h('h1', { text: 'Edit playlists' }),
      h('div.lead', { text: 'Choose a playlist to edit or delete it.' }),
      h('div.profile-list', null, [list]),
      h('div.actions', null, [btn('Back', function () { App.back(); }, 'back')])
    ])]);
    function render() {
      list.innerHTML = '';
      Store.profiles().forEach(function (p) {
        list.appendChild(h('div.row', { focusable: true, onSelect: function () {
          App.dialog({ title: p.name, text: 'What do you want to do with this playlist?', buttons: [
            { label: 'Edit', action: function () { App.push(EditProfile(p)); } },
            { label: 'Delete', action: function () { Store.deleteProfile(p.id); render(); Nav.focusFirst(el); } },
            { label: 'Cancel' }
          ] });
        } }, [h('div.n', { text: p.name })]));
      });
      if (!Store.profiles().length) list.appendChild(h('div.empty', { text: 'No playlists.' }));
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
        autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' });
      input.value = p[key] || '';
      inputs[key] = input;
      return h('div.field', null, [h('label', { text: label }), input]);
    }

    function renderFields() {
      segments.innerHTML = '';
      [['xtream', 'Xtream Codes'], ['m3u', 'M3U link'], ['pc', 'My PC']].slice(0, existing ? 2 : 3).forEach(function (t, i) {
        segments.appendChild(h('div.segment' + (p.type === t[0] ? '.selected' : ''), { focusable: true, text: t[1], onSelect: function () {
          collect(); p.type = t[0]; renderFields(); Nav.focus(segments.children[i]);
        } }));
      });
      fieldsBox.innerHTML = '';
      inputs = {};
      var pcOnly = p.type === 'pc';
      title.textContent = existing ? 'Edit playlist' : pcOnly ? 'Watch from your PC' : 'Add your playlist';
      lead.textContent = pcOnly ? 'Play the videos stored on your own computer.' : 'Enter the details from your TV provider. ' + IPTV.config.name + ' does not include or sell channels.';
      note.textContent = pcOnly ? 'Videos go straight from your PC to this TV and never leave your home network.' : "Your login stays on this TV and is sent only to your provider's server.";
      if (saveBtn) saveBtn.textContent = pcOnly && !existing ? 'Continue' : 'Save and connect';
      if (demoBtn) demoBtn.classList.toggle('hidden', pcOnly);
      segments.classList.toggle('hidden', pcOnly && !!existing);
      if (pcOnly && !existing) {
        fieldsBox.appendChild(h('div.pc-only', { text: 'You need the free program Ellie for PC on your Windows computer. The next page shows how to connect it. You do not need a playlist.' }));
        return;
      }
      fieldsBox.appendChild(field('name', 'Playlist name', { ph: 'My playlist' }));
      if (p.type === 'm3u') {
        fieldsBox.appendChild(field('url', 'M3U link', { ph: 'http://example.com/get.php?username=...&type=m3u_plus' }));
      } else if (!pcOnly) {
        fieldsBox.appendChild(field('server', 'Server address', { ph: 'http://server.com:8080' }));
        fieldsBox.appendChild(h('div.pair', null, [field('username', 'Username'), field('password', 'Password', { type: 'password' })]));
      }
    }

    function collect() { Object.keys(inputs).forEach(function (k) { p[k] = inputs[k].value.trim(); }); }

    function save() {
      collect();
      if (p.type === 'pc') {
        if (!existing) p = Store.profiles().filter(function (x) { return x.type === 'pc'; })[0] || { type: 'pc' };   // one is enough
        if (!p.name) p.name = 'My PC';
      }
      if (p.type === 'm3u' && !p.url) return u.toast('Enter the M3U link');
      if (p.type === 'xtream' && (!p.server || !p.username || !p.password)) return u.toast('Enter server, username and password');
      if (!p.name) p.name = p.type === 'm3u' ? 'M3U playlist' : (p.username + ' @ ' + IPTV.normalizeServer(p.server).replace(/^https?:\/\//, ''));
      if (p.type === 'xtream') p.server = IPTV.normalizeServer(p.server);
      App.login(p, true);
    }

    /** Free test videos, so the app can be tried without a playlist. Pressed twice, it opens the same one. */
    function demo() {
      var url = IPTV.config.demo;
      App.login(Store.profiles().filter(function (x) { return x.url === url; })[0] || { type: 'm3u', name: 'Demo', url: url }, true);
    }

    renderFields();
    var el = screen('edit', [brandPanel(), h('div.panel', null, [
      title, lead,
      segments, fieldsBox,
      actions = h('div.actions', { 'data-group': 'edit-actions' }, [
        saveBtn = btn('Save and connect', save),
        existing ? null : demoBtn = btn('Try the demo', demo),
        btn('Cancel', function () { App.back(); }, null, 'quiet'),
        btn('Privacy policy', function () { App.push(Privacy()); }, null, 'quiet')
      ]),
      note
    ])]);
    actions._entry = saveBtn;   // DOWN from any field lands on the main button
    return { name: 'edit', el: el, onShow: function () { if (!Nav.current || !el.contains(Nav.current)) Nav.focusFirst(fieldsBox); } };
  }

  /* ======================= Home ======================= */
  function Home() {
    var backdrop = h('div.backdrop');
    var sidePoster = h('div.side-poster');
    var hero = h('div.hero', { 'data-group': 'hero' });
    var rows = h('div.home-rows');
    var el = screen('home', [backdrop, h('div.scrim'), sidePoster, topNav('home'), hero, rows]);
    var heroKey = null, infoCache = {};

    function resume(r) {
      if (r.item.type === 'pc') { playPc([fresh(r.item)], 0, r.pos, render); return; }
      if (!r.ep) {
        IPTV.Player.open({ kind: 'vod', list: [r.item], index: 0, source: App.source, profileId: App.profile.id, startAt: r.pos, onClose: render });
        return;
      }
      u.withLoader('Loading episode…', App.source.seriesInfo(r.item)).then(function (d) {
        var s = d.seasons.filter(function (x) { return x.num === r.ep.season; })[0];
        var idx = s ? s.episodes.findIndex(function (e) { return String(e.id) === String(r.ep.id); }) : -1;
        if (idx < 0) { App.push(Details(r.item)); return; }
        IPTV.Player.open({ kind: 'episode', list: s.episodes, index: idx, source: App.source, profileId: App.profile.id,
          series: r.item, startAt: r.pos, onClose: render });
      }, function (e) { u.toast(u.errText(e)); });
    }

    /** The picture address of a PC video changes with the address of the PC. */
    function fresh(item) { if (item.type === 'pc') item.img = IPTV.PC.thumb(item.id); return item; }
    function openItem(item) { if (item.type === 'pc') App.go('pc'); else App.push(Details(item)); }

    function renderHero(r) {
      hero.innerHTML = '';
      heroKey = r ? r.key : null;
      delete hero._entry;
      sidePoster.style.backgroundImage = '';
      sidePoster.classList.toggle('hidden', !(r && r.item.img && r.item.type !== 'pc'));
      if (!r) {
        setBackdrop(backdrop, null);
        hero.appendChild(bigTitle(App.profile.name));
        hero.appendChild(h('div.plot', { text: 'Your playlist is ready. Movies you start and channels you mark as favorites will appear here.' }));
        hero.appendChild(h('div.actions', null, [App.profile.type === 'pc' ? btn('Open My PC', function () { App.go('pc'); }, 'play') : null].concat(App.profile.type === 'pc' ? [] : [
          btn('Watch live TV', function () { App.go('live'); }, 'play'), btn('Browse movies', function () { App.go('vod'); })])));
        return;
      }
      var facts = h('div.facts'), plot = h('div.plot');
      var left = Math.max(1, Math.round((r.dur - r.pos) / 60)) + ' min left';
      var epText = r.ep ? 'Season ' + r.ep.season + ', episode ' + r.ep.num : '';
      facts.textContent = epText;
      hero.appendChild(bigTitle(r.item.name)); hero.appendChild(facts); hero.appendChild(plot);
      hero.appendChild(h('div.actions', null, [
        btn('Resume, ' + left, function () { resume(r); }, 'play'),
        btn(r.item.type === 'pc' ? 'All PC videos' : 'Details', function () { openItem(r.item); })
      ]));
      u.bgImage(sidePoster, r.item.img);
      setBackdrop(backdrop, r.item.img, r.item.type === 'pc' ? r.item.img : null);
      if (r.item.type === 'pc') { facts.textContent = 'On ' + ((IPTV.PC.link() || {}).name || 'your PC'); return; }

      function apply(i) {
        if (heroKey !== r.key || !facts.parentNode) return;
        facts.textContent = [epText, factsText(i)].filter(Boolean).join('  ·  ');
        plot.textContent = i.plot || '';
        if (i.backdrop) setBackdrop(backdrop, r.item.img, i.backdrop);
      }
      if (infoCache[r.key]) { apply(infoCache[r.key]); return; }
      var req = r.ep ? App.source.seriesInfo(r.item).then(function (d) { return d.info; }) : App.source.vodInfo(r.item);
      req.then(function (i) { infoCache[r.key] = i; apply(i); }, function () {});
    }

    /** Redraw from history and favorites, keeping focus at the same position. */
    function render() {
      if (!App.profile) return;
      var before = Array.prototype.indexOf.call(el.querySelectorAll('.focusable'), Nav.current);
      var cw = Store.continueWatching(App.profile.id);
      cw.forEach(function (r) { fresh(r.item); });
      var favs = Store.favorites(App.profile.id).live.filter(function (it) { return Store.adultUnlocked || !it.adult; });
      renderHero(cw[0]);
      hero._entry = hero.querySelector('.btn');   // coming from the menu always lands on Resume
      rows.innerHTML = '';
      if (cw.length) {
        var row = h('div.cards', { 'data-group': 'cw' });
        cw.slice(0, favs.length ? 4 : 8).forEach(function (r) {
          var card = posterCard(r.item, function () { if (r.item.type === 'pc') resume(r); else App.push(Details(r.item)); }, { progress: r.pos / r.dur });
          if (r.ep) card.querySelector('.name').textContent = 'S' + r.ep.season + ' E' + r.ep.num + ' ' + r.item.name;
          row.appendChild(card);
        });
        rows.appendChild(h('div.cw', null, [h('h2', { text: 'Continue watching' }), row]));
      }
      if (favs.length) {
        var tiles = h('div.ch-tiles', { 'data-group': 'favs' });
        favs.slice(0, cw.length > 3 ? 6 : cw.length ? 8 : 12).forEach(function (it, idx) {
          tiles.appendChild(channelTile(it, function () { playLiveList(favs, idx); }));
        });
        rows.appendChild(h('div.favs', null, [h('h2', { text: 'Favorite channels' }), tiles]));
      }
      if (before >= 0 || !Nav.current || !document.body.contains(Nav.current)) {
        var all = el.querySelectorAll('.focusable');
        if (before >= 0) Nav.focus(all[Math.min(before, all.length - 1)]); else Nav.focusFirst(hero);
      }
    }

    return {
      name: 'home', el: el,
      onShow: function (first) { render(); if (first) Nav.focusFirst(hero); },
      onBack: function () { App.confirmExit(); return true; }
    };
  }

  /* ======================= Live TV: guide of the focused channel ======================= */
  function Guide(catName) {
    var el = h('div.guide'), timer = null, shown = null, cache = {};

    function draw(it, list) {
      el.innerHTML = '';
      el.appendChild(h('div.head', null, [u.channelLogo(it), h('div', null, [
        h('div.t', { text: it.name }),
        h('div.s', { text: [it.num ? 'Channel ' + it.num : '', catName(it.cat)].filter(Boolean).join(', ') })
      ])]));
      if (!list) return;
      var g = u.splitEpg(list);
      if (!g.now && !g.next.length) { el.appendChild(h('div.empty', { text: 'No TV guide for this channel.' })); return; }
      if (g.now) {
        el.appendChild(h('div.label.now', { text: 'On now' }));
        el.appendChild(h('div.prog', { text: g.now.title }));
        if (g.now.desc) el.appendChild(h('div.desc', { text: g.now.desc }));
        el.appendChild(h('div.track', null, [h('div', { style: { width: g.pct + '%' } })]));
        el.appendChild(h('div.times', null, [h('span', { text: u.fmtClock(g.now.start) }), h('span', { text: u.fmtClock(g.now.end) })]));
        if (g.next.length) el.appendChild(h('div.rule'));
      }
      if (g.next.length) {
        el.appendChild(h('div.label', { text: 'Next' }));
        g.next.slice(0, 3).forEach(function (e) {
          el.appendChild(h('div.nx', null, [h('span', { text: u.fmtClock(e.start) }), h('div', { text: e.title })]));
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
          App.source.shortEpg(it).then(function (list) {
            cache[it.id] = { ts: Date.now(), list: list };
            if (shown === it) draw(it, list);
          });
        }, 400);
      },
      clear: function () { shown = null; clearTimeout(timer); el.innerHTML = ''; }
    };
  }

  /* ======================= Browse (categories + items) ======================= */
  function Browse(type) {
    var isLive = type === 'live';
    var catsEl = h('div.cats', { 'data-group': 'cats', 'data-scroll': '1' });
    var itemsEl = h('div.items', { 'data-group': 'items', 'data-scroll': '1' });
    var cats = [], all = [], selectedCat = null, catEls = {}, catNames = {};
    var guide = isLive ? Guide(function (id) { return catNames[id] || ''; }) : null;
    var el = screen('browse', [topNav(type), h('h1.page-title', { text: TYPE_LABEL[type] }), catsEl, itemsEl,
      isLive ? guide.el : null,
      isLive ? h('div.hints', null, [h('b', { text: 'OK' }), 'Watch', h('span.yellow'), 'Add or remove favorite']) : null
    ], isLive ? 'live' : '');

    function load() {
      return u.withLoader('Loading ' + (isLive ? 'channels' : TYPE_LABEL[type].toLowerCase()) + '…',
        Promise.all([App.source.categories(type), App.source.streams(type)])
      ).then(function (res) {
        cats = visibleCategories(res[0]);
        all = itemsAllowed(res[1], cats);
        cats.forEach(function (c) { catNames[c.id] = c.name; });
        renderCats();
        selectCat('__all');
        Nav.focus(catEls.__all);
      }, function (e) {
        if (!el.parentNode) return;   // user already left this screen
        App.dialog({ title: 'Could not load ' + TYPE_LABEL[type], text: u.errText(e), buttons: [{ label: 'Try again', action: load }, { label: 'Back', action: function () { App.back(); } }] });
      });
    }

    function favorites() { return Store.favorites(App.profile.id)[type].filter(function (it) { return Store.adultUnlocked || !it.adult; }); }

    function itemsFor(catId) {
      if (catId === '__all') return all;
      if (catId === '__fav') return favorites();
      return all.filter(function (it) { return it.cat === catId; });
    }

    function renderCats() {
      catsEl.innerHTML = '';
      var counts = {};
      all.forEach(function (it) { counts[it.cat] = (counts[it.cat] || 0) + 1; });
      var list = [{ id: '__all', name: 'All', count: all.length }, { id: '__fav', name: 'Favorites', count: favorites().length }]
        .concat(cats.map(function (c) { return { id: c.id, name: c.name, count: counts[c.id] || 0 }; }));
      list.forEach(function (c) {
        var row = h('div.cat', { focusable: true, onSelect: function () {
          selectCat(c.id);
          var first = itemsEl.querySelector('.focusable');
          if (first) Nav.focus(first);
        } }, [h('span.n', { text: c.name }), h('span.c', { text: String(c.count) })]);
        catEls[c.id] = row;
        catsEl.appendChild(row);
      });
    }

    function updateFavCount() { if (catEls.__fav) catEls.__fav.querySelector('.c').textContent = String(favorites().length); }

    function selectCat(id) {
      selectedCat = id;
      Object.keys(catEls).forEach(function (k) { catEls[k].classList.toggle('selected', k === id); });
      delete Nav.memory.items;
      itemsEl.scrollTop = 0;
      itemsEl.innerHTML = '';
      var items = itemsFor(id);
      if (guide) { guide.clear(); if (items.length) guide.show(items[0]); }
      if (!items.length) {
        itemsEl.appendChild(h('div.empty', { text: id === '__fav' ? (isLive ? 'No favorites yet. Press the yellow button on a channel to add it.' : 'No favorites yet. Open a title and choose Favorite.') : 'Nothing here.' }));
        return;
      }
      if (isLive) {
        var list = h('div.list');
        itemsEl.appendChild(list);
        renderChunked(list, items, function (it, idx) { return liveRow(it, idx, items); });
      } else {
        var grid = h('div.grid');
        itemsEl.appendChild(grid);
        renderChunked(grid, items, function (it) { return posterCard(it, function () { App.push(Details(it)); }); });
      }
    }

    function liveRow(it, idx, items) {
      var fav = h('div.star', { focusable: true, 'aria-label': 'Favorite', onFocus: function () { guide.show(it); } });
      function draw(on) { fav.innerHTML = ''; fav.appendChild(u.icon('star', 28, on)); fav.classList.toggle('on', on); }
      fav._refresh = function () { draw(Store.isFav(App.profile.id, it)); };
      fav._refresh();
      fav._onSelect = function () {
        var on = Store.toggleFav(App.profile.id, it);
        draw(on); updateFavCount();
        u.toast(on ? 'Added to favorites' : 'Removed from favorites', 1500);
      };
      var main = h('div.row', { focusable: true, onFocus: function () { guide.show(it); }, onSelect: function () { play(items, idx); } },
        [h('div.num', { text: it.num ? String(it.num) : '' }), u.channelLogo(it), h('div.n', { text: it.name })]);
      main._fav = fav;
      return h('div.live-item', null, [main, fav]);
    }

    function play(items, idx) {
      playLiveList(items, idx, function (lastIdx) {
        // favorites may have changed in the player; return focus to the channel that was playing last
        Array.prototype.forEach.call(itemsEl.querySelectorAll('.star'), function (x) { x._refresh(); });
        updateFavCount();
        var rows = itemsEl.querySelectorAll('.row');
        if (rows[lastIdx]) Nav.focus(rows[lastIdx]);
      });
    }

    return {
      name: 'browse', el: el,
      onShow: function (first) {
        if (first) { load(); return; }
        updateFavCount();
        if (selectedCat === '__fav') { var c = Nav.current; selectCat('__fav'); if (c && !el.contains(c)) Nav.focus(catEls.__fav); }
      },
      onKey: function (code) {
        // Yellow key toggles favorite on a channel (standard LG remote).
        if (code === 405 && Nav.current && Nav.current._fav) { Nav.current._fav._onSelect(); return true; }
        return false;
      },
      onBack: function () {
        // From the items, BACK first returns to the category list.
        if (Nav.current && itemsEl.contains(Nav.current) && catEls[selectedCat]) { Nav.focus(catEls[selectedCat]); return true; }
        return false;
      }
    };
  }

  /* ======================= Details (movie / series) ======================= */
  function Details(item) {
    var isSeries = item.type === 'series';
    var backdrop = h('div.backdrop');
    var sidePoster = h('div.side-poster' + (item.img ? '' : '.hidden')); u.bgImage(sidePoster, item.img);
    var facts = h('div.facts');
    var plot = h('div.plot', { text: item.plot || '' });
    var stopped = h('div.stopped.hidden');
    var actions = h('div.actions', { 'data-group': 'actions' });
    var seasonsEl = h('div.seasons', { 'data-group': 'seasons', 'data-scroll': '1' });
    var episodesEl = h('div.episodes', { 'data-group': 'episodes', 'data-scroll': '1' });
    var bar = topNav(isSeries || item.kind === 'series' ? 'series' : 'vod');
    bar._sub = true;   // choosing the current section here goes back to its list
    var el = screen('details', [backdrop, h('div.scrim'), sidePoster, bar,
      h('div.meta', null, [bigTitle(item.name), facts, plot, stopped, actions]),
      isSeries ? h('div.ep-side', null, [seasonsEl, episodesEl]) : null], 'details' + (isSeries ? '.series-mode' : ''));
    var info = null, seasons = [], season = null;
    setBackdrop(backdrop, item.img);

    function favBtn() {
      var b = h('div.btn', { focusable: true });
      function draw() {
        var on = Store.isFav(App.profile.id, item);
        b.innerHTML = '';
        b.appendChild(u.icon('star', 28, on));
        b.appendChild(document.createTextNode(on ? 'In favorites' : 'Favorite'));
      }
      draw();
      b._onSelect = function () { Store.toggleFav(App.profile.id, item); draw(); };
      return b;
    }

    function renderFacts(i) {
      facts.textContent = factsText(i);
      if (i.plot) plot.textContent = i.plot;
      if (i.cover && !item.img) { sidePoster.classList.remove('hidden'); u.bgImage(sidePoster, i.cover); }
      if (i.backdrop || i.cover) setBackdrop(backdrop, item.img || i.cover, i.backdrop);
    }

    function playMovie(startAt) {
      var it = Store.slim(item); it.ext = info && info.ext ? info.ext : item.ext;
      IPTV.Player.open({ kind: 'vod', list: [it], index: 0, source: App.source, profileId: App.profile.id, startAt: startAt,
        onClose: function () { renderMovieActions(); } });
    }

    function renderMovieActions() {
      actions.innerHTML = '';
      stopped.innerHTML = '';
      var r = Store.getResume(App.profile.id, 'vod:' + item.id);
      stopped.classList.toggle('hidden', !r);
      if (r) {
        stopped.appendChild(h('div.track', null, [h('div', { style: { width: Math.round(r.pos / r.dur * 100) + '%' } })]));
        stopped.appendChild(h('div', { text: 'Stopped at ' + u.fmtTime(r.pos) }));
        actions.appendChild(btn('Resume', function () { playMovie(r.pos); }, 'play'));
        actions.appendChild(btn('Play from start', function () { playMovie(0); }));
      } else {
        actions.appendChild(btn('Play', function () { playMovie(0); }, 'play'));
      }
      actions.appendChild(favBtn());
      Nav.focusFirst(actions);
    }

    /* ---- series ---- */
    function lastWatchedEpisode() {
      var best = null;
      Store.continueWatching(App.profile.id).forEach(function (r) {
        if (!best && r.ep && r.item && String(r.item.id) === String(item.id)) best = r;
      });
      return best;
    }

    function renderSeries() {
      actions.innerHTML = '';
      var last = lastWatchedEpisode();
      if (last) {
        actions.appendChild(btn('Continue S' + last.ep.season + ' E' + last.ep.num, function () {
          var s = seasons.filter(function (x) { return x.num === last.ep.season; })[0];
          if (!s) return;
          var idx = s.episodes.findIndex(function (e) { return String(e.id) === String(last.ep.id); });
          playEpisode(s, Math.max(0, idx), last.pos);
        }, 'play'));
      } else if (season && season.episodes.length) {
        actions.appendChild(btn('Play S' + season.num + ' E' + season.episodes[0].num, function () { playEpisode(season, 0, 0); }, 'play'));
      }
      actions.appendChild(favBtn());
      seasonsEl.innerHTML = '';
      seasons.forEach(function (s) {
        seasonsEl.appendChild(h('div.chip' + (season === s ? '.selected' : ''), { focusable: true, text: 'Season ' + s.num, onSelect: function () {
          season = s; renderSeries(); renderEpisodes();
          Nav.focus(seasonsEl.children[seasons.indexOf(s)]);
        } }));
      });
      if (!seasons.length) seasonsEl.appendChild(h('div.empty', { text: 'No episodes available.' }));
    }

    function renderEpisodes() {
      episodesEl.innerHTML = '';
      episodesEl.scrollTop = 0;
      delete Nav.memory.episodes;
      if (!season) return;
      season.episodes.forEach(function (ep, idx) {
        var r = Store.getResume(App.profile.id, 'ep:' + ep.id);
        episodesEl.appendChild(h('div.row', { focusable: true, onSelect: function () { playEpisode(season, idx, r ? r.pos : 0); } }, [
          h('div.num', { text: String(ep.num) }),
          h('div.n', { text: ep.title }),
          r ? h('div.dur', { text: 'Stopped at ' + u.fmtTime(r.pos) }) : (ep.duration ? h('div.dur', { text: u.fmtLength(ep.duration) }) : null)
        ]));
      });
    }

    function playEpisode(s, idx, startAt) {
      IPTV.Player.open({ kind: 'episode', list: s.episodes, index: idx, source: App.source, profileId: App.profile.id,
        series: item, startAt: startAt, onClose: function () { renderSeries(); renderEpisodes(); Nav.focusFirst(actions); } });
    }

    function load() {
      if (!isSeries) {
        renderMovieActions();
        App.source.vodInfo(item).then(function (i) { info = i; renderFacts(i); }, function () {});
        return;
      }
      u.withLoader('Loading episodes…', App.source.seriesInfo(item)).then(function (d) {
        info = d.info; renderFacts(d.info);
        seasons = d.seasons;
        var last = lastWatchedEpisode();
        season = (last && seasons.filter(function (x) { return x.num === last.ep.season; })[0]) || seasons[0] || null;
        renderSeries(); renderEpisodes();
        Nav.focusFirst(actions);
      }, function (e) {
        if (!el.parentNode) return;
        App.dialog({ title: 'Could not load series', text: u.errText(e), buttons: [{ label: 'Try again', action: load }, { label: 'Back', action: function () { App.back(); } }] });
      });
    }

    return { name: 'details', el: el, onShow: function (first) { if (first) load(); } };
  }

  /* ======================= Search ======================= */
  function Search() {
    var input = h('input.focusable', { type: 'text', placeholder: 'Channel, movie or series name', autocomplete: 'off', spellcheck: 'false' });
    var results = h('div.search-results', { 'data-scroll': '1' });
    var el = screen('search', [topNav('search'), h('h1.page-title', { text: 'Search' }), h('div.search-box.field', null, [input]), results]);
    var data = null, timer = null;
    var GROUPS = ['live', 'vod', 'series', 'pc'];

    function ensureData() {
      if (data) return Promise.resolve(data);
      var types = ['live', 'vod', 'series'];
      var pc = IPTV.PC.link() ? IPTV.PC.library(300000).then(function (d) { return d.videos; }, function () { return []; }) : [];
      return u.withLoader('Preparing search…', Promise.all(types.map(function (t) {
        return Promise.all([App.source.categories(t), App.source.streams(t)]).then(function (r) {
          return itemsAllowed(r[1], visibleCategories(r[0]));
        }, function () { return []; });
      }).concat([pc]))).then(function (r) { data = { live: r[0], vod: r[1], series: r[2], pc: r[3] }; return data; });
    }

    function run() {
      var q = input.value.trim().toLowerCase();
      results.innerHTML = '';
      results.scrollTop = 0;
      if (q.length < 2) return;
      ensureData().then(function (d) {
        results.innerHTML = '';
        var found = 0;
        GROUPS.forEach(function (t) {
          var hits = d[t].filter(function (it) { return it.name.toLowerCase().indexOf(q) >= 0; }).slice(0, t === 'live' ? 20 : 30);
          if (!hits.length) return;
          found += hits.length;
          results.appendChild(h('h2', { text: TYPE_LABEL[t] }));
          var box = h('div.' + (t === 'live' ? 'ch-tiles' : 'grid'), { 'data-group': 'sr-' + t });
          hits.forEach(function (it, idx) {
            box.appendChild(t === 'live' ? channelTile(it, function () { playLiveList(hits, idx); })
              : t === 'pc' ? wideCard(it, function () { playPc(hits, idx, (Store.getResume(App.profile.id, 'vod:' + it.id) || {}).pos || 0); })
              : posterCard(it, function () { App.push(Details(it)); }));
          });
          results.appendChild(box);
        });
        if (!found) results.appendChild(h('div.empty', { text: 'No results for “' + input.value.trim() + '”.' }));
      });
    }

    input.addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(run, 600); });
    input.addEventListener('keydown', function (e) { if (e.keyCode === 13) { clearTimeout(timer); run(); input.blur(); } });

    return { name: 'search', el: el, onShow: function (first) { if (first) { Nav.focus(input); } } };
  }

  /* ======================= Settings ======================= */
  function Settings() {
    var box = h('div.setting-list');
    var el = screen('settings', [topNav('settings'), h('h1.page-title', { text: 'Settings' }), box]);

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
      if (a.expires) parts.push('Expires ' + u.fmtDate(a.expires));
      else if (a.status) parts.push('Subscription ' + a.status);
      if (a.maxConn) parts.push(a.maxConn + ' connection' + (a.maxConn > 1 ? 's' : ''));
      return parts.join(', ');
    }

    /** Adult verification: the first use creates a 4-digit PIN, later uses ask for it. */
    function askPin() {
      var saved = Store.pin();
      var input = h('input.focusable', { type: 'password', maxlength: '4', placeholder: '4 digits', autocomplete: 'off' });
      App.dialog({
        title: saved ? 'Enter your PIN' : 'Create a parental PIN',
        text: saved ? 'Adult categories stay visible until the app is closed.' : 'You must be 18 or older. This PIN will be needed each time to show adult categories.',
        input: input,
        buttons: [{ label: 'OK', action: function () {
          var v = input.value;
          if (!/^\d{4}$/.test(v)) return u.toast('The PIN must be 4 digits');
          if (saved && v !== saved) return u.toast('Wrong PIN');
          if (!saved) Store.setPin(v);
          Store.adultUnlocked = true;
          render(true);
        } }, { label: 'Cancel' }]
      });
    }

    function render(keepFocus) {
      var idx = keepFocus ? Array.prototype.indexOf.call(box.querySelectorAll('.focusable'), Nav.current) : 0;
      var s = Store.settings();
      box.innerHTML = '';
      setting(App.profile.name, accountText(), [
        btn('Switch playlist', function () { App.logout(); }),
        btn('Reload', function () { App.reloadSource(); u.toast('Playlist will be reloaded'); })
      ]);
      var pc = IPTV.PC.link();
      if (pc) setting('My PC', 'Connected to ' + pc.name, [btn('Disconnect', function () {
        App.dialog({ title: 'Disconnect ' + pc.name + '?', text: 'Your videos stay on the PC. To watch them here again you need a new code.', buttons: [
          { label: 'Disconnect', action: function () { IPTV.PC.unlink(); render(true); } }, { label: 'Cancel' }] });
      })]);
      if (App.profile.type !== 'pc') setting('Live TV format', 'Change this only if channels do not play.',
        chips([['m3u8', 'HLS (recommended)'], ['ts', 'MPEG-TS']], s.liveFormat, function (v) { Store.setSetting('liveFormat', v); }));
      setting('Adult categories', 'Hidden until you enter your parental PIN.',
        chips([[true, 'Hidden'], [false, 'Shown (PIN required)']], s.hideAdult,
          function (v) { if (v) Store.adultUnlocked = false; else if (!Store.adultUnlocked) askPin(); }));
      setting('About', IPTV.config.name + ' ' + IPTV.config.version + ' is a media player. It does not include, sell or recommend any channels, playlists or content. ' +
        'Make sure you have the right to watch the content of the playlist you add.', [btn('Privacy policy', function () { App.push(Privacy()); })]);
      var all = box.querySelectorAll('.focusable');
      Nav.focus(all[Math.max(0, Math.min(idx, all.length - 1))]);
    }

    return { name: 'settings', el: el, onShow: function (first) { if (first) render(false); } };
  }

  /* ======================= Privacy policy ======================= */
  function Privacy() {
    var n = IPTV.config.name;
    var parts = [
      ['What is stored', 'Your playlists (server, username, password or M3U link), favorites, watch history, settings and parental PIN are stored only on this TV.'],
      ['My PC', 'If you connect a computer, videos go straight from it to this TV inside your home network. The TV keeps the name, address and connection key of the PC.'],
      ['What is sent', 'Your login is sent only to the server you entered, to load your lists and play streams. If its address starts with http://, that connection is not encrypted. Posters and logos load from the addresses in your playlist.'],
      ['What we collect', n + ' has no account, ads, analytics or tracking. We do not receive or sell any of your data.'],
      ['Delete your data', 'Delete a playlist to remove its login, favorites and history. Uninstall the app to remove everything.']
    ];
    if (IPTV.config.contact) parts.push(['Contact', IPTV.config.contact]);
    var el = screen('privacy', [
      App.profile ? topNav('settings') : null,
      h('h1.page-title', { text: 'Privacy policy' }),
      h('div.policy', null, parts.map(function (p) { return h('div', null, [h('h2', { text: p[0] }), h('p', { text: p[1] })]); })
        .concat([btn('Back', function () { App.back(); }, 'back')]))
    ]);
    if (App.profile) el.querySelector('.nav')._sub = true;
    return { name: 'privacy', el: el, onShow: function () { Nav.focusFirst(el); } };
  }

  IPTV.ui = { screen: screen, topNav: topNav, btn: btn, posterCard: posterCard, renderChunked: renderChunked, playPc: playPc };
  IPTV.Screens = {
    init: function (app) { App = app; },
    Profiles: Profiles, EditProfile: EditProfile, Home: Home, Browse: Browse, Details: Details, Search: Search, Settings: Settings
  };
})();
