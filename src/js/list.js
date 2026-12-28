/* Long lists and poster grids. Only the entries near the screen exist, so 20,000 movies are as light as 20.
 * new IPTV.List({el, items, cols, w, h, render(item, i), horizontal, margin, onEdge(dir)})
 *   render returns an element that is focusable, or contains the focusable part first. An optional
 *   skip(item) marks headings between the entries: they are drawn, but never chosen.
 *   el._load() is called when the list stands still: pictures are not requested while rushing past.
 */
(function () {
  'use strict';
  var IPTV = window.IPTV, h = IPTV.util.h, Nav = IPTV.Nav;

  var SIDE = IPTV.rtl ? 'right' : 'left', AHEAD = IPTV.rtl ? 1 : -1;     // where a line starts, and how it moves on

  function List(o) {
    this.o = o; this.items = o.items; this.cols = o.cols || 1; this.w = o.w; this.h = o.h;
    this.size = o.horizontal ? o.w : o.h;
    this.margin = o.margin === undefined ? 0 : o.margin;
    this.last = 0; this.pos = 0; this.live = {}; this.timer = null;
    this.inner = h('div.list-in');
    o.el.innerHTML = '';
    o.el.setAttribute('data-scroll', '1');
    o.el._list = this;
    o.el.appendChild(this.inner);
    this.draw(); this.settle(0);
  }

  List.prototype = {
    rows: function () { return Math.ceil(this.items.length / this.cols); },
    view: function () { return this.viewSize || (this.viewSize = this.o.horizontal ? this.o.el.clientWidth : this.o.el.clientHeight) || 1080; },

    draw: function () {
      var from = Math.max(0, Math.floor(this.pos / this.size) - 2), to = Math.ceil((this.pos + this.view()) / this.size) + 2;
      var a = from * this.cols, b = Math.min(this.items.length, to * this.cols), k, frag = null;
      for (k in this.live) if (k < a || k >= b) { if (this.live[k] !== this.holding()) { this.inner.removeChild(this.live[k]); delete this.live[k]; } }
      for (var i = a; i < b; i++) {
        if (this.live[i]) continue;
        var el = this.o.render(this.items[i], i);
        el.classList.add('li'); el._i = i;
        if (this.o.horizontal) el.style[SIDE] = i * this.w + 'px';
        else { el.style.top = Math.floor(i / this.cols) * this.h + 'px'; if (this.cols > 1) el.style[SIDE] = (i % this.cols) * this.w + 'px'; }
        this.live[i] = el;
        (frag = frag || document.createDocumentFragment()).appendChild(el);
      }
      if (frag) this.inner.appendChild(frag);
    },
    holding: function () { var c = Nav.current; return c && this.inner.contains(c) ? item(c) : null; },

    settle: function (ms) {
      var self = this;
      clearTimeout(this.timer);
      this.timer = setTimeout(function () {
        for (var k in self.live) { var el = self.live[k]; if (el._load) { el._load(); el._load = null; } }
      }, ms);
    },

    scrollTo: function (pos, still) {
      var max = Math.max(0, this.rows() * this.size + (this.o.pad || 0) - this.view());
      pos = Math.max(0, Math.min(max, pos));
      if (pos === this.pos) return;
      this.pos = pos;
      if (still) this.inner.classList.add('still');
      this.inner.style.transform = 'translate3d(' + (this.o.horizontal ? AHEAD * pos + 'px,0' : '0,' + -pos + 'px') + ',0)';
      if (still) { void this.inner.offsetWidth; this.inner.classList.remove('still'); }
      this.draw(); this.settle(120);
    },
    /** Bring entry i on the screen, moving as little as possible. */
    reveal: function (i, still) {
      var top = Math.floor(i / this.cols) * this.size, v = this.view(), pos = this.pos;
      if (top - this.margin < pos) pos = top - this.margin;
      else if (top + this.size + this.margin > pos + v) pos = top + this.size + this.margin - v;
      this.scrollTo(pos, still);
    },
    heading: function (i) { return !!this.o.skip && this.o.skip(this.items[i]); },
    el: function (i) { var e = this.live[i]; return e ? (e.classList.contains('focusable') ? e : e.querySelector('.focusable')) : null; },
    focus: function (i, still) {
      if (!this.items.length) return false;
      i = Math.max(0, Math.min(this.items.length - 1, i));
      if (this.heading(i)) { i += i < this.last && i ? -1 : 1; if (i >= this.items.length) return false; }     // every heading has entries below it
      this.reveal(i, still); this.last = i;
      Nav.focus(this.el(i));
      return true;
    },
    indexOf: function (el) { var x = item(el); return x ? x._i : -1; },
    /** Returns true when the key was used up here. */
    move: function (dir) {
      var i = this.indexOf(Nav.current), n = this.items.length, c = this.cols;
      if (i < 0) return false;
      var back = this.o.horizontal ? 'left' : 'up', fwd = this.o.horizontal ? 'right' : 'down';
      if (dir === back && i >= c && !(i === 1 && this.heading(0))) return this.focus(i - c);
      if (dir === fwd) {
        if (i + c < n) return this.focus(i + c);
        if (Math.floor(i / c) < Math.floor((n - 1) / c)) return this.focus(n - 1);   // shorter last row
      }
      if (c > 1 && dir === 'left' && i % c) return this.focus(i - 1);
      if (c > 1 && dir === 'right' && i % c < c - 1 && i + 1 < n) return this.focus(i + 1);
      return this.o.onEdge ? !!this.o.onEdge(dir) : false;
    },
    page: function (step) {
      var i = this.indexOf(Nav.current);
      if (i < 0) return false;
      return this.focus(i + step * this.cols * Math.max(1, Math.floor(this.view() / this.size)));
    },
    wheel: function (step) { this.scrollTo(this.pos + step * this.size); },
    /** Draw everything again, for example after the watch history changed. */
    redraw: function () {
      var at = this.holding() ? this.indexOf(Nav.current) : -1;
      this.inner.innerHTML = ''; this.live = {}; this.draw(); this.settle(0);
      if (at >= 0) this.focus(at, true);
    }
  };

  function item(el) { return el && el.closest ? el.closest('.li') : null; }
  List.of = function (el) { var s = el && el.closest ? el.closest('[data-scroll]') : null; return (s && s._list) || null; };
  IPTV.List = List;
})();
