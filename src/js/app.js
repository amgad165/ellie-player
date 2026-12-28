/* App shell: screen stack, key dispatch, dialogs, login flow. */
(function () {
  'use strict';
  var IPTV = window.IPTV, T = IPTV.t, u = IPTV.util, h = u.h, Store = IPTV.Store, Nav = IPTV.Nav, Player = IPTV.Player, S = IPTV.Screens;
  var KEY = IPTV.KEY;
  var screensEl = document.getElementById('screens');
  var dialogEl = document.getElementById('dialog');

  var stack = [];
  var dialogState = null;   // {prevRoot, prevFocus}

  var App = {
    profile: null,
    source: null,
    account: null,

    push: function (scr, how) {
      var top = stack[stack.length - 1];
      if (top) { top.focusMemo = Nav.current; top.el.classList.remove('active'); }
      stack.push(scr);
      screensEl.appendChild(scr.el);
      enter(scr, how || (top ? 'go-in' : 'go-tab'));
      show(scr, true);
    },

    back: function () {
      if (stack.length <= 1) { App.confirmExit(); return; }
      drop(stack.pop());
      enter(stack[stack.length - 1], 'go-back');
      show(stack[stack.length - 1], false);
    },

    /** Top menu: open a section directly above Home, so BACK always returns to Home. */
    go: function (tab) {
      while (stack.length > 1) drop(stack.pop());
      if (tab === 'home') { enter(stack[0], 'go-tab'); show(stack[0], false); return; }
      var home = stack[0], memo = home.el.contains(Nav.current) && !Nav.current.classList.contains('nav-item') ? Nav.current : null;
      App.push(tab === 'search' ? S.Search() : tab === 'settings' ? S.Settings() : tab === 'pc' ? S.MyPc() : S.Browse(tab), 'go-tab');
      home.focusMemo = memo;
    },

    /** After another layout was chosen in Appearance: draw everything again and come back to the same place. */
    relayout: function () {
      stack.forEach(drop);
      stack = []; Nav.memory = {}; Nav.current = null;
      App.push(S.Home()); App.push(S.Settings(), 'go-tab');
      Nav.focus(document.querySelector('.screen.active .to-look'));
      App.push(S.Appearance(true), 'go-tab');
    },

    /** Replace the whole stack with one screen. */
    reset: function (scr) {
      if (dialogState) closeDialog();
      stack.forEach(drop);
      stack = [];
      Nav.memory = {};
      App.push(scr);
    },

    login: function (profile, isNew) {
      var src = IPTV.createSource(profile), known = !isNew && profile.id && Store.account(profile.id);
      function open(account) {
        if (isNew) profile = Store.saveProfile(profile);
        Store.setActive(profile.id); Store.setAccount(profile.id, account);
        App.profile = profile; App.account = account;
        App.useSource(src, isNew);
        App.reset(S.Home());
        if (profile.type === 'pc') App.go('pc');
      }
      if (known && profile.type !== 'pc') {
        // Used before: open at once with the saved lists and ask the provider meanwhile.
        open(known);
        if (src.diagnose) setTimeout(function () {
          src.diagnose().then(function (a) { if (App.source === src) { App.account = a; Store.setAccount(profile.id, a); } }, function (e) {
            if (App.source !== src) return;
            if (Player.isOpen() || dialogState) u.toast(u.errText(e), 6000); else App.dialog({ title: T('Your provider reports a problem'), text: u.errText(e), buttons: [{ label: 'OK' }] });
          });
        }, 1000);
        return;
      }
      u.withLoader(T('Connecting…'), src.login()).then(open, function (e) {
        App.dialog({ title: T('Could not connect'), text: u.errText(e), buttons: [
          { label: T('Try again'), action: function () { App.login(profile, isNew); } }, { label: T('Close') }] });
      });
    },

    logout: function () {
      Store.setActive(null);
      if (App.lib) App.lib.close();
      App.profile = App.source = App.account = App.lib = null;
      App.reset(S.Profiles());
    },

    /** fresh: download the lists again instead of using the saved ones. */
    useSource: function (src, fresh) {
      if (App.lib) App.lib.close();
      App.source = src;
      var lib = App.lib = new IPTV.Library(src, App.profile.type === 'pc' ? null : App.profile.id, fresh);
      lib.onChange = function (type) { var top = stack[stack.length - 1]; if (top && top.onData) top.onData(type); };
      if (App.profile.type !== 'pc') lib.timer = setTimeout(function () { lib.refresh(); }, 4000);
    },
    reloadSource: function () {
      if (!App.profile) return;
      App.useSource(IPTV.createSource(App.profile), true);
      u.withLoader(T('Loading your playlist…'), App.lib.get('vod')).then(function () { u.toast(T('Playlist is up to date')); }, function (e) { u.toast(u.errText(e)); });
    },

    /** Modal dialog with buttons [{label, action}]. */
    dialog: function (opts) {
      if (dialogState) closeDialog();
      dialogState = { prevRoot: Nav.root, prevFocus: Nav.current, onCancel: opts.onCancel };
      dialogEl.innerHTML = '';
      var btns = h('div.actions');
      (opts.buttons || [{ label: 'OK' }]).forEach(function (b) {
        btns.appendChild(h('div.btn', { focusable: true, text: b.label, onSelect: function () { closeDialog(); if (b.action) b.action(); } }));
      });
      dialogEl.appendChild(h('div.box', null, [h('h2', { text: opts.title || '' }),
        opts.text ? h('p', { text: opts.text }) : null, opts.input ? h('div.field', null, [opts.input]) : null, btns]));
      dialogEl.classList.remove('hidden');
      Nav.setRoot(dialogEl);
      Nav.focusFirst(dialogEl);
    },

    confirmExit: function () {
      if (systemHandlesExit()) { (window.webOSSystem || window.PalmSystem).platformBack(); return; }
      App.dialog({ title: T('Exit {0}?', IPTV.config.name), buttons: [
        { label: T('Exit'), action: exitApp },
        { label: T('Cancel') }
      ] });
    }
  };

  function closeDialog() {
    dialogEl.classList.add('hidden');
    dialogEl.innerHTML = '';
    var st = dialogState; dialogState = null;
    if (st) {
      Nav.setRoot(st.prevRoot);
      if (st.prevFocus && document.body.contains(st.prevFocus)) Nav.focus(st.prevFocus);
      else Nav.focusFirst();
    }
  }

  function drop(scr) {
    if (scr.onLeave) scr.onLeave();
    if (scr.el.parentNode) scr.el.parentNode.removeChild(scr.el);
  }
  /** Short entrance movement; the class goes away so it does not run again when the screen comes back. */
  function enter(scr, how) {
    var c = scr.el.classList;
    c.remove('go-in', 'go-back', 'go-tab'); c.add(how);
    clearTimeout(scr.enterTimer);
    scr.enterTimer = setTimeout(function () { c.remove(how); }, 400);
  }

  function show(scr, first) {
    scr.el.classList.add('active');
    Nav.setRoot(scr.el);
    if (!first && scr.focusMemo && document.body.contains(scr.focusMemo)) Nav.focus(scr.focusMemo);
    if (scr.onShow) scr.onShow(first);
  }

  /* LG's Back rule on the entry page: webOS 6.0+ (Chromium 79+) shows an exit popup,
     older TVs go to the Home launcher, which platformBack() does for us. */
  function systemHandlesExit() {
    var m = /Chrome\/(\d+)/.exec(navigator.userAgent), sys = window.webOSSystem || window.PalmSystem;
    return /Web0S/i.test(navigator.userAgent) && m && Number(m[1]) < 79 && !!(sys && sys.platformBack);
  }

  function exitApp() {
    // webOS: window.close() exits the app (disableBackHistoryAPI is set in appinfo.json).
    try { window.close(); } catch (e) {}
  }

  /* ---------------- key dispatch ---------------- */
  function onKeyDown(e) {
    var code = e.keyCode;
    var inInput = e.target && e.target.tagName === 'INPUT';

    if (Player.isOpen() && !dialogState) { if ((e.repeat && (code === KEY.BACK || code === KEY.ESC)) || Player.onKey(code)) e.preventDefault(); return; }

    // While typing, let the input keep left/right/backspace; up/down/back leave the field.
    if (inInput) {
      if (code === KEY.UP || code === KEY.DOWN || code === KEY.ENTER || code === KEY.BACK || code === KEY.ESC) {
        e.target.blur();
        if (code === KEY.ENTER) {   // OK / Done on the TV keyboard: next field, or the button below
          var fields = Nav.root.querySelectorAll('input.focusable');
          var next = fields[Array.prototype.indexOf.call(fields, e.target) + 1];
          if (next) Nav.focus(next); else Nav.move('down');
        } else if (code === KEY.UP || code === KEY.DOWN) Nav.move(code === KEY.UP ? 'up' : 'down');
        e.preventDefault();
      }
      return;
    }

    // While loading only Back works, so a second OK press can't open things twice.
    if (!dialogState && isLoading() && code !== KEY.BACK && code !== KEY.ESC && code !== 8) { e.preventDefault(); return; }

    if (dialogState) {
      if (code === KEY.BACK || code === KEY.ESC || code === 8) { var cancel = dialogState.onCancel; closeDialog(); if (cancel) cancel(); e.preventDefault(); return; }
    } else {
      var top = stack[stack.length - 1];
      if (top && top.onKey && top.onKey(code, e)) { e.preventDefault(); return; }
      if (code === KEY.BACK || code === KEY.ESC || code === 8) {
        e.preventDefault();
        if (!(top && top.onBack && top.onBack())) App.back();
        return;
      }
    }

    switch (code) {
      case KEY.LEFT: Nav.move(IPTV.rtl ? 'right' : 'left'); break;
      case KEY.RIGHT: Nav.move(IPTV.rtl ? 'left' : 'right'); break;
      case KEY.UP: Nav.move('up'); break;
      case KEY.DOWN: Nav.move('down'); break;
      case KEY.ENTER: Nav.select(); break;
      case KEY.CH_UP: case KEY.CH_DOWN:
        var list = IPTV.List.of(Nav.current);
        if (list) list.page(code === KEY.CH_UP ? -1 : 1);
        break;
      default: return;
    }
    e.preventDefault();
  }

  function isLoading() { return !document.getElementById('loader').classList.contains('hidden'); }

  /* Magic Remote wheel scrolls the list under the pointer. */
  function onWheel(e) {
    var step = e.deltaY > 0 ? 1 : -1, sc = e.target.closest && e.target.closest('[data-scroll]');
    for (var x = e.target; x; x = x.parentElement) if (x._wheel) { x._wheel(step); return; }
    if (sc && sc._list) sc._list.wheel(step);
    else if (sc) sc.scrollTop += e.deltaY > 0 ? 200 : -200;
  }

  /* Magic Remote pointer: hovering focuses, clicking selects. */
  function onPointer(e) {
    var el = e.target.closest && e.target.closest('.focusable');
    if (!el || !Nav.root || !Nav.root.contains(el)) return;
    if (e.type === 'mouseover') { if (el !== Nav.current) Nav.focus(el, true); }
    else if (e.type === 'click') { Nav.focus(el, true); Nav.select(); }
  }

  /* Fit the 1920x1080 stage into the window: 1280x720 on Full HD TVs, any size in a desktop browser. */
  function fit() {
    var s = Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
    document.getElementById('stage').style.transform = s === 1 ? '' : 'scale(' + s + ')';
  }

  /* The loading screen of the start stays until the lists are there: at least one second, so it never just flashes, and at most six. */
  function endBoot() {
    var el = document.getElementById('loader'), lib = App.lib, ms = window.performance && performance.now ? performance.now() : 6000;
    var ready = dialogState || !App.profile || App.profile && (App.profile.type === 'pc' || lib && (lib.peek('vod') || lib.peek('live')));
    if (!dialogState && (ms < 1300 || !ready && ms < 6000)) { setTimeout(endBoot, 100); return; }
    el.classList.add('boot-out');
    setTimeout(function () { el.classList.remove('boot', 'boot-out'); u.hideLoader(); }, 220);
  }

  function start() {
    fit();
    window.addEventListener('resize', fit);
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mouseover', onPointer);
    document.addEventListener('click', onPointer);
    document.addEventListener('wheel', onWheel);
    Player.init();
    setInterval(function () {
      var t = u.fmtClock(new Date()), c = document.querySelectorAll('.clock');
      for (var i = 0; i < c.length; i++) c[i].textContent = t;
      IPTV.look.apply();            // Christmas begins and ends while the app is open
    }, 5000);
    S.init(App);

    var activeId = Store.activeId();
    var active = Store.profiles().filter(function (p) { return p.id === activeId; })[0];
    App.reset(Store.profiles().length ? S.Profiles() : S.EditProfile(null));
    if (active) App.login(active);
    endBoot();
  }

  IPTV.App = App;
  start();
})();
