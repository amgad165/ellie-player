/* App shell: screen stack, key dispatch, dialogs, login flow. */
(function () {
  'use strict';
  var IPTV = window.IPTV, u = IPTV.util, h = u.h, Store = IPTV.Store, Nav = IPTV.Nav, Player = IPTV.Player, S = IPTV.Screens;
  var KEY = IPTV.KEY;
  var screensEl = document.getElementById('screens');
  var dialogEl = document.getElementById('dialog');

  var stack = [];
  var dialogState = null;   // {prevRoot, prevFocus}

  var App = {
    profile: null,
    source: null,
    account: null,

    push: function (scr) {
      var top = stack[stack.length - 1];
      if (top) { top.focusMemo = Nav.current; top.el.classList.remove('active'); }
      stack.push(scr);
      screensEl.appendChild(scr.el);
      show(scr, true);
    },

    back: function () {
      if (stack.length <= 1) { App.confirmExit(); return; }
      var top = stack.pop();
      if (top.el.parentNode) top.el.parentNode.removeChild(top.el);
      show(stack[stack.length - 1], false);
    },

    /** Top menu: open a section directly above Home, so BACK always returns to Home. */
    go: function (tab) {
      while (stack.length > 1) {
        var t = stack.pop();
        if (t.el.parentNode) t.el.parentNode.removeChild(t.el);
      }
      if (tab === 'home') { show(stack[0], false); return; }
      var home = stack[0], memo = home.el.contains(Nav.current) && !Nav.current.classList.contains('nav-item') ? Nav.current : null;
      App.push(tab === 'search' ? S.Search() : tab === 'settings' ? S.Settings() : tab === 'pc' ? S.MyPc() : S.Browse(tab));
      home.focusMemo = memo;
    },

    /** Replace the whole stack with one screen. */
    reset: function (scr) {
      if (dialogState) closeDialog();
      stack.forEach(function (s) { if (s.el.parentNode) s.el.parentNode.removeChild(s.el); });
      stack = [];
      Nav.memory = {};
      App.push(scr);
    },

    login: function (profile, isNew) {
      var src = IPTV.createSource(profile);
      u.withLoader('Connecting…', src.login()).then(function (account) {
        if (isNew) profile = Store.saveProfile(profile);
        Store.setActive(profile.id);
        App.profile = profile; App.source = src; App.account = account;
        App.reset(S.Home());
        if (profile.type === 'pc') App.go('pc');
      }, function (e) {
        App.dialog({ title: 'Could not connect', text: u.errText(e), buttons: [
          { label: 'Try again', action: function () { App.login(profile, isNew); } }, { label: 'Close' }] });
      });
    },

    logout: function () {
      Store.setActive(null);
      App.profile = App.source = App.account = null;
      App.reset(S.Profiles());
    },

    reloadSource: function () { if (App.profile) App.source = IPTV.createSource(App.profile); },

    /** Modal dialog with buttons [{label, action}]. */
    dialog: function (opts) {
      if (dialogState) closeDialog();
      dialogState = { prevRoot: Nav.root, prevFocus: Nav.current };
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
      App.dialog({ title: 'Exit ' + IPTV.config.name + '?', buttons: [
        { label: 'Exit', action: exitApp },
        { label: 'Cancel' }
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

    if (Player.isOpen()) { if (Player.onKey(code)) e.preventDefault(); return; }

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
      if (code === KEY.BACK || code === KEY.ESC || code === 8) { closeDialog(); e.preventDefault(); return; }
    } else {
      var top = stack[stack.length - 1];
      if (top && top.onKey && top.onKey(code)) { e.preventDefault(); return; }
      if (code === KEY.BACK || code === KEY.ESC || code === 8) {
        e.preventDefault();
        if (!(top && top.onBack && top.onBack())) App.back();
        return;
      }
    }

    switch (code) {
      case KEY.LEFT: Nav.move('left'); break;
      case KEY.RIGHT: Nav.move('right'); break;
      case KEY.UP: Nav.move('up'); break;
      case KEY.DOWN: Nav.move('down'); break;
      case KEY.ENTER: Nav.select(); break;
      default: return;
    }
    e.preventDefault();
  }

  function isLoading() { return !document.getElementById('loader').classList.contains('hidden'); }

  /* Magic Remote wheel scrolls the list under the pointer. */
  function onWheel(e) {
    var sc = e.target.closest && e.target.closest('[data-scroll]');
    if (sc) sc.scrollTop += e.deltaY > 0 ? 200 : -200;
  }

  /* Magic Remote pointer: hovering focuses, clicking selects. */
  function onPointer(e) {
    var el = e.target.closest && e.target.closest('.focusable');
    if (!el || !Nav.root || !Nav.root.contains(el)) return;
    if (e.type === 'mouseover') Nav.focus(el);
    else if (e.type === 'click') { Nav.focus(el); Nav.select(); }
  }

  /* Fit the 1920x1080 stage into the window: 1280x720 on Full HD TVs, any size in a desktop browser. */
  function fit() {
    var s = Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
    document.getElementById('stage').style.transform = s === 1 ? '' : 'scale(' + s + ')';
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
    }, 5000);
    S.init(App);

    var activeId = Store.activeId();
    var active = Store.profiles().filter(function (p) { return p.id === activeId; })[0];
    App.reset(Store.profiles().length ? S.Profiles() : S.EditProfile(null));
    if (active) App.login(active);
  }

  IPTV.App = App;
  start();
})();
