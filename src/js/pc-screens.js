/* The "My PC" section: connect a computer, then browse and play its videos. */
(function () {
  'use strict';
  var IPTV = window.IPTV, T = IPTV.t, u = IPTV.util, h = u.h, Store = IPTV.Store, Nav = IPTV.Nav, PC = IPTV.PC, UI = IPTV.ui;

  function MyPc() {
    var App = IPTV.App;
    var body = h('div');
    var el = UI.screen('pc', [UI.topNav('pc'), h('h1.page-title', { text: T('My PC') }), body]);
    var search = null, timer = null, cats = {}, selected = null, itemsEl = null, data = null;

    function alive() { return !!el.parentNode; }
    function stop() { if (search) search.cancel(); search = null; clearTimeout(timer); }

    /* ---------- connect a computer ---------- */
    function setup(note) {
      stop();
      body.innerHTML = '';
      var status = h('div.status'), list = h('div', { 'data-group': 'pcs' });
      var again = UI.btn(T('Search again'), find), manual = UI.btn(T('Enter address'), askAddress);
      body.appendChild(h('div.pc-setup', null, [
        h('div.steps', null, [
          note ? h('div.note', { text: note }) : null,
          step(1, T('On your Windows PC, get Ellie for PC'), IPTV.config.pcPage),
          step(2, T('Add the folders where your videos are'), T('Subfolders are included.')),
          step(3, T('Choose your PC here and enter the code it shows'), T('The PC and the TV must be on the same home network.'))
        ]),
        h('div.found', null, [status, list, h('div.actions', null, [again, manual])])
      ]));
      Nav.focus(again);
      find();

      function step(n, t, s) { return h('div.step', null, [h('div.k', { text: String(n) }), h('div', null, [h('div.t', { text: t }), h('div.s', { text: s })])]); }
      function find() {
        if (search) search.cancel();
        list.innerHTML = ''; status.textContent = T('Searching for your PC…');
        var mine = search = PC.scan(function (pc) {
          if (mine !== search || !alive()) return;
          var row = h('div.row', { focusable: true, onSelect: function () { askCode(pc); } }, [h('div.n', { text: pc.name }), h('div.k', { text: T('Connect') })]);
          list.appendChild(row);
          status.textContent = T('Choose your PC');
          if (list.children.length === 1 && Nav.current === again) Nav.focus(row);
        });
        search.done.then(function (found) {
          if (mine === search && !found.length) status.textContent = T('No PC found. Check that Ellie for PC is open on your computer.');
        });
      }
      function askAddress() {
        var input = h('input.focusable', { type: 'text', placeholder: '192.168.1.20', autocomplete: 'off', spellcheck: 'false' });
        App.dialog({ title: T('PC address'), text: T('Ellie for PC shows it next to the name of your computer.'), input: input, buttons: [{ label: T('Connect'), action: function () {
          var a = input.value.trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
          if (!/^[\w.\-]+(:\d+)?$/.test(a)) return u.toast(T('Enter an address like 192.168.1.20'));
          u.withLoader(T('Connecting to your PC…'), PC.probe(a, 5000)).then(askCode, function (e) { problem(e); });
        } }, { label: T('Cancel') }] });
      }
    }

    function askCode(pc) {
      var input = h('input.focusable', { type: 'tel', maxlength: '7', placeholder: T('6 digits'), autocomplete: 'off' });
      App.dialog({ title: T('Connect to {0}', pc.name), text: T('Enter the code shown in Ellie for PC on your computer.'), input: input, buttons: [{ label: T('Connect'), action: function () {
        var code = input.value.replace(/\D/g, '');
        if (code.length !== 6) { u.toast(T('The code has 6 digits')); return askCode(pc); }
        u.withLoader(T('Connecting to your PC…'), PC.pair(pc, code)).then(function () { u.toast(T('Connected to {0}', pc.name)); load(); }, function (e) {
          App.dialog({ title: T('Could not connect'), text: u.errText(e), buttons: [{ label: T('Try again'), action: function () { askCode(pc); } }, { label: T('Cancel') }] });
        });
      } }, { label: T('Cancel') }] });
    }

    function problem(e) { App.dialog({ title: T('Your PC cannot be reached'), text: u.errText(e), buttons: [{ label: T('Close') }] }); }

    /* ---------- browse ---------- */
    function load() {
      stop();
      u.withLoader(T('Connecting to {0}…', PC.link().name), PC.library()).then(function (d) { if (alive()) show(d); }, function (e) {
        if (!alive()) return;
        if (e.code === 'unpaired') { PC.unlink(); setup(u.errText(e)); return; }
        body.innerHTML = '';
        body.appendChild(h('div.pc-off', null, [h('h2', { text: T('{0} cannot be reached', PC.link().name) }), h('p', { text: u.errText(e) }),
          h('div.actions', null, [UI.btn(T('Try again'), load), UI.btn(T('Connect another PC'), function () { PC.unlink(); setup(); })])]));
        Nav.focusFirst(body);
      });
    }

    function show(d) {
      data = d;
      body.innerHTML = ''; cats = {};
      if (!d.videos.length) {
        body.appendChild(h('div.pc-off', null, [h('h2', { text: d.scanning ? T('Your PC is looking for videos') : T('No videos yet') }),
          h('p', { text: d.scanning ? T('This page updates by itself.') : d.shared ? T('No videos were found in the shared folders.') : T('Open Ellie for PC on your computer and add a folder with videos.') }),
          h('div.actions', null, [UI.btn(T('Refresh'), load)])]));
        Nav.focusFirst(body);
        if (d.scanning) timer = setTimeout(function () { PC.library().then(function (x) { if (alive() && !IPTV.Player.isOpen()) show(x); }, function () {}); }, 3000);
        return;
      }
      var catsEl = h('div.cats', { 'data-group': 'pc-cats', 'data-scroll': '1' });
      itemsEl = h('div.items', { 'data-group': 'pc-items', 'data-scroll': '1' });
      var list = [{ id: 'all', name: T('All videos'), count: d.videos.length }];
      if (d.videos.length > 8) list.push({ id: 'new', name: T('Recently added'), count: Math.min(40, d.videos.length) });
      if (d.folders.length > 1) d.folders.forEach(function (f) { list.push({ id: f.id, name: f.name, count: videosOf(f.id).length }); });
      list.forEach(function (c) {
        cats[c.id] = h('div.cat' + (c.name.length > 17 ? '.long' : ''), { focusable: true, onSelect: function () { select(c.id); Nav.focusFirst(itemsEl); } }, [h('span.n', { dir: 'auto', text: c.name }), h('span.c', { text: String(c.count) })]);
        catsEl.appendChild(cats[c.id]);
      });
      body.appendChild(h('div.pc-name', { text: d.name }));
      body.appendChild(catsEl); body.appendChild(itemsEl);
      select('all');
      Nav.focus(cats.all);
    }

    function videosOf(id) {
      if (id === 'all') return data.videos;
      if (id === 'new') return data.videos.slice().sort(function (a, b) { return b.added - a.added; }).slice(0, 40);
      return data.videos.filter(function (v) { return v.folder === id; });
    }

    function select(id) {
      selected = id;
      Object.keys(cats).forEach(function (k) { cats[k].classList.toggle('selected', k === id); });
      delete Nav.memory['pc-items'];
      itemsEl.innerHTML = ''; itemsEl.scrollTop = 0;
      var grid = h('div.grid'), videos = videosOf(id);
      itemsEl.appendChild(grid);
      UI.renderChunked(grid, videos, function (v, i) {
        var card = UI.posterCard(v, function () { play(videos, i); }, {});
        card.classList.add('wide');
        card._video = v;
        progress(card);
        return card;
      });
    }

    function progress(card) {
      var box = card.querySelector('.poster'), old = box.querySelector('.bar'), r = Store.getResume(IPTV.App.profile.id, 'vod:' + card._video.id);
      if (old) box.removeChild(old);
      if (r) box.appendChild(h('div.bar', null, [h('div', { style: { width: Math.round(r.pos / r.dur * 100) + '%' } })]));
    }

    function play(videos, i) {
      var r = Store.getResume(App.profile.id, 'vod:' + videos[i].id);
      function go(at) {
        UI.playPc(videos, i, at, function (last) {
          Array.prototype.forEach.call(itemsEl.querySelectorAll('.card'), progress);
          var card = itemsEl.querySelectorAll('.card')[videos.findIndex(function (v) { return v.id === last.id; })];
          if (card) Nav.focus(card);
        });
      }
      if (!r) { go(0); return; }
      App.dialog({ title: videos[i].name, text: T('You stopped at {0}.', u.fmtTime(r.pos)), buttons: [
        { label: T('Resume'), action: function () { go(r.pos); } }, { label: T('Play from start'), action: function () { go(0); } }] });
    }

    return {
      name: 'pc', el: el,
      onShow: function (first) { if (first) { if (PC.link()) load(); else setup(); } },
      onBack: function () {
        if (itemsEl && Nav.current && itemsEl.contains(Nav.current) && cats[selected]) { Nav.focus(cats[selected]); return true; }
        stop();
        return false;
      }
    };
  }

  IPTV.Screens.MyPc = MyPc;
})();
