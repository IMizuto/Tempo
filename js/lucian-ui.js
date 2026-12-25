/* Tempo Lucian Interactive Helpers (MIT License (c) 2026 Seokwoooo — adapted for Tempo Native)
 * Pure Vanilla JS, 0 external deps, 0 idle rAF loops.
 */
(function (global) {
  'use strict';

  var TOAST_ICON = {
    ok: '<svg viewBox="0 0 18 18" aria-hidden="true"><path d="M4 9.4l3.2 3.2L14 5.6"/></svg>',
    err: '<svg viewBox="0 0 18 18" aria-hidden="true"><path d="M9 5v5M9 13h.01"/></svg>',
    info: '<svg viewBox="0 0 18 18" aria-hidden="true"><circle cx="9" cy="9" r="6.5"/><path d="M9 8v4M9 5.8h.01"/></svg>',
  };

  var toastState = {
    list: [],
    open: false,
    rafId: 0,
    lastTs: 0,
    seq: 0,
    bound: false,
  };

  function getToastZone() {
    var zone = document.getElementById('toast-container');
    if (!zone) return null;
    if (!toastState.bound) {
      toastState.bound = true;
      zone.classList.add('ux', 'u070-zone');
      zone.addEventListener('pointerenter', function (e) {
        if (e.pointerType === 'mouse' && toastState.list.length > 1) setToastOpen(true);
      });
      zone.addEventListener('pointerleave', function (e) {
        if (e.pointerType === 'mouse' && !zone.contains(document.activeElement)) setToastOpen(false);
      });
      zone.addEventListener('click', function (e) {
        if (e.target.closest('button')) return;
        if (toastState.list.length > 1) setToastOpen(!toastState.open);
      });
    }
    return zone;
  }

  function layoutToasts() {
    var list = toastState.list;
    var acc = 0;
    for (var i = 0; i < list.length; i++) {
      var t = list[i];
      var node = t.el;
      var hiddenBack = !toastState.open && i > 0;
      node.classList.toggle('back', hiddenBack);
      if (toastState.open) {
        node.style.setProperty('--y', acc + 'px');
        node.style.setProperty('--s', '1');
        node.style.setProperty('--o', '1');
        acc += (node.offsetHeight || 54) + 8;
      } else {
        node.style.setProperty('--y', (Math.min(i, 2) * 10) + 'px');
        node.style.setProperty('--s', (1 - Math.min(i, 2) * 0.055).toFixed(3));
        node.style.setProperty('--o', i > 2 ? '0' : '1');
      }
      node.style.zIndex = String(50 - i);
      if (hiddenBack) node.setAttribute('inert', '');
      else node.removeAttribute('inert');
    }
  }

  function setToastOpen(v) {
    if (toastState.open === v) return;
    toastState.open = v;
    layoutToasts();
  }

  function removeToast(t, dir) {
    var idx = toastState.list.indexOf(t);
    if (idx < 0) return;
    toastState.list.splice(idx, 1);
    t.el.classList.add('leave');
    if (dir) {
      t.el.style.setProperty('--dir', String(dir));
      t.el.classList.add('side');
    }
    setTimeout(function () {
      if (t.el.parentNode) t.el.remove();
    }, 340);
    if (toastState.list.length <= 1) toastState.open = false;
    layoutToasts();
    if (!toastState.list.length && toastState.rafId) {
      cancelAnimationFrame(toastState.rafId);
      toastState.rafId = 0;
    }
  }

  function toastTick(now) {
    if (!toastState.list.length) {
      toastState.rafId = 0;
      return;
    }
    var dt = Math.min(64, Math.max(0, now - toastState.lastTs));
    toastState.lastTs = now;
    if (!toastState.open) {
      var head = toastState.list[0];
      if (head && head.left !== Infinity && !head.dragging) {
        head.left -= dt;
        var ratio = Math.max(0, head.left / head.dur);
        head.el.style.setProperty('--left', ratio.toFixed(3));
        if (head.left <= 0) removeToast(head, 0);
      }
    }
    if (toastState.list.length) {
      toastState.rafId = requestAnimationFrame(toastTick);
    } else {
      toastState.rafId = 0;
    }
  }

  /**
   * Push a stacking toast (#070).
   * @param {string} msg Main message text
   * @param {boolean|string} kindOrIsError true/'err' | 'ok' | 'info'
   * @param {object} [opts] { sub, actionLabel, onAction, duration }
   */
  function pushToast(msg, kindOrIsError, opts) {
    var zone = getToastZone();
    if (!zone) return null;
    var options = opts || {};
    var kind = kindOrIsError === true || kindOrIsError === 'err'
      ? 'err'
      : (kindOrIsError === 'info' ? 'info' : 'ok');
    var color = kind === 'err'
      ? 'var(--ux-danger)'
      : (kind === 'info' ? 'var(--tint-amber)' : 'var(--ux-mint)');
    var dur = Number(options.duration) > 0 ? Number(options.duration) : (kind === 'err' ? 4200 : 3200);

    var node = document.createElement('div');
    node.className = 'u070-t enter' + (kind === 'err' ? ' is-error' : '');
    node.style.setProperty('--c', color);
    node.setAttribute('role', kind === 'err' ? 'alert' : 'status');

    var ic = document.createElement('span');
    ic.className = 'u070-ic';
    ic.setAttribute('aria-hidden', 'true');
    ic.innerHTML = TOAST_ICON[kind];

    var tx = document.createElement('span');
    tx.className = 'u070-tx';
    var titleEl = document.createElement('b');
    titleEl.textContent = String(msg || '');
    tx.appendChild(titleEl);
    if (options.sub) {
      var subEl = document.createElement('small');
      subEl.textContent = String(options.sub);
      tx.appendChild(subEl);
    }

    node.appendChild(ic);
    node.appendChild(tx);

    var actBtn = null;
    if (options.actionLabel && typeof options.onAction === 'function') {
      actBtn = document.createElement('button');
      actBtn.type = 'button';
      actBtn.className = 'u070-act';
      actBtn.textContent = String(options.actionLabel);
      node.appendChild(actBtn);
    }

    var closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'u070-x';
    closeBtn.setAttribute('aria-label', 'Đóng thông báo');
    closeBtn.innerHTML = '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M3.5 3.5l7 7M10.5 3.5l-7 7"/></svg>';
    node.appendChild(closeBtn);

    var bar = document.createElement('span');
    bar.className = 'u070-bar';
    bar.setAttribute('aria-hidden', 'true');
    node.appendChild(bar);

    var t = { el: node, left: dur, dur: dur, id: ++toastState.seq, kind: kind, dragging: false };

    // Keep max 4 queued DOM nodes so memory stays tiny
    while (toastState.list.length >= 4) {
      var oldest = toastState.list.pop();
      if (oldest && oldest.el.parentNode) oldest.el.remove();
    }

    zone.appendChild(node);
    toastState.list.unshift(t);
    void node.offsetWidth;
    node.classList.remove('enter');
    layoutToasts();

    closeBtn.addEventListener('click', function () {
      removeToast(t, 0);
    });
    if (actBtn) {
      actBtn.addEventListener('click', function () {
        removeToast(t, 0);
        options.onAction();
      });
    }

    var sx = 0;
    var dx = 0;
    node.addEventListener('pointerdown', function (e) {
      if (e.target.closest('button')) return;
      t.dragging = true;
      sx = e.clientX;
      dx = 0;
      if (node.setPointerCapture) {
        try { node.setPointerCapture(e.pointerId); } catch (_) {}
      }
      node.classList.add('drag');
    });
    node.addEventListener('pointermove', function (e) {
      if (!t.dragging) return;
      dx = e.clientX - sx;
      node.style.setProperty('--dx', dx + 'px');
      node.style.setProperty('--o', String(Math.max(0.25, 1 - Math.abs(dx) / 240)));
    });
    function endDrag() {
      if (!t.dragging) return;
      t.dragging = false;
      node.classList.remove('drag');
      if (Math.abs(dx) > 78) {
        removeToast(t, dx > 0 ? 1 : -1);
      } else {
        node.style.setProperty('--dx', '0px');
        layoutToasts();
      }
    }
    node.addEventListener('pointerup', endDrag);
    node.addEventListener('pointercancel', endDrag);

    if (!toastState.rafId) {
      toastState.lastTs = performance.now();
      toastState.rafId = requestAnimationFrame(toastTick);
    }
    return t;
  }

  function syncThemeToggle(theme) {
    var btn = document.getElementById('btn-theme-toggle');
    if (!btn) return;
    btn.setAttribute('aria-checked', theme === 'dark' ? 'true' : 'false');
  }

  function isReducedMotion() {
    return !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  /**
   * Bind #460 Gooey FAB speed dial.
   * Enables SVG filter ONLY while menu is open; resets filter to "none" after closing.
   */
  function bindGooeyFab(rootEl, onAction) {
    if (!rootEl || rootEl.dataset.u460Bound === '1') return null;
    rootEl.dataset.u460Bound = '1';
    var fab = rootEl.querySelector('.u460-fab');
    var goo = rootEl.querySelector('.u460-goo');
    var scrim = rootEl.querySelector('.u460-scrim');
    var appShell = document.querySelector('.app-shell');
    if (scrim && appShell && scrim.parentNode !== appShell) {
      // Mount inside .app-shell (same stacking context as .bottom-dock-wrap z-index:20)
      // so z-index:19 scrim covers the full viewport BELOW the dock & all 4 FAB buttons.
      var dockWrap = rootEl.closest('.bottom-dock-wrap');
      if (dockWrap && dockWrap.parentNode === appShell) appShell.insertBefore(scrim, dockWrap);
      else appShell.appendChild(scrim);
    }
    var blobs = [].slice.call(rootEl.querySelectorAll('.u460-bb:not(.is-fab)'));
    var acts = [].slice.call(rootEl.querySelectorAll('.u460-a'));
    if (!fab || !goo || !acts.length) return null;

    var open = false;
    var gooTimer = 0;

    // Straight vertical stack angled gently inward so all 4 labels remain crisp inside 390px
    var POS = [
      { x: 0, y: -74 },
      { x: 0, y: -132 },
      { x: 0, y: -190 },
      { x: 0, y: -248 },
    ];
    acts.forEach(function (btn, i) {
      var p = POS[i] || { x: 0, y: -74 * (i + 1) };
      btn.dataset.x = p.x + 'px';
      btn.dataset.y = p.y + 'px';
      btn.tabIndex = -1;
    });

    function setGooFilter(active) {
      clearTimeout(gooTimer);
      if (active) {
        goo.style.filter = 'url(#tempo-goo)';
      } else {
        var wait = isReducedMotion() ? 0 : 480;
        gooTimer = setTimeout(function () {
          if (!open) goo.style.filter = 'none';
        }, wait);
      }
    }

    function setOpen(next, focusFab) {
      if (open === next) return;
      open = next;
      setGooFilter(next);
      rootEl.classList.toggle('is-open', next);
      if (scrim) scrim.classList.toggle('is-open', next);
      fab.setAttribute('aria-expanded', next ? 'true' : 'false');
      blobs.forEach(function (b, i) {
        b.style.setProperty('--u460-tx', next && acts[i] ? acts[i].dataset.x : '0px');
        b.style.setProperty('--u460-ty', next && acts[i] ? acts[i].dataset.y : '0px');
      });
      acts.forEach(function (btn) {
        btn.style.setProperty('--u460-tx', next ? btn.dataset.x : '0px');
        btn.style.setProperty('--u460-ty', next ? btn.dataset.y : '0px');
        btn.tabIndex = next ? 0 : -1;
      });
      if (!next && focusFab && fab.focus) fab.focus({ preventScroll: true });
    }

    fab.addEventListener('click', function (e) {
      e.stopPropagation();
      setOpen(!open, false);
    });
    if (scrim) {
      scrim.addEventListener('click', function () {
        setOpen(false, false);
      });
    }
    acts.forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        if (!open) return;
        var actName = btn.getAttribute('data-fab-action') || '';
        setOpen(false, false);
        setTimeout(function () {
          if (typeof onAction === 'function') onAction(actName);
        }, isReducedMotion() ? 0 : 90);
      });
    });
    document.addEventListener('pointerdown', function (e) {
      if (!open) return;
      if (rootEl.contains(e.target)) return;
      if (scrim && e.target === scrim) return;
      setOpen(false, false);
    });
    document.addEventListener('keydown', function (e) {
      if (!open) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false, true);
      }
    });
    return { close: function () { setOpen(false, false); } };
  }

  /**
   * Play #438 Loading -> Check animation around a button action without losing DOM state.
   */
  function playBtnDone(btn, workFn, opts) {
    if (!btn || btn.dataset.u438Lock === '1') {
      if (typeof workFn === 'function') {
        try { workFn(); } catch (_) {}
      }
      return;
    }
    var options = opts || {};
    var rm = isReducedMotion();
    btn.dataset.u438Lock = '1';
    btn.classList.add('u438-b');

    if (!btn.querySelector('.u438-l')) {
      var wrap = document.createElement('span');
      wrap.className = 'u438-l';
      while (btn.firstChild) wrap.appendChild(btn.firstChild);
      btn.appendChild(wrap);
      var sp = document.createElement('i');
      sp.className = 'u438-sp';
      sp.setAttribute('aria-hidden', 'true');
      btn.appendChild(sp);
      var ck = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      ck.setAttribute('class', 'u438-ck');
      ck.setAttribute('viewBox', '0 0 24 24');
      ck.setAttribute('aria-hidden', 'true');
      var path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', 'm5.5 12.5 4.5 4.5 8.5-9.5');
      ck.appendChild(path);
      btn.appendChild(ck);
    }

    btn.setAttribute('data-s', 'busy');
    btn.setAttribute('aria-busy', 'true');

    var okDelay = rm ? 40 : 180;
    var finishDelay = rm ? 120 : (Number(options.holdOkMs) || 380);

    setTimeout(function () {
      var failed = false;
      try {
        if (typeof options.validate === 'function' && options.validate() === false) {
          failed = true;
        }
      } catch (err) {
        failed = true;
        if (typeof options.onError === 'function') options.onError(err);
      }
      if (failed) {
        btn.setAttribute('data-s', 'idle');
        btn.removeAttribute('aria-busy');
        btn.dataset.u438Lock = '0';
        return;
      }
      btn.setAttribute('data-s', 'ok');
      btn.removeAttribute('aria-busy');
      setTimeout(function () {
        btn.dataset.u438Lock = '0';
        if (typeof workFn === 'function') {
          try {
            workFn();
          } catch (err) {
            btn.setAttribute('data-s', 'idle');
            if (typeof options.onError === 'function') options.onError(err);
          }
        }
      }, finishDelay);
    }, okDelay);
  }

  /**
   * Bind #003 Hold-to-delete button (0.85s hold, cancels on release/leave/cancel).
   */
  function bindHoldDelete(btn, onComplete, opts) {
    if (!btn || btn.dataset.u003Bound === '1') return;
    btn.dataset.u003Bound = '1';
    var options = opts || {};
    var holdMs = Number(options.holdMs) || 850;
    var label = btn.textContent || 'Giữ để xóa';

    btn.classList.add('u003-btn');
    btn.textContent = '';
    var labBase = document.createElement('span');
    labBase.className = 'u003-lab';
    labBase.textContent = label;
    var labFill = document.createElement('span');
    labFill.className = 'u003-lab u003-fill';
    labFill.setAttribute('aria-hidden', 'true');
    labFill.textContent = label;
    btn.appendChild(labBase);
    btn.appendChild(labFill);

    var p = 0;
    var raf = 0;
    var last = 0;
    var holding = false;
    var done = false;

    function setP(v) {
      p = v;
      btn.style.setProperty('--p', v.toFixed(4));
    }

    function tick(now) {
      if (!btn.isConnected) { raf = 0; return; }
      var dt = Math.min(80, Math.max(0, now - (last || now)));
      last = now;
      if (holding) setP(Math.min(1, p + dt / holdMs));
      else setP(Math.max(0, p - dt / (holdMs / 2.6)));
      if (p >= 1 && holding) {
        holding = false;
        done = true;
        raf = 0;
        btn.classList.remove('is-holding');
        if (typeof onComplete === 'function') onComplete();
        return;
      }
      if (holding || p > 0) {
        raf = requestAnimationFrame(tick);
      } else {
        raf = 0;
        last = 0;
      }
    }

    function start() {
      if (done || btn.disabled) return;
      holding = true;
      btn.classList.add('is-holding');
      if (!raf) { last = 0; raf = requestAnimationFrame(tick); }
    }
    function stop() {
      holding = false;
      btn.classList.remove('is-holding');
      if (!raf && p > 0) raf = requestAnimationFrame(tick);
    }

    btn.addEventListener('pointerdown', function (e) {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      if (btn.setPointerCapture) {
        try { btn.setPointerCapture(e.pointerId); } catch (_) {}
      }
      start();
    });
    btn.addEventListener('pointerup', stop);
    btn.addEventListener('pointercancel', stop);
    btn.addEventListener('lostpointercapture', stop);
    btn.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    btn.addEventListener('keydown', function (e) {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        if (!e.repeat) start();
      }
    });
    btn.addEventListener('keyup', function (e) {
      if (e.key === ' ' || e.key === 'Enter') stop();
    });
    btn.addEventListener('blur', stop);
    btn.addEventListener('click', function (e) { e.preventDefault(); });
  }

  // #470 Undo row delete state (commits safely after 5s or on pagehide)
  var undoState = {
    slot: null,
    pill: null,
    fg: null,
    num: null,
    msgEl: null,
    raf: 0,
    last: 0,
    paused: false,
    LIFE: 5000,
    CIRC: 2 * Math.PI * 10,
  };

  function ensureUndoPill() {
    if (undoState.pill && undoState.pill.isConnected) return undoState.pill;
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ux u470-undo';
    btn.setAttribute('aria-hidden', 'true');
    btn.tabIndex = -1;
    btn.innerHTML =
      '<span class="u470-rg" aria-hidden="true">' +
      '<svg viewBox="0 0 24 24"><circle class="bg" cx="12" cy="12" r="10"></circle><circle class="fg" cx="12" cy="12" r="10"></circle></svg>' +
      '<b>5</b></span>' +
      '<span class="u470-msg">Đã xóa</span>' +
      '<span class="u470-cta">Hoàn tác</span>';
    document.body.appendChild(btn);
    undoState.pill = btn;
    undoState.fg = btn.querySelector('.fg');
    undoState.num = btn.querySelector('.u470-rg b');
    undoState.msgEl = btn.querySelector('.u470-msg');
    btn.addEventListener('click', function () {
      undoPendingDelete();
    });
    btn.addEventListener('pointerenter', function (e) {
      if (e.pointerType === 'mouse') undoState.paused = true;
    });
    btn.addEventListener('pointerleave', function (e) {
      if (e.pointerType === 'mouse') undoState.paused = false;
    });
    global.addEventListener('pagehide', flushPendingUndo);
    global.addEventListener('beforeunload', flushPendingUndo);
    return btn;
  }

  function showUndoPill(on, label) {
    var pill = ensureUndoPill();
    if (undoState.msgEl && label) undoState.msgEl.textContent = label;
    pill.classList.toggle('is-on', !!on);
    pill.tabIndex = on ? 0 : -1;
    if (on) pill.removeAttribute('aria-hidden');
    else pill.setAttribute('aria-hidden', 'true');
  }

  function undoTick(now) {
    undoState.raf = 0;
    if (!undoState.slot) return;
    if (!undoState.paused) {
      undoState.slot.left -= Math.min(100, Math.max(0, now - (undoState.last || now)));
    }
    undoState.last = now;
    var f = Math.max(0, undoState.slot.left / undoState.LIFE);
    if (undoState.fg) {
      undoState.fg.style.strokeDasharray = (undoState.CIRC * f).toFixed(2) + ' ' + undoState.CIRC.toFixed(2);
    }
    if (undoState.num) {
      undoState.num.textContent = String(Math.max(1, Math.ceil(undoState.slot.left / 1000)));
    }
    if (undoState.slot.left <= 0) {
      flushPendingUndo();
      return;
    }
    undoState.raf = requestAnimationFrame(undoTick);
  }

  function flushPendingUndo() {
    if (!undoState.slot) return;
    var cur = undoState.slot;
    undoState.slot = null;
    if (undoState.raf) {
      cancelAnimationFrame(undoState.raf);
      undoState.raf = 0;
    }
    showUndoPill(false);
    if (typeof cur.onCommit === 'function') {
      try { cur.onCommit(); } catch (_) {}
    }
  }

  function undoPendingDelete() {
    if (!undoState.slot) return;
    var cur = undoState.slot;
    undoState.slot = null;
    if (undoState.raf) {
      cancelAnimationFrame(undoState.raf);
      undoState.raf = 0;
    }
    showUndoPill(false);
    if (cur.row && cur.row.isConnected) {
      cur.row.classList.add('is-back');
      cur.row.classList.remove('is-gone');
      setTimeout(function () {
        if (cur.row) cur.row.classList.remove('is-back');
      }, 460);
    }
    if (typeof cur.onUndo === 'function') cur.onUndo();
  }

  /**
   * Slide a row out and keep a 5-second undo window before committing deletion (#470).
   */
  function triggerRowUndo(opts) {
    var o = opts || {};
    if (undoState.slot) flushPendingUndo();
    var row = o.row || null;
    if (row) {
      row.classList.add('u470-row');
      row.classList.remove('is-back');
      row.classList.add('is-gone');
    }
    undoState.paused = false;
    undoState.last = performance.now();
    undoState.slot = {
      row: row,
      left: undoState.LIFE,
      onCommit: o.onCommit,
      onUndo: o.onUndo,
    };
    ensureUndoPill();
    if (undoState.fg) {
      undoState.fg.style.strokeDasharray = undoState.CIRC.toFixed(2) + ' ' + undoState.CIRC.toFixed(2);
    }
    if (undoState.num) undoState.num.textContent = '5';
    showUndoPill(true, o.label || 'Đã xóa mục');
    undoState.raf = requestAnimationFrame(undoTick);
  }

  /**
   * #041 Notched bottom tab bar: pure CSS grid track driven by --tab-idx (0..3).
   * Immune to viewport resize, WebView zoom, DPI changes, and font reflow.
   */
  function syncNotchTab() {
    var nav = document.querySelector('.bottom-pill-nav');
    if (!nav) return;
    nav.classList.add('ux', 'u041-nav');
    var track = nav.querySelector('.u041-track');
    if (!track) {
      // Remove legacy single-bubble node if present after hot swap
      var oldBub = nav.querySelector(':scope > .u041-notch-bub');
      if (oldBub) oldBub.remove();
      track = document.createElement('span');
      track.className = 'u041-track';
      track.setAttribute('aria-hidden', 'true');
      var slot = document.createElement('span');
      slot.className = 'u041-slot';
      var bub = document.createElement('span');
      bub.className = 'u041-notch-bub';
      slot.appendChild(bub);
      track.appendChild(slot);
      nav.insertBefore(track, nav.firstChild);
    }
    var pills = [].slice.call(nav.querySelectorAll('.nav-pill')).filter(function (p) { return !p.hidden; });
    var idx = pills.findIndex(function (p) { return p.classList.contains('active'); });
    if (idx < 0) idx = 0;
    nav.style.setProperty('--tab-idx', String(idx));
  }

  /**
   * #047 Segmented control & #039 Sliding pill tabs: measure active button and glide knob.
   */
  function positionPillGroup(group, knobCls) {
    if (!group) return;
    var active = group.querySelector('button.active');
    var knob = group.querySelector('.' + knobCls);
    if (!knob) {
      knob = document.createElement('span');
      knob.className = knobCls;
      knob.setAttribute('aria-hidden', 'true');
      group.insertBefore(knob, group.firstChild);
    }
    if (!active) {
      knob.classList.remove('is-ready');
      group.classList.remove('has-knob');
      return;
    }
    var gRect = group.getBoundingClientRect();
    var aRect = active.getBoundingClientRect();
    if (!gRect.width || !aRect.width || !aRect.height) return;
    var x = aRect.left - gRect.left + (group.scrollLeft || 0);
    var y = aRect.top - gRect.top + (group.scrollTop || 0);
    knob.style.setProperty('--kx', x.toFixed(1) + 'px');
    knob.style.setProperty('--ky', y.toFixed(1) + 'px');
    knob.style.setProperty('--kw', aRect.width.toFixed(1) + 'px');
    knob.style.setProperty('--kh', aRect.height.toFixed(1) + 'px');
    knob.classList.add('is-ready');
    group.classList.add('has-knob');
  }

  function syncPillIndicators(root) {
    var scope = root || document;
    scope.querySelectorAll('.u047-seg').forEach(function (g) {
      positionPillGroup(g, 'u047-knob');
    });
    scope.querySelectorAll('.u039-tabs').forEach(function (g) {
      positionPillGroup(g, 'u039-knob');
    });
  }

  function formatVndDots(val) {
    var n = Math.max(0, Math.round(Number(val) || 0));
    if (!n) return '0';
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }

  /**
   * #035 Money transfer amount readout: keeps native numeric <input> intact for Android keyboard,
   * adds live bouncing formatted VND readout above it (and optional quick amount chips).
   */
  function enhanceMoneyInput(inputEl, opts) {
    if (!inputEl || inputEl.dataset.u035Bound === '1') return;
    inputEl.dataset.u035Bound = '1';
    var options = opts || {};
    var readout = document.createElement('div');
    readout.className = 'ux u035-readout';
    readout.setAttribute('aria-hidden', 'true');
    inputEl.parentNode.insertBefore(readout, inputEl);

    var prevChars = [];
    function renderReadout(animate) {
      var raw = String(inputEl.value || '').replace(/[^\d]/g, '');
      var formatted = raw ? formatVndDots(raw) : '0';
      readout.classList.toggle('is-empty', !raw || raw === '0');
      readout.textContent = '';
      var chars = formatted.split('');
      var diffFromEnd = chars.length !== prevChars.length;
      chars.forEach(function (ch, idx) {
        var span = document.createElement('span');
        span.className = 'u035-ch';
        var oldCh = prevChars[idx - (chars.length - prevChars.length)];
        if (animate && !isReducedMotion() && (diffFromEnd ? idx >= chars.length - 2 : oldCh !== ch)) {
          span.classList.add('is-pop');
        }
        span.textContent = ch;
        readout.appendChild(span);
      });
      var unit = document.createElement('span');
      unit.className = 'u035-unit';
      unit.textContent = 'đ';
      readout.appendChild(unit);
      prevChars = chars;
    }

    renderReadout(false);
    inputEl.addEventListener('input', function () { renderReadout(true); });
    inputEl.addEventListener('change', function () { renderReadout(true); });

    // Also update when external quick-add chips mutate inputEl.value & dispatch input
    if (options.chips && options.chips.length) {
      var chipWrap = document.createElement('div');
      chipWrap.className = 'u035-chips';
      options.chips.forEach(function (amt) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'chip-pill chip-xs tnum';
        b.textContent = (amt / 1000) + 'k';
        b.addEventListener('click', function () {
          inputEl.value = String(amt);
          inputEl.dispatchEvent(new Event('input', { bubbles: true }));
          if (inputEl.focus) inputEl.focus();
        });
        chipWrap.appendChild(b);
      });
      if (inputEl.nextSibling) inputEl.parentNode.insertBefore(chipWrap, inputEl.nextSibling);
      else inputEl.parentNode.appendChild(chipWrap);
    }
  }

  var lastHeroValues = {};

  /**
   * #098 Live metric pulse: animates Hero figure only when its displayed value changes.
   */
  function pulseHeroMetrics(root) {
    var scope = root || document;
    var map = [
      { key: 'wnh', sel: '.wnh-figure' },
      { key: 'dnh', sel: '.dnh-figure' },
      { key: 'lnh', sel: '.lnh-figure' },
    ];
    map.forEach(function (item) {
      var node = scope.querySelector(item.sel);
      if (!node) return;
      var txt = (node.textContent || '').trim();
      var prev = lastHeroValues[item.key];
      lastHeroValues[item.key] = txt;
      if (prev !== undefined && prev !== txt && !isReducedMotion()) {
        node.classList.remove('u098-roll');
        void node.offsetWidth;
        node.classList.add('u098-roll');
      }
    });
  }

  /**
   * #096 Interactive scrub line on forecast SVG chart (splits right side muted + live readout pill).
   */
  function bindScrubCharts(root) {
    var scope = root || document;
    scope.querySelectorAll('.chart-wrap[data-u096-points]').forEach(function (wrap) {
      if (wrap.dataset.u096Bound === '1') return;
      wrap.dataset.u096Bound = '1';
      var pts = [];
      try { pts = JSON.parse(wrap.getAttribute('data-u096-points') || '[]'); } catch (_) { pts = []; }
      var svg = wrap.querySelector('.chart-svg');
      if (!svg || pts.length < 2) return;

      wrap.classList.add('ux', 'u096-wrap');
      var vb = (svg.getAttribute('viewBox') || '0 0 340 160').split(/\s+/).map(Number);
      var vbW = vb[2] || 340;
      var vbH = vb[3] || 160;

      var NS = 'http://www.w3.org/2000/svg';
      var veil = document.createElementNS(NS, 'rect');
      veil.setAttribute('class', 'u096-split-veil');
      veil.setAttribute('y', '0');
      veil.setAttribute('height', String(vbH - 18));
      veil.setAttribute('fill', 'var(--bg-canvas)');
      svg.appendChild(veil);

      var guide = document.createElementNS(NS, 'line');
      guide.setAttribute('class', 'u096-guide');
      guide.setAttribute('y1', '6');
      guide.setAttribute('y2', String(vbH - 18));
      guide.setAttribute('stroke', 'var(--ink-secondary)');
      guide.setAttribute('stroke-width', '1');
      guide.setAttribute('stroke-dasharray', '3 3');
      svg.appendChild(guide);

      var dot = document.createElementNS(NS, 'circle');
      dot.setAttribute('class', 'u096-dot');
      dot.setAttribute('r', '4.5');
      dot.setAttribute('fill', 'var(--tint-amber)');
      dot.setAttribute('stroke', 'var(--bg-canvas)');
      dot.setAttribute('stroke-width', '2');
      svg.appendChild(dot);

      var tip = document.createElement('div');
      tip.className = 'u096-tip';
      tip.setAttribute('aria-hidden', 'true');
      wrap.appendChild(tip);

      var active = false;
      function updateAt(clientX) {
        var rect = svg.getBoundingClientRect();
        if (!rect.width) return;
        var svgX = ((clientX - rect.left) / rect.width) * vbW;
        var best = pts[0];
        var bestD = Math.abs(pts[0].x - svgX);
        for (var i = 1; i < pts.length; i++) {
          var d = Math.abs(pts[i].x - svgX);
          if (d < bestD) { best = pts[i]; bestD = d; }
        }
        guide.setAttribute('x1', String(best.x));
        guide.setAttribute('x2', String(best.x));
        dot.setAttribute('cx', String(best.x));
        dot.setAttribute('cy', String(best.y));
        veil.setAttribute('x', String(best.x));
        veil.setAttribute('width', String(Math.max(0, vbW - best.x)));
        var sign = best.v < 0 ? '-' : '';
        tip.textContent = best.d + ' · ' + sign + formatVndDots(Math.abs(best.v)) + 'đ';
        var pct = Math.max(18, Math.min(82, (best.x / vbW) * 100));
        tip.style.left = pct.toFixed(1) + '%';
      }

      function startScrub(e) {
        active = true;
        wrap.classList.add('is-scrubbing');
        if (svg.setPointerCapture) {
          try { svg.setPointerCapture(e.pointerId); } catch (_) {}
        }
        updateAt(e.clientX);
      }
      function moveScrub(e) {
        if (!active) return;
        updateAt(e.clientX);
      }
      function endScrub() {
        if (!active) return;
        active = false;
        wrap.classList.remove('is-scrubbing');
      }

      svg.addEventListener('pointerdown', startScrub);
      svg.addEventListener('pointermove', moveScrub);
      svg.addEventListener('pointerup', endScrub);
      svg.addEventListener('pointercancel', endScrub);
      svg.addEventListener('lostpointercapture', endScrub);
    });
  }

  global.TempoLucian = {
    pushToast: pushToast,
    syncThemeToggle: syncThemeToggle,
    bindGooeyFab: bindGooeyFab,
    playBtnDone: playBtnDone,
    bindHoldDelete: bindHoldDelete,
    triggerRowUndo: triggerRowUndo,
    flushPendingUndo: flushPendingUndo,
    syncNotchTab: syncNotchTab,
    syncPillIndicators: syncPillIndicators,
    enhanceMoneyInput: enhanceMoneyInput,
    pulseHeroMetrics: pulseHeroMetrics,
    bindScrubCharts: bindScrubCharts,
  };
})(window);
