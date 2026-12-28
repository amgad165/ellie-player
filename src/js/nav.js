/* Remote-control focus handling ("spatial navigation").
 * Any element with class "focusable" inside the active screen can receive focus.
 * Arrow keys move to the nearest focusable element in that direction.
 * Containers marked data-group remember their last focused child, so moving
 * back into a list returns to where you were. */
(function () {
  'use strict';
  var IPTV = window.IPTV;

  var Nav = {
    root: null,
    current: null,
    memory: {},     // group name -> element

    setRoot: function (root) { this.root = root; },

    /** byPointer: the mouse is already there, so the list must not move away under it. */
    focus: function (el, byPointer) {
      // Ignore elements of a screen that was closed while its data was still loading.
      if (!el || (this.root && !this.root.contains(el))) return;
      if (this.current && this.current !== el) {
        this.current.classList.remove('focused');
        if (this.current.tagName === 'INPUT') this.current.blur();
      }
      var side = this.sideMenu();
      if (side) {
        if (side.contains(el)) { if (this.current && !side.contains(this.current)) { this.from = this.current; this.fromList = IPTV.List.of(this.current); } }
        side.classList.toggle('open', side.contains(el));
      }
      this.current = el; this.byPointer = !!byPointer;
      el.classList.add('focused');
      var g = groupOf(el);
      if (g) this.memory[g.getAttribute('data-group')] = el;
      var list = IPTV.List.of(el), at = list ? list.indexOf(el) : -1;
      if (at >= 0) { list.last = at; if (!byPointer) list.reveal(at); }
      else if (!byPointer) scrollIntoView(el);
      if (el._onFocus) el._onFocus(el);
    },

    /** Focus the first focusable in root (or in a given container); the top menu only if there is nothing else. */
    focusFirst: function (container) {
      var box = container || this.root;
      var el = box.querySelector('.focusable:not(.nav-item)') || box.querySelector('.focusable');
      if (el) this.focus(el);
      return el;
    },

    /** Classic layout: the menu is at the side, reached with LEFT from the first column. */
    sideMenu: function () { return this.root && IPTV.look.layout === 'classic' ? this.root.querySelector('.nav.side') : null; },
    leaveMenu: function () {
      var l = this.fromList;
      if (l && this.root.contains(l.o.el) && l.o.el._list === l && l.items.length) return l.focus(l.last);
      if (this.from && this.root.contains(this.from) && this.from.offsetParent !== null) { this.focus(this.from); return true; }
      var el = this.root.querySelector('.focusable:not(.nav-item)');
      if (el) this.focus(el);
      return true;
    },

    candidates: function () {
      if (!this.root) return [];
      return Array.prototype.filter.call(this.root.querySelectorAll('.focusable'), function (el) {
        return el.offsetParent !== null;
      });
    },

    /** dir: up, down, left = towards the start of a line, right = towards its end. In Arabic the start is on the right. */
    move: function (dir) {
      var cur = this.current;
      if (!cur || !document.body.contains(cur) || cur.offsetParent === null) { this.focusFirst(); return true; }
      var side = this.sideMenu(), start = dir === 'left';
      if (side && side.contains(cur)) {
        if (dir === 'right') return this.leaveMenu();
        var all = side.querySelectorAll('.focusable'), next = all[Array.prototype.indexOf.call(all, cur) + (dir === 'up' ? -1 : 1)];
        if (dir !== 'left' && next) this.focus(next);
        return true;
      }
      var mine = IPTV.List.of(cur);
      if (mine && mine.move(dir)) return true;
      if (IPTV.rtl) dir = dir === 'left' ? 'right' : dir === 'right' ? 'left' : dir;     // from here on real sides of the screen
      var r = cur.getBoundingClientRect();
      var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      var best = null, bestScore = Infinity;
      var myGroup = groupOf(cur), myScroller = scrollerOf(cur);
      var rowOnly = (dir === 'left' || dir === 'right') && myGroup && myGroup.hasAttribute('data-row');
      this.candidates().forEach(function (el) {
        if (el === cur || (side && side.contains(el)) || (rowOnly && groupOf(el) !== myGroup)) return;
        if ((dir === 'left' || dir === 'right') && el.closest('.nav') && !cur.closest('.nav')) return;     // the menu is reached with UP, never sideways
        var b = el.getBoundingClientRect();
        var sc = scrollerOf(el);
        if (sc && sc !== myScroller) {   // scrolled out of view in another list
          var s = sc.getBoundingClientRect();
          if (b.bottom <= s.top || b.top >= s.bottom) return;
        }
        var ex = b.left + b.width / 2, ey = b.top + b.height / 2;
        var primary, secondary;
        if (dir === 'left') { if (b.right > r.left + 2) return; primary = r.left - b.right; secondary = Math.abs(ey - cy); }
        else if (dir === 'right') { if (b.left < r.right - 2) return; primary = b.left - r.right; secondary = Math.abs(ey - cy); }
        else if (dir === 'up') { if (b.bottom > r.top + 2) return; primary = r.top - b.bottom; secondary = overlapX(r, b) ? 0 : Math.abs(ex - cx); }
        else { if (b.top < r.bottom - 2) return; primary = b.top - r.bottom; secondary = overlapX(r, b) ? 0 : Math.abs(ex - cx); }
        var score = primary + secondary * 3;
        if (score < bestScore) { bestScore = score; best = el; }
      });
      if (!best) {
        if (!side || !start) return false;
        this.focus(side._entry || side.querySelector('.focusable'));
        return true;
      }
      // Entering a different group: go back to the element we last used there.
      var gFrom = groupOf(cur), gTo = groupOf(best);
      if (gTo && gTo !== gFrom) {
        var list = IPTV.List.of(best);
        if (list && list.o.el === gTo) return list.focus(list.last);
        // The top menu is always entered on the current section.
        var remembered = gTo._entry || this.memory[gTo.getAttribute('data-group')];
        if (remembered && gTo.contains(remembered) && remembered.offsetParent !== null) best = remembered;
      }
      this.focus(best);
      return true;
    },

    select: function () {
      var el = this.current;
      if (!el) return;
      if (el.tagName === 'INPUT') { el.focus(); return; }   // opens the TV on-screen keyboard
      if (el._onSelect) el._onSelect(el);
    }
  };

  function overlapX(a, b) { return b.left < a.right && b.right > a.left; }

  function groupOf(el) { return el.closest ? el.closest('[data-group]') : null; }

  function scrollerOf(el) { return el.closest ? el.closest('[data-scroll]') : null; }

  /** Scroll the nearest overflow:hidden scroller so el is visible (we scroll by hand; no scrollbars on TV). */
  function scrollIntoView(el) {
    var sc = el.parentElement;
    while (sc && sc !== document.body && !sc.hasAttribute('data-scroll')) sc = sc.parentElement;
    if (!sc || sc === document.body) return;
    var er = el.getBoundingClientRect(), sr = sc.getBoundingClientRect();
    var scale = sr.height / sc.clientHeight || 1;   // the stage may be scaled
    var margin = 40;
    if (er.top < sr.top + margin) sc.scrollTop -= (sr.top + margin - er.top) / scale;
    else if (er.bottom > sr.bottom - margin) sc.scrollTop += (er.bottom - sr.bottom + margin) / scale;
  }

  IPTV.Nav = Nav;
})();
