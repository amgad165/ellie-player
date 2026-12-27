/* Small helpers shared by every module. Written for Chromium 53+ (webOS 4.x):
   no async/await, no object spread, no optional chaining, no Promise.finally. */
(function () {
  'use strict';
  var IPTV = window.IPTV = window.IPTV || {};

  /** h('div.cls', {attr}, [children]) -> HTMLElement */
  function h(sel, attrs, children) {
    var parts = sel.split('.');
    var el = document.createElement(parts[0] || 'div');
    if (parts.length > 1) el.className = parts.slice(1).join(' ');
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v === undefined || v === null || v === false) return;
        if (k === 'text') el.textContent = v;
        else if (k === 'style' && typeof v === 'object') Object.keys(v).forEach(function (s) { el.style[s] = v[s]; });
        else if (k === 'onSelect') el._onSelect = v;
        else if (k === 'onFocus') el._onFocus = v;
        else if (k === 'focusable') { if (v) el.classList.add('focusable'); }
        else el.setAttribute(k, v);
      });
    }
    if (children) {
      (Array.isArray(children) ? children : [children]).forEach(function (c) {
        if (c === null || c === undefined || c === false) return;
        el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
      });
    }
    return el;
  }

  function pad2(n) { return n < 10 ? '0' + n : '' + n; }

  function fmtTime(sec) {
    if (!isFinite(sec) || sec < 0) sec = 0;
    sec = Math.floor(sec);
    var hh = Math.floor(sec / 3600), mm = Math.floor((sec % 3600) / 60), ss = sec % 60;
    return (hh ? hh + ':' + pad2(mm) : mm) + ':' + pad2(ss);
  }

  function fmtClock(d) { return pad2(d.getHours()) + ':' + pad2(d.getMinutes()); }

  function fmtDate(d) {
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  /** Safely set a CSS background image (posters/logos come from untrusted servers). */
  function bgImage(el, url) {
    if (!url || typeof url !== 'string' || !/^https?:\/\//i.test(url)) return;
    el.style.backgroundImage = 'url("' + url.replace(/["\\\n\r]/g, '') + '")';
  }

  /** Show url as the background of el once it has really loaded; until then (or if it fails) el keeps its ".fallback" child. */
  function picture(el, url) {
    if (!url || typeof url !== 'string' || !/^https?:\/\//i.test(url)) return;
    var i = new Image(), pic = document.createElement('div');
    pic.className = 'pic';
    i.onload = function () {
      el.style.backgroundColor = ''; bgImage(pic, url);
      el.insertBefore(pic, el.firstChild);
      void pic.offsetWidth;               // start the fade from the beginning
      el.classList.add('has-img');
    };
    i.src = url;
  }

  /* Line icons drawn as SVG: emoji look different (or are missing) on older TVs. */
  var ICONS = {
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
    settings: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    star: '<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    clock: '<circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/>',
    space: '<path d="M4 10v5h16v-5"/>',
    erase: '<path d="M9 6h11v12H9l-5-6z"/><path d="M12 10l4 4M16 10l-4 4"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    rewind: '<path d="M4 5v5h5"/><path d="M4.6 10a8 8 0 1 1-.4 4.5"/>',
    list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
    back10: '<path d="M4 4.5v4.5h4.5"/><path d="M4.8 9a8 8 0 1 1-.7 4"/><text x="12.3" y="15.6" font-size="7.5" font-weight="700" text-anchor="middle" fill="currentColor" stroke="none">10</text>',
    fwd10: '<path d="M20 4.5v4.5h-4.5"/><path d="M19.2 9a8 8 0 1 0 .7 4"/><text x="11.7" y="15.6" font-size="7.5" font-weight="700" text-anchor="middle" fill="currentColor" stroke="none">10</text>',
    play: '<path d="M7 4.5v15l12-7.5z"/>',
    pause: '<path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/>',
    prev: '<path d="M18 5v14L8 12zM5.5 5H8v14H5.5z"/>',
    next: '<path d="M6 5v14l10-7zM16 5h2.5v14H16z"/>'
  };
  var SOLID = { play: 1, pause: 1, prev: 1, next: 1 };
  function icon(name, size, filled) {
    var solid = SOLID[name], box = document.createElement('div');
    box.innerHTML = '<svg class="icon" width="' + (size || 32) + '" height="' + (size || 32) + '" viewBox="0 0 24 24" fill="' +
      (solid || filled ? 'currentColor' : 'none') + '" stroke="' + (solid ? 'none' : 'currentColor') +
      '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICONS[name] + '</svg>';
    return box.firstChild;
  }

  /* Titles and channels without a picture get a calm colour and their name or initials. */
  var COLORS = ['#22485c', '#6a3a26', '#3b3f6b', '#2f5a3c', '#6b5320', '#5c2f4e', '#1e4e8c', '#7b2d2d'];
  function colorFor(name) {
    var n = 0, s = String(name || '');
    for (var i = 0; i < s.length; i++) n = (n * 31 + s.charCodeAt(i)) >>> 0;
    return COLORS[n % COLORS.length];
  }
  function initials(name) {
    var w = String(name || '').replace(/\[[^\]]*\]|\([^)]*\)|\|[^|]*\|/g, ' ').match(/[^\s\-|:._,#*]+/g) || ['?'];
    return (w[0].charAt(0) + (w[1] ? w[1].charAt(0) : '')).toUpperCase();
  }
  function channelLogo(item, lazy) {
    var el = h('div.chlogo', { style: { backgroundColor: colorFor(item.name) } }, [h('span.fallback', { text: initials(item.name) })]);
    if (lazy) el._load = function () { picture(el, item.img); }; else picture(el, item.img);
    return el;
  }

  /** "01:52:00" -> "1 h 52 min"; anything else is shown as the provider sent it. */
  function fmtLength(s) {
    var m = /^(\d+):(\d\d):(\d\d)$/.exec(String(s || ''));
    if (!m) return s ? String(s) : '';
    var hh = Number(m[1]), mm = Number(m[2]) + (Number(m[3]) >= 30 ? 1 : 0);
    if (mm === 60) { hh++; mm = 0; }
    if (!hh && !mm) return '';
    return (hh ? hh + ' h' : '') + (hh && mm ? ' ' : '') + (mm ? mm + ' min' : '');
  }

  /** Programme list -> {now, next}. "now" is null when the guide starts in the future. */
  function splitEpg(list) {
    var t = Date.now(), now = null, next = [];
    (list || []).forEach(function (e) {
      if (e.start <= t && e.end > t) { if (!now) now = e; }
      else if (e.start > t) next.push(e);
    });
    return { now: now, next: next, pct: now ? Math.round((t - now.start) / (now.end - now.start) * 100) : 0 };
  }

  /** base64 -> UTF-8 string (Xtream EPG titles are base64 encoded). */
  function b64(s) {
    try { return decodeURIComponent(escape(atob(s))); } catch (e) { return s || ''; }
  }

  var toastTimer = null;
  function toast(msg, ms) {
    var el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.add('hidden'); }, ms || 3000);
  }

  var loaderCount = 0;
  function showLoader(text) {
    loaderCount++;
    document.getElementById('loader-text').textContent = text || 'Loading…';
    document.getElementById('loader').classList.remove('hidden');
  }
  function hideLoader() {
    loaderCount = Math.max(0, loaderCount - 1);
    if (!loaderCount) document.getElementById('loader').classList.add('hidden');
  }
  /** Run a promise with the full-screen loader shown; always hides it afterwards. */
  function withLoader(text, promise) {
    showLoader(text);
    return promise.then(function (v) { hideLoader(); return v; },
      function (e) { hideLoader(); throw e; });
  }

  function errText(e) {
    if (!e) return 'Unknown error';
    return e.userMessage || e.message || String(e);
  }

  IPTV.util = {
    h: h, fmtTime: fmtTime, fmtClock: fmtClock, fmtDate: fmtDate, fmtLength: fmtLength, bgImage: bgImage, picture: picture,
    icon: icon, colorFor: colorFor, channelLogo: channelLogo, splitEpg: splitEpg, b64: b64,
    toast: toast, showLoader: showLoader, hideLoader: hideLoader, withLoader: withLoader, errText: errText
  };
})();
