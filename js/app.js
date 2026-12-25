(function (global) {
  'use strict';

  const THEME_KEY = 'tempo_theme_v1';
  const uiState = {
    activeTab: 'calendar',
    calendarMode: 'live',
    selectedDate: null,
    simTimeMin: null,
    calShiftsCollapsed: false,
    debtFilter: 'unpaid',
    expandedDebtIds: {},
    expandedVtsGroups: {},
    debtMonthOpen: {},
    debtSummaryTableOpen: false,
    forecastMonthsOpen: false,
    cashflowChartOpen: false,
    salaryFormOpen: false,
    markPaydayOnReceive: true,
    salaryMethod: 'bank',
    txKind: 'expense',
    txBucket: 'living',
    txCategory: 'food',
    txDate: null,
    txDateManual: false,
    txTime: null,
    txTimeManual: false,
    lastClockHm: '',
    lastClockDate: '',
    txPaymentSource: 'spendable',
    txMethod: 'cash',
    txDebtSource: 'momo_vts',
    txDebtMode: 'postpaid',
    txDebtCycle: 'monthly',
    txDebtCount: 3,
    txDebtIntType: 'none',
    txDebtRate: 0,
    txDebtFee: 0,
    txDebtFixedPmt: 0,
    txDebtPlanned: false,
    txDebtDueDate: null,
    txTypeFilter: 'all',
    txCatFilter: 'all',
    txMonth: null,
    txSearch: '',
    txFiltersOpen: false,
    txCatsExpanded: false,
    ledgerDayOpen: {},
    txDayLimit: 7,
    txSelectMode: false,
    txSelectedIds: {},
    receiptThumbCache: {},
    otaStatus: { state: 'idle', versionName: '1.0.0', versionCode: 1, message: 'Sẵn sàng kiểm tra bản mới qua GitHub Releases.', progress: 0, readyToInstall: false },
    lastEval: null,
    dirtyTabs: { calendar: false, wallet: false, debts: false, ledger: false },
  };

  function el(id) {
    return document.getElementById(id);
  }

  function showToast(msg, isError, opts) {
    if (global.TempoLucian && typeof global.TempoLucian.pushToast === 'function') {
      global.TempoLucian.pushToast(msg, isError, opts);
      return;
    }
    const container = el('toast-container');
    if (!container) return;
    const node = document.createElement('div');
    node.className = 'toast' + (isError ? ' error' : '');
    node.textContent = msg;
    container.appendChild(node);
    setTimeout(function () {
      node.classList.add('is-leaving');
      setTimeout(function () {
        node.remove();
      }, 190);
    }, 3000);
  }

  function addDaysYmd(ymd, delta) {
    const p = String(ymd || '').split('-').map(Number);
    const d = new Date(p[0], p[1] - 1, p[2] + delta);
    return (
      d.getFullYear() +
      '-' +
      String(d.getMonth() + 1).padStart(2, '0') +
      '-' +
      String(d.getDate()).padStart(2, '0')
    );
  }

  function syncClockAndRefresh(forceRender) {
    const nowDate = global.TempoStore.todayYmd();
    if (forceRender || nowDate !== uiState.lastClockDate) {
      const res = global.TempoStore.syncRealTimeClock();
      uiState.lastClockDate = res.today || nowDate;
      if (res.changed) {
        if (!uiState.selectedDate || uiState.selectedDate === res.oldToday) {
          uiState.selectedDate = res.today;
        }
        if (!uiState.txDateManual) {
          uiState.txDate = null;
          uiState.txDebtDueDate = null;
        }
        if (!uiState.txMonth || uiState.txMonth === String(res.oldToday || '').slice(0, 7)) {
          uiState.txMonth = res.today.slice(0, 7);
        }
        return;
      }
    }

    const hm = global.TempoStore.nowTimeHm();
    if (!forceRender && hm === uiState.lastClockHm) {
      return;
    }

    const curState = global.TempoStore.getState();
    uiState.lastClockHm = hm;
    const backdrop = el('modal-backdrop');
    const modalOpen = backdrop && !backdrop.hidden;
    const activeTag = document.activeElement && document.activeElement.tagName;
    if (
      uiState.activeTab === 'calendar' &&
      uiState.calendarMode === 'live' &&
      uiState.simTimeMin === null &&
      !modalOpen &&
      activeTag !== 'INPUT' &&
      activeTag !== 'SELECT' &&
      activeTag !== 'TEXTAREA'
    ) {
      renderAll(curState);
    } else if (uiState.lastEval && !document.hidden) {
      syncWidgetBridge(curState, uiState.lastEval);
    }
  }

  function applyTheme(theme) {
    const next = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', next);
    const metaTheme = el('meta-theme-color');
    if (metaTheme) metaTheme.setAttribute('content', next === 'dark' ? '#0B0B0D' : '#F6F6F4');
    if (global.TempoLucian && typeof global.TempoLucian.syncThemeToggle === 'function') {
      global.TempoLucian.syncThemeToggle(next);
    }
    try { localStorage.setItem(THEME_KEY, next); } catch (_) {}
  }

  function initTheme() {
    let saved = 'light';
    try { saved = localStorage.getItem(THEME_KEY) || 'light'; } catch (_) {}
    applyTheme(saved);
  }

  let modalCloseTimer = null;

  function syncDebtTrackingNav(state) {
    const on = !state || state.enableDebtTracking !== false;
    const navDebts = el('nav-debts');
    const bottomNav = document.querySelector('.bottom-pill-nav');
    if (navDebts) navDebts.hidden = !on;
    if (bottomNav) bottomNav.classList.toggle('is-no-debts', !on);
    if (!on && uiState.activeTab === 'debts') {
      uiState.activeTab = 'wallet';
    }
    if (global.TempoLucian && typeof global.TempoLucian.syncNotchTab === 'function') {
      global.TempoLucian.syncNotchTab();
    }
  }

  function switchTab(tabName) {
    const curState = global.TempoStore.getState();
    const nextTab = (tabName === 'debts' && curState.enableDebtTracking === false) ? 'wallet' : tabName;
    const prevTab = uiState.activeTab;
    uiState.activeTab = nextTab;
    tabName = nextTab;
    ['calendar', 'wallet', 'debts', 'ledger'].forEach(function (name) {
      const panel = el('panel-' + name);
      const nav = document.querySelector('.nav-pill[data-tab="' + name + '"]');
      const active = name === tabName;
      if (panel) {
        panel.hidden = !active;
        panel.classList.toggle('active', active);
        if (active && prevTab !== tabName) {
          panel.classList.remove('is-entering');
          void panel.offsetWidth;
          panel.classList.add('is-entering');
        } else if (!active) {
          panel.classList.remove('is-entering');
        }
      }
      if (nav) {
        nav.classList.toggle('active', active);
        nav.setAttribute('aria-selected', active ? 'true' : 'false');
      }
    });
    if (uiState.dirtyTabs && uiState.dirtyTabs[tabName] && uiState.lastEval) {
      renderSinglePanel(tabName, global.TempoStore.getState(), uiState.lastEval);
    }
    if (global.TempoLucian) {
      if (typeof global.TempoLucian.syncNotchTab === 'function') global.TempoLucian.syncNotchTab();
      if (typeof global.TempoLucian.syncPillIndicators === 'function') {
        requestAnimationFrame(function () { global.TempoLucian.syncPillIndicators(el('panel-' + tabName)); });
      }
    }
  }

  function openModal(title, bodyHtml, onMount) {
    if (modalCloseTimer) {
      clearTimeout(modalCloseTimer);
      modalCloseTimer = null;
    }
    const backdrop = el('modal-backdrop');
    const sheet = el('modal-sheet');
    if (sheet) sheet.scrollTop = 0;
    el('modal-title').textContent = title;
    const body = el('modal-body');
    body.innerHTML = bodyHtml;
    backdrop.classList.remove('is-closing');
    backdrop.hidden = false;
    if (typeof onMount === 'function') onMount(body);
    if (global.TempoLucian && typeof global.TempoLucian.enhanceMoneyInput === 'function') {
      const qmAmt = body.querySelector('#qm-amt');
      if (qmAmt) global.TempoLucian.enhanceMoneyInput(qmAmt);
      const ppAmt = body.querySelector('#pp-amt');
      if (ppAmt) global.TempoLucian.enhanceMoneyInput(ppAmt);
      const trAmt = body.querySelector('#tr-amt');
      if (trAmt) global.TempoLucian.enhanceMoneyInput(trAmt, { chips: [50000, 100000, 200000, 500000] });
    }
  }

  function escHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function closeModal() {
    const backdrop = el('modal-backdrop');
    if (!backdrop || backdrop.hidden) return;
    const reduced = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      backdrop.classList.remove('is-closing');
      backdrop.hidden = true;
      el('modal-body').innerHTML = '';
      return;
    }
    backdrop.classList.add('is-closing');
    if (modalCloseTimer) clearTimeout(modalCloseTimer);
    modalCloseTimer = setTimeout(function () {
      modalCloseTimer = null;
      backdrop.hidden = true;
      backdrop.classList.remove('is-closing');
      el('modal-body').innerHTML = '';
    }, 235);
  }

  function bindStoreClick(button, action) {
    button.addEventListener('click', function (event) {
      try {
        action(event);
      } catch (err) {
        showToast(err.message, true);
      }
    });
  }

  function openConfirmModal(opts) {
    const o = opts || {};
    const messageHtml = o.messageHtml || escHtml(o.message || 'Thao tác này sẽ xóa dữ liệu đã chọn.');
    const btnLabel = String(o.confirmLabel || 'Xác nhận xóa');
    const html =
      '<div class="debt-preview-box" style="margin-bottom:14px">' + messageHtml + '</div>' +
      '<div class="btn-row-2">' +
      '<button type="button" class="btn-soft" id="btn-confirm-cancel">Hủy</button>' +
      '<button type="button" class="btn-danger-solid" id="btn-confirm-ok">' + escHtml(btnLabel) + '</button>' +
      '</div>';
    openModal(o.title || 'Xác nhận xóa', html, function (body) {
      const cancelBtn = body.querySelector('#btn-confirm-cancel');
      const okBtn = body.querySelector('#btn-confirm-ok');
      cancelBtn.addEventListener('click', closeModal);
      const runConfirm = function () {
        okBtn.disabled = true;
        closeModal();
        if (typeof o.onConfirm === 'function') o.onConfirm();
      };
      if (o.holdToDelete && global.TempoLucian && typeof global.TempoLucian.bindHoldDelete === 'function') {
        global.TempoLucian.bindHoldDelete(okBtn, runConfirm, { holdMs: 850 });
      } else {
        bindStoreClick(okBtn, runConfirm);
      }
      setTimeout(function () {
        if (cancelBtn) cancelBtn.focus();
      }, 20);
    });
  }

  function toggleCollapsibleDom(opts) {
    if (!opts) return false;
    const isOpen = !!opts.open;
    const container = opts.container || null;
    const panel = opts.panel || null;
    const trigger = opts.trigger || null;
    const openClass = opts.openClass || 'is-open';

    if (trigger) {
      trigger.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    }
    if (!panel) {
      if (container) container.classList.toggle(openClass, isOpen);
      return false;
    }

    const wasOpen = panel.classList.contains('is-open');
    const isAnimating = panel.classList.contains('is-animating');
    const reduced =
      !!opts.immediate ||
      (typeof window !== 'undefined' &&
        window.matchMedia &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches);

    function syncAttrs(openFlag) {
      if (container) container.classList.toggle(openClass, openFlag);
      panel.classList.toggle('is-open', openFlag);
      panel.setAttribute('aria-hidden', openFlag ? 'false' : 'true');
      if (openFlag) {
        panel.removeAttribute('inert');
      } else {
        panel.setAttribute('inert', '');
      }
      if ('inert' in panel) panel.inert = !openFlag;
    }

    if (wasOpen === isOpen && !isAnimating) {
      syncAttrs(isOpen);
      return true;
    }

    if (typeof panel._collapseCleanup === 'function') {
      panel._collapseCleanup();
    }

    if (reduced) {
      panel.classList.remove('is-animating');
      panel.style.height = '';
      syncAttrs(isOpen);
      return true;
    }

    const inner = panel.firstElementChild || panel;
    const rectH = typeof panel.getBoundingClientRect === 'function' ? panel.getBoundingClientRect().height : 0;
    const curH = rectH > 0 ? rectH : (panel.offsetHeight || 0);
    const contentH = Math.max(0, (inner && inner.scrollHeight) || panel.scrollHeight || 0);

    let done = false;
    let fallbackTimer = null;
    let rafId = null;

    function clearPending() {
      if (rafId !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafId);
      }
      rafId = null;
      if (fallbackTimer) {
        clearTimeout(fallbackTimer);
        fallbackTimer = null;
      }
      if (typeof panel.removeEventListener === 'function') {
        panel.removeEventListener('transitionend', onTransitionEnd);
      }
      panel._collapseCleanup = null;
    }

    function onTransitionEnd(ev) {
      if (ev && (ev.target !== panel || ev.propertyName !== 'height')) return;
      finish();
    }
    function finish() {
      if (done) return;
      done = true;
      clearPending();
      panel.classList.remove('is-animating');
      panel.style.height = '';
    }

    panel._collapseCleanup = function cancelPrev() {
      done = true;
      clearPending();
    };

    function scheduleFrame(cb) {
      if (typeof requestAnimationFrame === 'function') {
        rafId = requestAnimationFrame(function () {
          rafId = null;
          if (!done) cb();
        });
      } else {
        cb();
      }
    }

    panel.classList.add('is-animating');
    if (isOpen) {
      if (curH === contentH) {
        syncAttrs(true);
        finish();
        return true;
      }
      panel.style.height = curH + 'px';
      scheduleFrame(function () {
        void panel.offsetHeight;
        syncAttrs(true);
        panel.style.height = contentH + 'px';
        if (typeof panel.addEventListener === 'function') {
          panel.addEventListener('transitionend', onTransitionEnd);
        }
        fallbackTimer = setTimeout(finish, 380);
      });
    } else {
      const startH = curH > 0 ? curH : contentH;
      if (startH <= 0) {
        syncAttrs(false);
        finish();
        return true;
      }
      panel.style.height = startH + 'px';
      scheduleFrame(function () {
        void panel.offsetHeight;
        syncAttrs(false);
        panel.style.height = '0px';
        if (typeof panel.addEventListener === 'function') {
          panel.addEventListener('transitionend', onTransitionEnd);
        }
        fallbackTimer = setTimeout(finish, 320);
      });
    }

    return true;
  }

  function bindInlineSalaryEvents(state, evalRes) {
    const wageIn = el('inline-wage-input');
    const saveIn = el('inline-save-vault-input');
    const sugBox = el('inline-wage-suggestion');
    if (!wageIn || !saveIn || !sugBox) return;

    function updateSuggestion(forceSnapSave) {
      const w = Math.max(0, Number(wageIn.value) || 0);
      const split = global.TempoWalletUI.calcSuggestedSplit(w, state, evalRes);
      sugBox.innerHTML =
        'Đề xuất cất Hũ Nợ: <strong class="text-cobalt">' +
        escHtml(global.TempoWalletUI.fmtMoney(split.suggestedSave)) +
        '</strong> · Giữ Ví Tiêu Xài: <strong class="text-emerald">' +
        escHtml(global.TempoWalletUI.fmtMoney(split.suggestedKeep)) +
        '</strong>';
      if (forceSnapSave || saveIn.dataset.manual !== '1') {
        saveIn.value = String(split.suggestedSave);
        saveIn.dataset.manual = '0';
      }
    }

    wageIn.addEventListener('input', function () {
      updateSuggestion(false);
    });
    saveIn.addEventListener('input', function () {
      saveIn.dataset.manual = '1';
    });
  }

  function renderSinglePanel(tabName, state, evalRes) {
    const scrollEl = el('main-scroll');
    const savedTop = scrollEl ? scrollEl.scrollTop : 0;
    if (tabName === 'calendar') {
      global.TempoCalendarUI.renderCalendarTab(el('panel-calendar'), state, evalRes, uiState);
    } else if (tabName === 'wallet') {
      global.TempoWalletUI.renderWalletTab(el('panel-wallet'), state, evalRes, uiState);
      bindInlineSalaryEvents(state, evalRes);
    } else if (tabName === 'debts') {
      global.TempoWalletUI.renderDebtsTab(el('panel-debts'), state, evalRes, uiState);
    } else if (tabName === 'ledger') {
      global.TempoLedgerUI.renderLedgerTab(el('panel-ledger'), state, evalRes, uiState);
      hydrateLedgerThumbnails();
    }
    if (uiState.dirtyTabs) uiState.dirtyTabs[tabName] = false;
    if (scrollEl) scrollEl.scrollTop = savedTop;
    if (global.TempoLucian) {
      if (typeof global.TempoLucian.syncNotchTab === 'function') global.TempoLucian.syncNotchTab();
      if (typeof global.TempoLucian.syncPillIndicators === 'function') {
        global.TempoLucian.syncPillIndicators(el('panel-' + tabName));
      }
      if (typeof global.TempoLucian.pulseHeroMetrics === 'function') {
        global.TempoLucian.pulseHeroMetrics(el('panel-' + tabName));
      }
      if (typeof global.TempoLucian.bindScrubCharts === 'function') {
        global.TempoLucian.bindScrubCharts(el('panel-' + tabName));
      }
    }
  }

  let lastWidgetSnapshotJson = '';
  let lastReminderSnapshotJson = '';
  let drainingWidgetQueue = false;
  const REMINDER_CONFIG_KEY = 'tempo_reminder_config_v1';

  function defaultReminderConfig() {
    return {
      beforeClassEnabled: true,
      beforeClassMinutes: 60,
      dayBeforeEnabled: true,
      dayBeforeHour: 20,
      dayBeforeMinute: 0,
      nextWeekEnabled: true,
      nextWeekDayOfWeek: 7,
      nextWeekHour: 19,
      nextWeekMinute: 30,
      morningEnabled: true,
      morningHour: 6,
      morningMinute: 30,
    };
  }

  function clampInt(val, min, max, fallback) {
    const n = Math.round(Number(val));
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  }

  function normalizeReminderConfig(raw) {
    const d = defaultReminderConfig();
    const r = raw && typeof raw === 'object' ? raw : {};
    return {
      beforeClassEnabled: r.beforeClassEnabled !== false,
      beforeClassMinutes: clampInt(r.beforeClassMinutes, 15, 180, d.beforeClassMinutes),
      dayBeforeEnabled: r.dayBeforeEnabled !== false,
      dayBeforeHour: clampInt(r.dayBeforeHour, 0, 23, d.dayBeforeHour),
      dayBeforeMinute: clampInt(r.dayBeforeMinute, 0, 59, d.dayBeforeMinute),
      nextWeekEnabled: r.nextWeekEnabled !== false,
      nextWeekDayOfWeek: clampInt(r.nextWeekDayOfWeek, 1, 7, d.nextWeekDayOfWeek),
      nextWeekHour: clampInt(r.nextWeekHour, 0, 23, d.nextWeekHour),
      nextWeekMinute: clampInt(r.nextWeekMinute, 0, 59, d.nextWeekMinute),
      morningEnabled: r.morningEnabled !== false,
      morningHour: clampInt(r.morningHour, 0, 23, d.morningHour),
      morningMinute: clampInt(r.morningMinute, 0, 59, d.morningMinute),
    };
  }

  function loadReminderConfigWithMeta() {
    const native = global.TempoNative;
    if (native && typeof native.getReminderConfigJson === 'function') {
      try {
        const parsed = JSON.parse(native.getReminderConfigJson() || '{}');
        return {
          config: normalizeReminderConfig(parsed),
          isNative: true,
          permissionGranted: parsed.permissionGranted !== false,
          sdkInt: Number(parsed.sdkInt) || 0,
        };
      } catch (_) {}
    }
    let stored = null;
    try {
      stored = JSON.parse(localStorage.getItem(REMINDER_CONFIG_KEY) || 'null');
    } catch (_) {}
    const hasWebNotify = typeof Notification !== 'undefined';
    return {
      config: normalizeReminderConfig(stored),
      isNative: false,
      permissionGranted: hasWebNotify ? Notification.permission === 'granted' : false,
      sdkInt: 0,
    };
  }

  function saveReminderConfig(cfg) {
    const clean = normalizeReminderConfig(cfg);
    const json = JSON.stringify(clean);
    try { localStorage.setItem(REMINDER_CONFIG_KEY, json); } catch (_) {}
    const native = global.TempoNative;
    if (native && typeof native.saveReminderConfigJson === 'function') {
      try { native.saveReminderConfigJson(json); } catch (_) {}
    }
    return clean;
  }

  function fmtHourMinInput(hour, minute) {
    return String(clampInt(hour, 0, 23, 0)).padStart(2, '0') + ':' + String(clampInt(minute, 0, 59, 0)).padStart(2, '0');
  }

  function parseHourMinInput(value, fallbackH, fallbackM) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(value || '').trim());
    if (!m) return { hour: fallbackH, minute: fallbackM };
    return {
      hour: clampInt(m[1], 0, 23, fallbackH),
      minute: clampInt(m[2], 0, 59, fallbackM),
    };
  }

  function buildReminderSnapshotPayload(state) {
    return {
      bellSchedule: Array.isArray(state.bellSchedule) ? state.bellSchedule : [],
      courses: Array.isArray(state.courses) ? state.courses : [],
      customEvents: Array.isArray(state.customEvents) ? state.customEvents : [],
    };
  }

  function syncReminderBridge(state) {
    const native = global.TempoNative;
    if (!native || typeof native.syncReminderSnapshot !== 'function') return;
    try {
      const json = JSON.stringify(buildReminderSnapshotPayload(state));
      if (json !== lastReminderSnapshotJson && native.syncReminderSnapshot(json) !== false) {
        lastReminderSnapshotJson = json;
      }
    } catch (err) {
      console.warn('Chưa đồng bộ được lịch nhắc nhở.', err);
    }
  }

  function buildWidgetSnapshotPayload(state, evalRes) {
    const summary = evalRes.walletSummary;
    const living = summary.thisWeekLiving;
    const cf = evalRes.cashflowForecast;
    const wallets = state.wallets;
    const now = new Date();
    const nowMin = now.getHours() * 60 + now.getMinutes();
    let week = evalRes.weekSchedule;
    if (state.viewWeekMonday && !week.days.some(function (d) { return d.date === state.today; })) {
      // Browsing another week must not change today's widget.
      week = global.TempoWasm.evaluate(Object.assign({}, state, { viewWeekMonday: null })).weekSchedule;
    }
    const day = week.days.find(function (d) { return d.date === state.today; });
    const events = global.TempoCalendarUI.classifyDayEvents(day || {}, state, nowMin, true);
    const next = events.active[0] || events.past[events.past.length - 1];
    function time(min) {
      return String(Math.floor(min / 60) % 24).padStart(2, '0') + ':' + String(min % 60).padStart(2, '0');
    }
    let meta = '';
    if (next) {
      const parts = [];
      if (next.status === 'past') parts.push('Đã qua');
      if (next.type === 'course') {
        parts.push(time(next.startMin) + '–' + time(next.endMin));
        if (next.room) parts.push(next.room);
      } else if (next.status !== 'past') {
        parts.push(next.status === 'live' ? 'Đang làm' : 'Sắp tới');
      }
      meta = parts.join(' · ');
    }
    const wLabels = global.TempoStore && global.TempoStore.getWalletLabels
      ? global.TempoStore.getWalletLabels(state)
      : { spendable: 'Ví Tiêu Xài', vault: 'Hũ Nợ' };
    return {
      snapshotDate: state.today,
      weekMonday: week.weekMonday,
      spendableBalance: wallets.spendableBalance,
      debtVaultBalance: wallets.debtVaultBalance,
      bankBalance: wallets.bankBalance,
      cashBalance: wallets.cashBalance,
      walletSpendableLabel: wLabels.spendable,
      walletVaultLabel: wLabels.vault,
      enableDebtTracking: state.enableDebtTracking !== false,
      weeklyBudget: living.budget,
      weeklySpent: living.spent,
      weeklyRemaining: living.remaining,
      endBalanceAfterDebt: cf.endBalance,
      troughBalance: cf.troughBalance,
      totalRemainingDebt: summary.totalRemainingDebt,
      nextEventTitle: next ? next.title : 'Hôm nay chưa có lịch',
      nextEventMeta: meta,
      nextEventType: next ? next.type : 'free',
      todaySpend: state.transactions.reduce(function (total, tx) {
        return tx.date === state.today && (tx.kind === 'expense' || tx.kind === 'debt_record')
          ? total + tx.amount : total;
      }, 0),
      categories: global.TempoLedgerUI.getAllCategories(state),
      updatedAt: now.getTime(),
    };
  }

  function syncWidgetBridge(state, evalRes) {
    const native = global.TempoNative;
    if (drainingWidgetQueue || !native || typeof native.syncWidgetSnapshot !== 'function') return;
    try {
      const payload = buildWidgetSnapshotPayload(state, evalRes);
      const json = JSON.stringify(payload, function (key, value) {
        return key === 'updatedAt' ? undefined : value;
      });
      if (json !== lastWidgetSnapshotJson && native.syncWidgetSnapshot(JSON.stringify(payload)) !== false) {
        lastWidgetSnapshotJson = json;
      }
    } catch (err) {
      console.warn('Chưa cập nhật được Widget.', err);
    }
  }

  function drainPendingWidgetActions() {
    const native = global.TempoNative;
    if (drainingWidgetQueue || !native || typeof native.consumePendingWidgetActions !== 'function' ||
        typeof native.ackPendingWidgetActions !== 'function') return;
    try {
      drainingWidgetQueue = true;
      let applied = 0;
      for (let round = 0; round < 3; round++) {
        const actions = JSON.parse(native.consumePendingWidgetActions() || '[]');
        if (!Array.isArray(actions) || !actions.length) {
          if (!round) return;
          break;
        }
        const result = global.TempoStore.applyWidgetActions(actions);
        applied += result.appliedCount;
        if (result.conflicts.length) {
          const first = result.conflicts[0];
          const label = first.type === 'quick_expense' ? 'Chi' : 'Cất vào Hũ Nợ';
          showToast('Widget bỏ qua ' + result.conflicts.length + ' thao tác. ' + label + ' ' +
            global.TempoWalletUI.fmtMoney(first.amount) + ' — ' + first.reason, true);
        }
        const remaining = native.ackPendingWidgetActions(JSON.stringify(result.processedIds));
        if (!(remaining > 0)) break;
      }
      drainingWidgetQueue = false;
      lastWidgetSnapshotJson = '';
      if (uiState.lastEval) syncWidgetBridge(global.TempoStore.getState(), uiState.lastEval);
      if (applied) showToast('Đã đồng bộ ' + applied + ' giao dịch từ Widget.');
    } catch (err) {
      showToast('Chưa đồng bộ được Widget. Tempo sẽ thử lại khi mở ứng dụng.', true);
    } finally {
      drainingWidgetQueue = false;
    }
  }

  function renderAll(state) {
    if (!global.TempoWasm.isReady()) return;
    try {
      const evalRes = global.TempoWasm.evaluate(state);
      uiState.lastEval = evalRes;
      syncDebtTrackingNav(state);
      const active = uiState.activeTab || 'calendar';
      ['calendar', 'wallet', 'debts', 'ledger'].forEach(function (name) {
        const panel = el('panel-' + name);
        const nav = document.querySelector('.nav-pill[data-tab="' + name + '"]');
        const isAct = name === active;
        if (panel) {
          panel.hidden = !isAct;
          panel.classList.toggle('active', isAct);
        }
        if (nav) {
          nav.classList.toggle('active', isAct);
          nav.setAttribute('aria-selected', isAct ? 'true' : 'false');
        }
        uiState.dirtyTabs[name] = !isAct;
      });
      if (global.TempoLucian && typeof global.TempoLucian.syncNotchTab === 'function') {
        global.TempoLucian.syncNotchTab();
      }
      renderSinglePanel(active, state, evalRes);
      syncWidgetBridge(state, evalRes);
      syncReminderBridge(state);
    } catch (err) {
      showToast('Lỗi tính toán Rust: ' + err.message, true);
    }
  }

  function renderActiveUiOnly(state) {
    if (!uiState.lastEval) {
      renderAll(state);
      return;
    }
    renderSinglePanel(uiState.activeTab || 'calendar', state, uiState.lastEval);
  }

  function openShiftPickerModal(dateYmd) {
    if (!uiState.lastEval) return;
    const dayObj = uiState.lastEval.weekSchedule.days.find(function (d) { return d.date === dateYmd; });
    if (!dayObj) return;
    const dayName = global.TempoCalendarUI.DAY_FULL[dayObj.weekday];
    const wdIdx = dayObj.weekday - 1;

    let listHtml = (dayObj.availableShifts || []).map(function (opt) {
      const selected = dayObj.selectedShift === opt.code;
      const warn = opt.conflictReason || opt.tightTransferWarning || opt.sleepWarning || '';
      return (
        '<button type="button" class="shift-modal-row ' + (selected ? 'selected ' : '') + (!opt.allowed ? 'blocked' : '') + '" data-pick-code="' + escHtml(opt.code) + '" ' + (!opt.allowed ? 'disabled' : '') + '>' +
        '<div class="row-main" style="text-align:left">' +
        '<div class="row-title">' + escHtml(opt.label) + ' <span class="code-tag">' + escHtml(opt.code) + '</span></div>' +
        (warn ? '<div class="row-meta ' + (!opt.allowed ? 'text-red' : 'text-amber') + '">' + escHtml(warn) + '</div>' : '<div class="row-meta">Phù hợp với lịch học</div>') +
        '</div>' +
        '<div class="row-right"><strong class="tnum">' + escHtml(global.TempoWalletUI.fmtMoney(opt.pay)) + '</strong></div>' +
        '</button>'
      );
    }).join('');

    listHtml += (
      '<button type="button" class="shift-modal-row ' + (!dayObj.selectedShift ? 'selected' : '') + '" data-pick-code="">' +
      '<div class="row-main" style="text-align:left"><div class="row-title">Nghỉ / OFF</div><div class="row-meta">Không đăng ký ca ngày này</div></div>' +
      '<div class="row-right"><strong class="tnum">0đ</strong></div>' +
      '</button>'
    );

    const html =
      '<p class="card-sub" style="margin:0 0 10px">Ca làm chỉ áp dụng cho ngày này (các tuần chưa chỉnh vẫn giữ trống).</p>' +
      '<div class="shift-modal-list">' + listHtml + '</div>' +
      '<button type="button" class="btn-soft" style="width:100%;margin-top:10px" id="btn-picker-manage-shifts">+ Tạo / Sửa mẫu ca làm</button>';

    openModal('Chọn ca làm — ' + dayName + ' (' + global.TempoWalletUI.fmtDateVi(dateYmd) + ')', html, function (body) {
      body.querySelectorAll('[data-pick-code]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          const code = btn.getAttribute('data-pick-code') || null;
          global.TempoStore.setShiftForDate(dateYmd, code);
          closeModal();
          showToast(code ? ('Đã chọn ca ' + code + ' ngày ' + global.TempoWalletUI.fmtDateVi(dateYmd)) : 'Đã đặt nghỉ (OFF).');
        });
      });
      const manageShiftsBtn = body.querySelector('#btn-picker-manage-shifts');
      if (manageShiftsBtn) {
        manageShiftsBtn.addEventListener('click', function () {
          global.TempoImporterUI.openImporterModal(openModal, closeModal, showToast, 'shifts', { openAddShift: true });
        });
      }
    });
  }

  function fmtHmSimple(min) {
    const m = ((Number(min) % 1440) + 1440) % 1440;
    return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  }

  function parseHmSimple(hm, fallback) {
    const p = String(hm || '').split(':');
    if (p.length !== 2) return fallback;
    const h = Number(p[0]);
    const mm = Number(p[1]);
    if (Number.isNaN(h) || Number.isNaN(mm)) return fallback;
    return Math.min(1439, Math.max(0, h * 60 + mm));
  }

  function weekdayOfYmd(ymd) {
    const p = String(ymd || '').split('-').map(Number);
    if (p.length !== 3 || p.some(isNaN)) return 1;
    const d = new Date(p[0], p[1] - 1, p[2]);
    return d.getDay() === 0 ? 7 : d.getDay();
  }

  function mondayOfYmdLocal(ymd) {
    const p = String(ymd || '').split('-').map(Number);
    if (p.length !== 3 || p.some(isNaN)) return ymd;
    const d = new Date(p[0], p[1] - 1, p[2]);
    const wd = d.getDay() === 0 ? 7 : d.getDay();
    d.setDate(d.getDate() - (wd - 1));
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function periodTimeRangeLabel(state, startP, endP) {
    const bells = (state && Array.isArray(state.bellSchedule)) ? state.bellSchedule : [];
    const sObj = bells.find(function (b) { return Number(b.period) === Number(startP); });
    const eObj = bells.find(function (b) { return Number(b.period) === Number(endP); });
    if (!sObj || !eObj) return '';
    return fmtHmSimple(sObj.startMin) + ' – ' + fmtHmSimple(eObj.endMin);
  }

  function nearestPeriodForMin(state, targetMin) {
    const bells = (state && Array.isArray(state.bellSchedule)) ? state.bellSchedule : [];
    if (!bells.length || targetMin == null) return 1;
    let best = bells[0].period;
    let bestDiff = Infinity;
    bells.forEach(function (b) {
      const diff = Math.abs(Number(b.startMin) - Number(targetMin));
      if (diff < bestDiff) {
        bestDiff = diff;
        best = b.period;
      }
    });
    return Math.min(15, Math.max(1, Number(best) || 1));
  }

  function openSessionNoteModal(kind, itemId, dateYmd) {
    const state = global.TempoStore.getState();
    const isCourse = kind !== 'event';
    const list = isCourse ? (state.courses || []) : (state.customEvents || []);
    const item = list.find(function (x) { return x.id === itemId; });
    if (!item) {
      showToast('Không tìm thấy lịch cần ghi chú.', true);
      return;
    }
    const targetDate = dateYmd || uiState.selectedDate || state.today;
    const currentNote = (item.sessionNotes && item.sessionNotes[targetDate]) || '';
    const titleText = isCourse ? item.name : item.title;
    const chips = ['Kiểm tra', 'Nộp bài tập', 'Thuyết trình', 'Đổi phòng'];
    const html =
      '<div class="field-group">' +
      '<div class="field-label">' + escHtml(titleText) + '</div>' +
      '<textarea id="session-note-input" class="field-input" rows="3" maxlength="240" placeholder="Ví dụ: Kiểm tra giữa kỳ, nộp bài tập, đổi phòng học...">' + escHtml(currentNote) + '</textarea>' +
      '</div>' +
      '<div class="session-note-chips" role="group" aria-label="Gợi ý ghi chú nhanh">' +
      chips.map(function (c) {
        return '<button type="button" class="chip-pill chip-xs" data-note-chip="' + escHtml(c) + '">' + escHtml(c) + '</button>';
      }).join('') +
      '</div>' +
      '<div class="' + (currentNote ? 'btn-row-2' : '') + '" style="margin-top:14px">' +
      (currentNote ? '<button type="button" class="btn-soft danger" id="btn-clear-session-note">Xóa ghi chú</button>' : '') +
      '<button type="button" class="btn-primary" style="width:100%" id="btn-save-session-note">Lưu ghi chú</button>' +
      '</div>';

    openModal('Ghi chú ngày ' + global.TempoWalletUI.fmtDateVi(targetDate), html, function (body) {
      const inputEl = body.querySelector('#session-note-input');
      body.querySelectorAll('[data-note-chip]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          const word = btn.getAttribute('data-note-chip') || '';
          const cur = (inputEl.value || '').trim();
          if (!cur) inputEl.value = word;
          else if (cur.toLowerCase().indexOf(word.toLowerCase()) < 0) inputEl.value = cur + ' · ' + word;
          inputEl.focus();
        });
      });
      const clearBtn = body.querySelector('#btn-clear-session-note');
      if (clearBtn) {
        clearBtn.addEventListener('click', function () {
          try {
            if (isCourse) global.TempoStore.setCourseSessionNote(itemId, targetDate, '');
            else global.TempoStore.setEventSessionNote(itemId, targetDate, '');
            closeModal();
            showToast('Đã xóa ghi chú ngày này.');
          } catch (err) {
            showToast(err.message, true);
          }
        });
      }
      body.querySelector('#btn-save-session-note').addEventListener('click', function () {
        const val = (inputEl.value || '').trim();
        try {
          if (isCourse) global.TempoStore.setCourseSessionNote(itemId, targetDate, val);
          else global.TempoStore.setEventSessionNote(itemId, targetDate, val);
          closeModal();
          showToast(val ? 'Đã lưu ghi chú ngày ' + global.TempoWalletUI.fmtDateVi(targetDate) + '.' : 'Đã xóa ghi chú ngày này.');
        } catch (err) {
          showToast(err.message, true);
        }
      });
    });
  }

  function openAddScheduleModal(opts) {
    const cfg = opts || {};
    const state = global.TempoStore.getState();
    const cats = (global.TempoStore.getEventCategories && global.TempoStore.getEventCategories()) || [];
    const existingCourse = cfg.courseId ? (state.courses || []).find(function (c) { return c.id === cfg.courseId; }) : null;
    const existingEvent = cfg.eventId ? (state.customEvents || []).find(function (e) { return e.id === cfg.eventId; }) : null;
    const isEditCourse = !!existingCourse;
    const isEditEvent = !!existingEvent;
    const isEdit = isEditCourse || isEditEvent;
    const dayShort = ['', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

    const sessionDate = cfg.date || uiState.selectedDate || state.today;
    const targetDate = existingEvent ? existingEvent.date : sessionDate;
    const hasPrefillTime = cfg.startMin != null && !Number.isNaN(Number(cfg.startMin));
    let activeMode = isEditCourse
      ? 'period'
      : (isEditEvent ? 'time' : (cfg.mode || (hasPrefillTime ? 'time' : 'period')));

    const crsExcludedList = existingCourse && Array.isArray(existingCourse.excludedDates) ? existingCourse.excludedDates : [];
    const isCrsSessionSkipped = crsExcludedList.indexOf(sessionDate) >= 0;
    const crsSessionNote = existingCourse && existingCourse.sessionNotes ? (existingCourse.sessionNotes[sessionDate] || '') : '';
    const crsHideFamily = existingCourse ? Boolean(existingCourse.hideFromFamily) : false;

    const evExcludedList = existingEvent && Array.isArray(existingEvent.excludedDates) ? existingEvent.excludedDates : [];
    const isEvSessionSkipped = evExcludedList.indexOf(sessionDate) >= 0;
    const evSessionNote = existingEvent && existingEvent.sessionNotes ? (existingEvent.sessionNotes[sessionDate] || '') : '';
    const evHideFamily = existingEvent ? Boolean(existingEvent.hideFromFamily) : false;

    // Course defaults
    const monDate = mondayOfYmdLocal(targetDate);
    const defCourseWd = existingCourse ? existingCourse.weekday : weekdayOfYmd(targetDate);
    const defStartP = existingCourse
      ? existingCourse.startPeriod
      : (hasPrefillTime ? nearestPeriodForMin(state, cfg.startMin) : 1);
    const defEndP = existingCourse
      ? existingCourse.endPeriod
      : Math.min(15, defStartP + 2);
    const defCourseStart = existingCourse ? existingCourse.startDate : monDate;
    const defCourseEnd = existingCourse ? existingCourse.endDate : addDaysYmd(monDate, 16 * 7 - 1);
    let activeRangePreset = isEditCourse ? 'custom' : '16w';

    const periodOpts = function (selectedVal) {
      let out = '';
      for (let p = 1; p <= 15; p += 1) {
        out += '<option value="' + p + '"' + (p === Number(selectedVal) ? ' selected' : '') + '>Tiết ' + p + '</option>';
      }
      return out;
    };

    const wdOpts = function (selectedVal) {
      let out = '';
      for (let w = 1; w <= 7; w += 1) {
        const lbl = w === 7 ? 'Chủ nhật' : ('Thứ ' + (w + 1));
        out += '<option value="' + w + '"' + (w === Number(selectedVal) ? ' selected' : '') + '>' + lbl + '</option>';
      }
      return out;
    };

    // Event defaults
    let selCat = existingEvent ? existingEvent.category : 'personal';
    let selWeekdays = new Set(existingEvent && Array.isArray(existingEvent.weekdays) ? existingEvent.weekdays : []);
    const baseRepeat = existingEvent ? existingEvent.repeat : 'none';
    const baseAllDay = existingEvent ? !!existingEvent.allDay : false;
    const baseBlocks = existingEvent ? existingEvent.blocksShift !== false : false;
    const preStartMin = hasPrefillTime ? Math.min(1410, Math.max(0, Math.round(Number(cfg.startMin)))) : 540;
    const preEndMin = cfg.endMin != null && !Number.isNaN(Number(cfg.endMin))
      ? Math.min(1439, Math.max(preStartMin + 15, Math.round(Number(cfg.endMin))))
      : Math.min(1439, preStartMin + 60);
    const baseStart = existingEvent && !existingEvent.allDay ? fmtHmSimple(existingEvent.startMin) : fmtHmSimple(preStartMin);
    const baseEnd = existingEvent && !existingEvent.allDay ? fmtHmSimple(existingEvent.endMin) : fmtHmSimple(preEndMin);
    let userTouchedBlocks = isEditEvent;

    const showShiftShortcut = !isEdit && state.enableShiftWork !== false && !uiState.calShiftsCollapsed;
    const initialBellLbl = periodTimeRangeLabel(state, defStartP, defEndP);

    const modeTabsHtml = isEdit ? '' : (
      '<div class="seg-control seg-full sched-mode-seg" role="tablist" aria-label="Kiểu thêm lịch">' +
      '<button type="button" class="seg-btn' + (activeMode === 'period' ? ' active' : '') + '" role="tab" aria-selected="' + (activeMode === 'period') + '" data-sched-mode="period">Theo tiết học</button>' +
      '<button type="button" class="seg-btn' + (activeMode === 'time' ? ' active' : '') + '" role="tab" aria-selected="' + (activeMode === 'time') + '" data-sched-mode="time">Theo thời gian</button>' +
      '</div>'
    );

    const crsSessionOpsHtml = isEditCourse
      ? '<div class="session-ops-box">' +
        '<div class="session-ops-title">Thao tác riêng cho buổi ngày <span class="tnum">' + escHtml(global.TempoWalletUI.fmtDateVi(sessionDate)) + '</span></div>' +
        '<div class="field-group" style="margin-bottom:8px">' +
        '<label class="field-label" for="crs-session-note">Ghi chú riêng buổi này</label>' +
        '<input id="crs-session-note" class="field-input" type="text" maxlength="240" value="' + escHtml(crsSessionNote) + '" placeholder="Ví dụ: Kiểm tra, nộp bài tập, đổi phòng..." />' +
        '</div>' +
        '<div class="btn-row-2">' +
        '<button type="button" class="btn-soft' + (isCrsSessionSkipped ? ' active' : '') + '" id="btn-crs-toggle-skip">' + (isCrsSessionSkipped ? 'Khôi phục buổi này' : 'Nghỉ riêng buổi này') + '</button>' +
        '<button type="button" class="btn-soft danger" id="btn-crs-end-early">Kết thúc môn từ ngày này</button>' +
        '</div>' +
        (crsExcludedList.length > 0
          ? '<div class="session-excl-wrap"><span class="field-label" style="margin-bottom:4px">Các ngày đã đánh dấu nghỉ (chạm để khôi phục)</span>' +
            '<div class="session-excl-row">' +
            crsExcludedList.map(function (d) {
              return '<button type="button" class="chip-pill chip-xs session-excl-chip" data-restore-crs-date="' + escHtml(d) + '">' + escHtml(global.TempoWalletUI.fmtDateVi(d)) + ' ×</button>';
            }).join('') +
            '</div></div>'
          : '') +
        '</div>'
      : '';

    const periodPaneHtml =
      '<div id="sched-pane-period"' + (activeMode === 'period' ? '' : ' hidden') + '>' +
      crsSessionOpsHtml +
      '<div class="field-group">' +
      '<label class="field-label" for="crs-name">Tên môn học</label>' +
      '<input id="crs-name" class="field-input" type="text" value="' + escHtml(existingCourse ? existingCourse.name : '') + '" placeholder="Ví dụ: Lập trình Web, Giải tích 2..." />' +
      '</div>' +
      '<div class="btn-row-2" style="margin-bottom:10px">' +
      '<div class="field-group" style="margin-bottom:0"><label class="field-label" for="crs-code">Mã môn (tùy chọn)</label><input id="crs-code" class="field-input" type="text" value="' + escHtml(existingCourse ? existingCourse.code : '') + '" placeholder="CSE101" /></div>' +
      '<div class="field-group" style="margin-bottom:0"><label class="field-label" for="crs-room">Phòng học (tùy chọn)</label><input id="crs-room" class="field-input" type="text" value="' + escHtml(existingCourse ? existingCourse.room : '') + '" placeholder="P.302-A2" /></div>' +
      '</div>' +
      '<div class="sched-period-grid">' +
      '<div class="field-group" style="margin-bottom:0"><label class="field-label" for="crs-weekday">Thứ</label><select id="crs-weekday" class="field-input">' + wdOpts(defCourseWd) + '</select></div>' +
      '<div class="field-group" style="margin-bottom:0"><label class="field-label" for="crs-start-p">Từ tiết</label><select id="crs-start-p" class="field-input tnum">' + periodOpts(defStartP) + '</select></div>' +
      '<div class="field-group" style="margin-bottom:0"><label class="field-label" for="crs-end-p">Đến tiết</label><select id="crs-end-p" class="field-input tnum">' + periodOpts(defEndP) + '</select></div>' +
      '</div>' +
      '<div class="sched-bell-preview tnum" id="crs-bell-preview">' +
      (initialBellLbl ? ('Khung giờ quy đổi: <strong>' + escHtml(initialBellLbl) + '</strong>') : 'Chưa cấu hình khung giờ tiết này') +
      '</div>' +
      '<div class="field-group" style="margin-top:10px">' +
      '<span class="field-label">Khoảng ngày áp dụng</span>' +
      '<div class="sched-range-chips" role="group" aria-label="Chọn nhanh khoảng học kỳ">' +
      '<button type="button" class="chip-pill chip-xs' + (activeRangePreset === '1d' ? ' active' : '') + '" data-crs-range="1d">1 buổi</button>' +
      '<button type="button" class="chip-pill chip-xs' + (activeRangePreset === '4w' ? ' active' : '') + '" data-crs-range="4w">4 tuần</button>' +
      '<button type="button" class="chip-pill chip-xs' + (activeRangePreset === '16w' ? ' active' : '') + '" data-crs-range="16w">16 tuần</button>' +
      '<button type="button" class="chip-pill chip-xs' + (activeRangePreset === 'custom' ? ' active' : '') + '" data-crs-range="custom">Tùy chỉnh</button>' +
      '</div>' +
      '<div class="btn-row-2" style="margin-top:8px">' +
      '<div class="field-group" style="margin-bottom:0"><label class="field-label" for="crs-start-date">Từ ngày</label><input id="crs-start-date" class="field-input tnum" type="date" value="' + escHtml(defCourseStart) + '" /></div>' +
      '<div class="field-group" style="margin-bottom:0"><label class="field-label" for="crs-end-date">Đến ngày</label><input id="crs-end-date" class="field-input tnum" type="date" value="' + escHtml(defCourseEnd) + '" /></div>' +
      '</div>' +
      '</div>' +
      '<label class="switch-row" style="margin-top:10px">' +
      '<span class="row-main"><strong class="row-title">Ẩn môn học này với mẹ</strong><span class="row-meta">Không đồng bộ môn học này sang ứng dụng của mẹ</span></span>' +
      '<input id="crs-hide-family" type="checkbox"' + (crsHideFamily ? ' checked' : '') + ' />' +
      '</label>' +
      '<div class="' + (isEditCourse ? 'btn-row-2' : '') + '" style="margin-top:14px">' +
      (isEditCourse ? '<button type="button" class="btn-soft danger" id="btn-del-course">Xóa môn học</button>' : '') +
      '<button type="button" class="btn-primary" style="width:100%" id="btn-save-course">' + (isEditCourse ? 'Lưu thay đổi' : 'Thêm môn học') + '</button>' +
      '</div>' +
      '</div>';

    const evSessionOpsHtml = isEditEvent
      ? '<div class="session-ops-box">' +
        '<div class="session-ops-title">Thao tác riêng cho ngày <span class="tnum">' + escHtml(global.TempoWalletUI.fmtDateVi(sessionDate)) + '</span></div>' +
        '<div class="field-group" style="margin-bottom:8px">' +
        '<label class="field-label" for="ev-session-note">Ghi chú riêng ngày này</label>' +
        '<input id="ev-session-note" class="field-input" type="text" maxlength="240" value="' + escHtml(evSessionNote) + '" placeholder="Ví dụ: Mang theo thẻ SV, nộp bài..." />' +
        '</div>' +
        '<button type="button" class="btn-soft' + (isEvSessionSkipped ? ' active' : '') + '" style="width:100%" id="btn-ev-toggle-skip">' + (isEvSessionSkipped ? 'Khôi phục ngày này' : 'Bỏ riêng ngày này') + '</button>' +
        (evExcludedList.length > 0
          ? '<div class="session-excl-wrap"><span class="field-label" style="margin-bottom:4px">Các ngày đã đánh dấu bỏ (chạm để khôi phục)</span>' +
            '<div class="session-excl-row">' +
            evExcludedList.map(function (d) {
              return '<button type="button" class="chip-pill chip-xs session-excl-chip" data-restore-ev-date="' + escHtml(d) + '">' + escHtml(global.TempoWalletUI.fmtDateVi(d)) + ' ×</button>';
            }).join('') +
            '</div></div>'
          : '') +
        '</div>'
      : '';

    const timePaneHtml =
      '<div id="sched-pane-time"' + (activeMode === 'time' ? '' : ' hidden') + '>' +
      evSessionOpsHtml +
      '<div class="field-group">' +
      '<label class="field-label" for="ev-title">Tên sự kiện</label>' +
      '<input id="ev-title" class="field-input" type="text" value="' + escHtml(existingEvent ? existingEvent.title : '') + '" placeholder="Ví dụ: Thi cuối kỳ, Họp CLB, Khám sức khỏe..." />' +
      '</div>' +
      '<div class="field-group">' +
      '<span class="field-label">Nhóm sự kiện</span>' +
      '<div class="ev-cat-grid" role="group" aria-label="Chọn nhóm sự kiện">' +
      cats.map(function (c) {
        return '<button type="button" class="ev-cat-btn' + (selCat === c.id ? ' active' : '') + '" data-ev-cat="' + escHtml(c.id) + '" data-def-block="' + (c.defaultBlocksShift ? '1' : '0') + '">' +
          '<span class="ev-color-dot" style="background:' + escHtml(c.color) + '" aria-hidden="true"></span>' +
          '<span>' + escHtml(c.name) + '</span>' +
          '</button>';
      }).join('') +
      '</div>' +
      '</div>' +
      '<label class="switch-row" style="margin-bottom:10px">' +
      '<span class="row-main"><strong class="row-title">Sự kiện cả ngày</strong></span>' +
      '<input id="ev-all-day" type="checkbox"' + (baseAllDay ? ' checked' : '') + ' />' +
      '</label>' +
      '<div id="ev-time-row" class="btn-row-2" style="margin-bottom:10px"' + (baseAllDay ? ' hidden' : '') + '>' +
      '<div class="field-group" style="margin-bottom:0"><label class="field-label" for="ev-start-time">Bắt đầu</label><input id="ev-start-time" class="field-input tnum" type="time" value="' + escHtml(baseStart) + '" /></div>' +
      '<div class="field-group" style="margin-bottom:0"><label class="field-label" for="ev-end-time">Kết thúc</label><input id="ev-end-time" class="field-input tnum" type="time" value="' + escHtml(baseEnd) + '" /></div>' +
      '</div>' +
      '<div class="btn-row-2" style="margin-bottom:10px">' +
      '<div class="field-group" style="margin-bottom:0"><label class="field-label" for="ev-date">Ngày</label><input id="ev-date" class="field-input tnum" type="date" value="' + escHtml(targetDate) + '" /></div>' +
      '<div class="field-group" style="margin-bottom:0"><label class="field-label" for="ev-repeat">Lặp lại</label><select id="ev-repeat" class="field-input">' +
      '<option value="none"' + (baseRepeat === 'none' ? ' selected' : '') + '>1 lần</option>' +
      '<option value="weekly"' + (baseRepeat === 'weekly' ? ' selected' : '') + '>Hàng tuần</option>' +
      '<option value="monthly"' + (baseRepeat === 'monthly' ? ' selected' : '') + '>Hàng tháng</option>' +
      '</select></div>' +
      '</div>' +
      '<div id="ev-weekly-wrap" class="field-group"' + (baseRepeat === 'weekly' ? '' : ' hidden') + '>' +
      '<span class="field-label">Chọn các thứ lặp lại</span>' +
      '<div class="ev-wd-row">' +
      [1, 2, 3, 4, 5, 6, 7].map(function (w) {
        return '<button type="button" class="ev-wd-btn' + (selWeekdays.has(w) ? ' active' : '') + '" data-ev-wd="' + w + '">' + dayShort[w] + '</button>';
      }).join('') +
      '</div>' +
      '</div>' +
      '<div id="ev-enddate-wrap" class="field-group"' + (baseRepeat !== 'none' ? '' : ' hidden') + '>' +
      '<label class="field-label" for="ev-end-date">Kết thúc lặp (tùy chọn)</label>' +
      '<input id="ev-end-date" class="field-input tnum" type="date" value="' + escHtml(existingEvent && existingEvent.endDate ? existingEvent.endDate : '') + '" />' +
      '</div>' +
      '<div class="field-group"><label class="field-label" for="ev-location">Địa điểm (tùy chọn)</label><input id="ev-location" class="field-input" type="text" value="' + escHtml(existingEvent ? existingEvent.location : '') + '" placeholder="Ví dụ: Phòng A1-201, Online..." /></div>' +
      '<div class="field-group"><label class="field-label" for="ev-note">Ghi chú (tùy chọn)</label><input id="ev-note" class="field-input" type="text" value="' + escHtml(existingEvent ? existingEvent.note : '') + '" placeholder="Ghi nhớ ngắn..." /></div>' +
      '<label class="switch-row" style="margin-bottom:10px">' +
      '<span class="row-main"><strong class="row-title">Chặn trùng ca làm</strong><span class="row-meta">Bật để cảnh báo nếu ca làm trùng khung giờ này</span></span>' +
      '<input id="ev-blocks-shift" type="checkbox"' + (baseBlocks ? ' checked' : '') + ' />' +
      '</label>' +
      '<label class="switch-row" style="margin-bottom:14px">' +
      '<span class="row-main"><strong class="row-title">Ẩn sự kiện này với mẹ</strong><span class="row-meta">Không đồng bộ sự kiện này sang ứng dụng của mẹ</span></span>' +
      '<input id="ev-hide-family" type="checkbox"' + (evHideFamily ? ' checked' : '') + ' />' +
      '</label>' +
      '<div class="' + (isEditEvent ? 'btn-row-2' : '') + '">' +
      (isEditEvent ? '<button type="button" class="btn-soft danger" id="btn-del-event">Xóa sự kiện</button>' : '') +
      '<button type="button" class="btn-primary" style="width:100%" id="btn-save-event">' + (isEditEvent ? 'Lưu thay đổi' : 'Thêm sự kiện') + '</button>' +
      '</div>' +
      '</div>';

    const shiftShortcutHtml = showShiftShortcut
      ? '<div class="btn-row-2 sched-shift-shortcut">' +
        '<button type="button" class="btn-soft" id="btn-sched-to-shift">Chọn ca ngày ' + escHtml(global.TempoWalletUI.fmtDateVi(targetDate)) + '</button>' +
        '<button type="button" class="btn-soft" id="btn-sched-manage-shifts">+ Mẫu ca làm</button>' +
        '</div>'
      : '';

    const modalTitle = isEditCourse
      ? 'Sửa môn học'
      : (isEditEvent ? 'Sửa sự kiện' : 'Thêm lịch mới');

    openModal(modalTitle, modeTabsHtml + periodPaneHtml + timePaneHtml + shiftShortcutHtml, function (body) {
      const periodPane = body.querySelector('#sched-pane-period');
      const timePane = body.querySelector('#sched-pane-time');

      body.querySelectorAll('[data-sched-mode]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          activeMode = btn.getAttribute('data-sched-mode') === 'time' ? 'time' : 'period';
          body.querySelectorAll('[data-sched-mode]').forEach(function (b) {
            const isAct = b === btn;
            b.classList.toggle('active', isAct);
            b.setAttribute('aria-selected', isAct ? 'true' : 'false');
          });
          if (periodPane) periodPane.hidden = activeMode !== 'period';
          if (timePane) timePane.hidden = activeMode !== 'time';
        });
      });

      const shiftBtn = body.querySelector('#btn-sched-to-shift');
      if (shiftBtn) {
        shiftBtn.addEventListener('click', function () {
          const evDateEl = body.querySelector('#ev-date');
          openShiftPickerModal((evDateEl && evDateEl.value) || targetDate);
        });
      }
      const manageShiftBtn = body.querySelector('#btn-sched-manage-shifts');
      if (manageShiftBtn) {
        manageShiftBtn.addEventListener('click', function () {
          global.TempoImporterUI.openImporterModal(openModal, closeModal, showToast, 'shifts', { openAddShift: true });
        });
      }

      // Course pane wiring
      const startPSel = body.querySelector('#crs-start-p');
      const endPSel = body.querySelector('#crs-end-p');
      const bellPrev = body.querySelector('#crs-bell-preview');
      const crsStartIn = body.querySelector('#crs-start-date');
      const crsEndIn = body.querySelector('#crs-end-date');

      function syncBellPreview() {
        if (!bellPrev || !startPSel || !endPSel) return;
        const sp = Number(startPSel.value) || 1;
        let ep = Number(endPSel.value) || sp;
        if (ep < sp) {
          ep = sp;
          endPSel.value = String(ep);
        }
        const lbl = periodTimeRangeLabel(global.TempoStore.getState(), sp, ep);
        bellPrev.innerHTML = lbl
          ? ('Khung giờ quy đổi: <strong>' + escHtml(lbl) + '</strong>')
          : 'Chưa cấu hình khung giờ tiết này';
      }
      if (startPSel) startPSel.addEventListener('change', syncBellPreview);
      if (endPSel) endPSel.addEventListener('change', syncBellPreview);

      function markRangeChip(preset) {
        activeRangePreset = preset;
        body.querySelectorAll('[data-crs-range]').forEach(function (b) {
          b.classList.toggle('active', b.getAttribute('data-crs-range') === preset);
        });
      }

      body.querySelectorAll('[data-crs-range]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          const r = btn.getAttribute('data-crs-range');
          markRangeChip(r);
          if (!crsStartIn || !crsEndIn) return;
          if (r === '1d') {
            crsStartIn.value = targetDate;
            crsEndIn.value = targetDate;
          } else if (r === '4w') {
            crsStartIn.value = monDate;
            crsEndIn.value = addDaysYmd(monDate, 4 * 7 - 1);
          } else if (r === '16w') {
            crsStartIn.value = monDate;
            crsEndIn.value = addDaysYmd(monDate, 16 * 7 - 1);
          }
        });
      });

      if (crsStartIn) crsStartIn.addEventListener('change', function () { markRangeChip('custom'); });
      if (crsEndIn) crsEndIn.addEventListener('change', function () { markRangeChip('custom'); });

      const crsSkipBtn = body.querySelector('#btn-crs-toggle-skip');
      if (crsSkipBtn && existingCourse) {
        crsSkipBtn.addEventListener('click', function () {
          try {
            const res = global.TempoStore.toggleCourseExcludedDate(existingCourse.id, sessionDate);
            closeModal();
            showToast(res.excluded ? 'Đã đánh dấu nghỉ buổi ' + global.TempoWalletUI.fmtDateVi(sessionDate) + '.' : 'Đã khôi phục buổi ' + global.TempoWalletUI.fmtDateVi(sessionDate) + '.');
          } catch (err) {
            showToast(err.message, true);
          }
        });
      }

      body.querySelectorAll('[data-restore-crs-date]').forEach(function (chip) {
        chip.addEventListener('click', function () {
          if (!existingCourse) return;
          const d = chip.getAttribute('data-restore-crs-date');
          try {
            global.TempoStore.toggleCourseExcludedDate(existingCourse.id, d);
            showToast('Đã khôi phục buổi ' + global.TempoWalletUI.fmtDateVi(d) + '.');
            openAddScheduleModal({ courseId: existingCourse.id, date: sessionDate });
          } catch (err) {
            showToast(err.message, true);
          }
        });
      });

      const crsEndEarlyBtn = body.querySelector('#btn-crs-end-early');
      if (crsEndEarlyBtn && existingCourse) {
        crsEndEarlyBtn.addEventListener('click', function () {
          openConfirmModal({
            title: 'Kết thúc môn học sớm',
            message: 'Kết thúc môn "' + existingCourse.name + '" từ ngày ' + global.TempoWalletUI.fmtDateVi(sessionDate) + ' trở đi? Các buổi trước ngày này vẫn được giữ nguyên.',
            confirmLabel: 'Kết thúc môn',
            onConfirm: function () {
              try {
                const res = global.TempoStore.endCourseEarlyFromDate(existingCourse.id, sessionDate);
                showToast('Đã kết thúc môn từ ngày ' + global.TempoWalletUI.fmtDateVi(sessionDate) + ' (buổi cuối đến ' + global.TempoWalletUI.fmtDateVi(res.endDate) + ').');
              } catch (err) {
                showToast(err.message, true);
              }
            },
          });
        });
      }

      const delCourseBtn = body.querySelector('#btn-del-course');
      if (delCourseBtn && existingCourse) {
        delCourseBtn.addEventListener('click', function () {
          openConfirmModal({
            title: 'Xóa môn học',
            message: 'Xóa môn "' + existingCourse.name + '" khỏi thời khóa biểu?',
            confirmLabel: 'Xóa môn học',
            onConfirm: function () {
              global.TempoStore.deleteCourse(existingCourse.id);
              showToast('Đã xóa môn học.');
            },
          });
        });
      }

      const saveCourseBtn = body.querySelector('#btn-save-course');
      if (saveCourseBtn) {
        saveCourseBtn.addEventListener('click', function () {
          const name = body.querySelector('#crs-name').value.trim();
          if (!name) {
            showToast('Vui lòng nhập tên môn học.', true);
            return;
          }
          const sp = Number(startPSel.value) || 1;
          const ep = Number(endPSel.value) || sp;
          const sDate = (crsStartIn && crsStartIn.value) || monDate;
          const eDate = (crsEndIn && crsEndIn.value) || sDate;
          if (ep < sp) {
            showToast('Tiết kết thúc phải lớn hơn hoặc bằng tiết bắt đầu.', true);
            return;
          }
          if (eDate < sDate) {
            showToast('Ngày kết thúc phải sau hoặc bằng ngày bắt đầu.', true);
            return;
          }
          const crsHideEl = body.querySelector('#crs-hide-family');
          const payload = {
            name: name,
            code: body.querySelector('#crs-code').value.trim(),
            room: body.querySelector('#crs-room').value.trim(),
            weekday: Number(body.querySelector('#crs-weekday').value) || 1,
            startPeriod: sp,
            endPeriod: ep,
            startDate: sDate,
            endDate: eDate,
            hideFromFamily: Boolean(crsHideEl && crsHideEl.checked),
          };
          if (isEditCourse) {
            const crsNoteEl = body.querySelector('#crs-session-note');
            if (crsNoteEl) {
              const nextNotes = Object.assign({}, existingCourse.sessionNotes || {});
              const cleanNote = String(crsNoteEl.value || '').trim().slice(0, 240);
              if (cleanNote) nextNotes[sessionDate] = cleanNote;
              else delete nextNotes[sessionDate];
              payload.sessionNotes = nextNotes;
            }
          }
          try {
            if (isEditCourse) global.TempoStore.updateCourse(existingCourse.id, payload);
            else global.TempoStore.addCourse(payload);
            if (global.TempoLucian && typeof global.TempoLucian.playBtnDone === 'function') {
              global.TempoLucian.playBtnDone(saveCourseBtn);
            }
            closeModal();
            showToast(isEditCourse ? 'Đã cập nhật môn học.' : 'Đã thêm môn học mới.');
          } catch (err) {
            showToast(err.message, true);
          }
        });
      }

      // Event pane wiring
      const blocksChk = body.querySelector('#ev-blocks-shift');
      blocksChk.addEventListener('change', function () { userTouchedBlocks = true; });

      body.querySelectorAll('[data-ev-cat]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          selCat = btn.getAttribute('data-ev-cat');
          body.querySelectorAll('[data-ev-cat]').forEach(function (b) {
            b.classList.toggle('active', b === btn);
          });
          if (!userTouchedBlocks) {
            blocksChk.checked = btn.getAttribute('data-def-block') === '1';
          }
        });
      });

      const allDayChk = body.querySelector('#ev-all-day');
      const timeRow = body.querySelector('#ev-time-row');
      allDayChk.addEventListener('change', function () {
        timeRow.hidden = allDayChk.checked;
      });

      const repeatSel = body.querySelector('#ev-repeat');
      const weeklyWrap = body.querySelector('#ev-weekly-wrap');
      const endDateWrap = body.querySelector('#ev-enddate-wrap');
      repeatSel.addEventListener('change', function () {
        weeklyWrap.hidden = repeatSel.value !== 'weekly';
        endDateWrap.hidden = repeatSel.value === 'none';
      });

      body.querySelectorAll('[data-ev-wd]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          const w = Number(btn.getAttribute('data-ev-wd'));
          if (selWeekdays.has(w)) selWeekdays.delete(w);
          else selWeekdays.add(w);
          btn.classList.toggle('active', selWeekdays.has(w));
        });
      });

      const evSkipBtn = body.querySelector('#btn-ev-toggle-skip');
      if (evSkipBtn && existingEvent) {
        evSkipBtn.addEventListener('click', function () {
          try {
            const res = global.TempoStore.toggleEventExcludedDate(existingEvent.id, sessionDate);
            closeModal();
            showToast(res.excluded ? 'Đã đánh dấu bỏ ngày ' + global.TempoWalletUI.fmtDateVi(sessionDate) + '.' : 'Đã khôi phục ngày ' + global.TempoWalletUI.fmtDateVi(sessionDate) + '.');
          } catch (err) {
            showToast(err.message, true);
          }
        });
      }

      body.querySelectorAll('[data-restore-ev-date]').forEach(function (chip) {
        chip.addEventListener('click', function () {
          if (!existingEvent) return;
          const d = chip.getAttribute('data-restore-ev-date');
          try {
            global.TempoStore.toggleEventExcludedDate(existingEvent.id, d);
            showToast('Đã khôi phục ngày ' + global.TempoWalletUI.fmtDateVi(d) + '.');
            openAddScheduleModal({ eventId: existingEvent.id, mode: 'time', date: sessionDate });
          } catch (err) {
            showToast(err.message, true);
          }
        });
      });

      const delBtn = body.querySelector('#btn-del-event');
      if (delBtn && existingEvent) {
        delBtn.addEventListener('click', function () {
          global.TempoStore.deleteCustomEvent(existingEvent.id);
          closeModal();
          showToast('Đã xóa sự kiện.');
        });
      }

      body.querySelector('#btn-save-event').addEventListener('click', function () {
        const title = body.querySelector('#ev-title').value.trim();
        if (!title) {
          showToast('Vui lòng nhập tên sự kiện.', true);
          return;
        }
        const allDay = allDayChk.checked;
        const startMin = allDay ? 0 : parseHmSimple(body.querySelector('#ev-start-time').value, 540);
        const endMin = allDay ? 0 : Math.max(startMin, parseHmSimple(body.querySelector('#ev-end-time').value, startMin + 60));
        const repeat = repeatSel.value;
        const date = body.querySelector('#ev-date').value || state.today;
        const endDate = repeat !== 'none' ? (body.querySelector('#ev-end-date').value || null) : null;
        const evHideEl = body.querySelector('#ev-hide-family');
        const payload = {
          title: title,
          category: selCat,
          date: date,
          endDate: endDate,
          repeat: repeat,
          weekdays: repeat === 'weekly' ? Array.from(selWeekdays) : [],
          allDay: allDay,
          startMin: startMin,
          endMin: endMin,
          location: body.querySelector('#ev-location').value.trim(),
          note: body.querySelector('#ev-note').value.trim(),
          blocksShift: blocksChk.checked,
          hideFromFamily: Boolean(evHideEl && evHideEl.checked),
        };
        if (isEditEvent) {
          const evNoteEl = body.querySelector('#ev-session-note');
          if (evNoteEl) {
            const nextNotes = Object.assign({}, existingEvent.sessionNotes || {});
            const cleanNote = String(evNoteEl.value || '').trim().slice(0, 240);
            if (cleanNote) nextNotes[sessionDate] = cleanNote;
            else delete nextNotes[sessionDate];
            payload.sessionNotes = nextNotes;
          }
        }
        try {
          if (isEditEvent) global.TempoStore.updateCustomEvent(existingEvent.id, payload);
          else global.TempoStore.addCustomEvent(payload);
          const saveBtn = body.querySelector('#btn-save-event');
          if (saveBtn && global.TempoLucian && typeof global.TempoLucian.playBtnDone === 'function') {
            global.TempoLucian.playBtnDone(saveBtn);
          }
          closeModal();
          showToast(isEditEvent ? 'Đã cập nhật sự kiện.' : 'Đã thêm sự kiện mới.');
        } catch (err) {
          showToast(err.message, true);
        }
      });
    });
  }

  function openCustomEventModal(eventId, defaultDateYmd) {
    openAddScheduleModal({
      eventId: eventId || undefined,
      mode: 'time',
      date: defaultDateYmd,
    });
  }

  function openQuickScheduleActionSheet(dateYmd) {
    const curState = global.TempoStore.getState();
    const targetDate = dateYmd || curState.today;
    if (curState.enableShiftWork === false) {
      openAddScheduleModal({ date: targetDate });
      return;
    }
    const html =
      '<div class="quick-sheet-list">' +
      '<button type="button" class="quick-sheet-btn" id="qs-add-event">' +
      '<strong>+ Thêm lịch mới</strong>' +
      '<span>Theo tiết học (môn học) hoặc theo thời gian (sự kiện)</span>' +
      '</button>' +
      '<button type="button" class="quick-sheet-btn" id="qs-pick-shift">' +
      '<strong>Đăng ký / Đổi ca làm</strong>' +
      '<span>Áp dụng cho ngày ' + escHtml(global.TempoWalletUI.fmtDateVi(targetDate)) + '</span>' +
      '</button>' +
      '<button type="button" class="quick-sheet-btn" id="qs-manage-shifts">' +
      '<strong>Tạo / Sửa mẫu ca làm</strong>' +
      '<span>Thêm khung giờ ca riêng, tính lương cố định hoặc theo giờ</span>' +
      '</button>' +
      '<button type="button" class="quick-sheet-btn" id="qs-scan-ocr">' +
      '<strong>Quét ảnh TKB / Nhập lịch trường</strong>' +
      '<span>Ảnh chụp màn hình, .ics, CSV hoặc cổng trường</span>' +
      '</button>' +
      '</div>';

    openModal('Thêm lịch nhanh', html, function (body) {
      body.querySelector('#qs-add-event').addEventListener('click', function () {
        openAddScheduleModal({ date: targetDate });
      });
      body.querySelector('#qs-pick-shift').addEventListener('click', function () {
        openShiftPickerModal(targetDate);
      });
      body.querySelector('#qs-manage-shifts').addEventListener('click', function () {
        global.TempoImporterUI.openImporterModal(openModal, closeModal, showToast, 'shifts', { openAddShift: true });
      });
      body.querySelector('#qs-scan-ocr').addEventListener('click', function () {
        global.TempoImporterUI.openImporterModal(openModal, closeModal, showToast, 'ocr');
      });
    });
  }

  function openPaydayAdjModal(paydayYmd) {
    const pd = String(paydayYmd || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(pd)) return;
    const ov = (global.TempoStore.getState().paydayOverrides || []).find(function (p) { return p.payday === pd; });
    const curAdj = ov ? ov.adjustment || 0 : 0;
    openModal(
      'Thưởng / Phạt kỳ lương (' + global.TempoWalletUI.fmtDateVi(pd) + ')',
      '<div class="field-group"><label class="field-label" for="adj-val">Số tiền cộng thêm (+) hoặc trừ (-) (đ)</label><input id="adj-val" class="field-input tnum" type="number" step="10000" value="' + escHtml(curAdj) + '" /></div>' +
      '<button type="button" class="btn-primary" id="btn-save-adj">Lưu điều chỉnh</button>',
      function (body) {
        body.querySelector('#btn-save-adj').addEventListener('click', function () {
          global.TempoStore.setPaydayAdjustment(pd, Number(body.querySelector('#adj-val').value) || 0);
          closeModal();
          showToast('Đã cập nhật điều chỉnh lương.');
        });
      }
    );
  }

  function openFundModal(existingFund) {
    const isEdit = !!existingFund;
    const today = global.TempoStore.getState().today;
    openModal(
      isEdit ? 'Chỉnh sửa quỹ' : 'Thêm quỹ mục tiêu mới',
      '<div class="field-group"><label class="field-label" for="fund-name">Tên quỹ</label><input id="fund-name" class="field-input" type="text" placeholder="Ví dụ: Quỹ Sửa xe, Quỹ Quà Tết..." value="' + escHtml(isEdit ? existingFund.name : '') + '" /></div>' +
      '<div class="field-group"><label class="field-label" for="fund-amt">Số tiền mục tiêu (đ)</label><input id="fund-amt" class="field-input tnum" type="number" min="0" step="10000" value="' + escHtml(isEdit ? existingFund.budget : 300000) + '" /></div>' +
      '<div class="field-group"><label class="field-label" for="fund-date">Ngày dự kiến sử dụng</label><input id="fund-date" class="field-input tnum" type="date" value="' + escHtml(isEdit ? existingFund.targetDate : today) + '" /></div>' +
      '<button type="button" class="btn-primary" id="btn-save-fund">' + (isEdit ? 'Lưu thay đổi' : 'Tạo quỹ mới') + '</button>',
      function (body) {
        body.querySelector('#btn-save-fund').addEventListener('click', function () {
          try {
            const payload = {
              name: body.querySelector('#fund-name').value,
              targetAmount: Number(body.querySelector('#fund-amt').value) || 0,
              targetDate: body.querySelector('#fund-date').value,
            };
            if (isEdit) {
              global.TempoStore.updateCustomFund(existingFund.id, payload);
              showToast('Đã cập nhật quỹ.');
            } else {
              global.TempoStore.addCustomFund(payload);
              showToast('Đã thêm quỹ mới.');
            }
            closeModal();
          } catch (err) {
            showToast(err.message, true);
          }
        });
      }
    );
  }

  function openTransferModal() {
    let trScope = 'wallet';
    const w = global.TempoStore.getState().wallets;
    const html =
      '<div class="seg-control" style="margin-bottom:12px">' +
      '<button type="button" class="seg-btn active" data-tr-scope="wallet">Giữa 2 ngăn ví</button>' +
      '<button type="button" class="seg-btn" data-tr-scope="channel">Bank ↔ Tiền mặt</button>' +
      '</div>' +
      '<div id="tr-balance-hint" class="debt-preview-box tnum" style="margin-bottom:10px"></div>' +
      '<div class="field-group"><label class="field-label" for="tr-dir">Chiều chuyển</label><select id="tr-dir" class="field-input"></select></div>' +
      '<div class="field-group"><label class="field-label" for="tr-amt">Số tiền (đ)</label><input id="tr-amt" class="field-input tnum" type="number" min="1000" step="1000" placeholder="Ví dụ: 200000" /></div>' +
      '<button type="button" class="btn-primary" id="btn-confirm-transfer">Thực hiện chuyển</button>';

    openModal('Chuyển tiền & Rút / Nạp', html, function (body) {
      const dirEl = body.querySelector('#tr-dir');
      const hintEl = body.querySelector('#tr-balance-hint');
      function syncScope() {
        if (trScope === 'channel') {
          dirEl.innerHTML =
            '<option value="bank">Ngân hàng -> Tiền mặt (Rút tiền)</option>' +
            '<option value="cash">Tiền mặt -> Ngân hàng (Nạp tiền)</option>';
          hintEl.innerHTML = 'Ngân hàng: <strong>' + escHtml(global.TempoWalletUI.fmtMoney(w.bankBalance || 0)) + '</strong> · Tiền mặt: <strong>' + escHtml(global.TempoWalletUI.fmtMoney(w.cashBalance || 0)) + '</strong>';
        } else {
          dirEl.innerHTML =
            '<option value="spendable">Ví Tiêu Xài -> Hũ Khóa Trả Nợ</option>' +
            '<option value="vault">Hũ Khóa Trả Nợ -> Ví Tiêu Xài</option>';
          hintEl.innerHTML = 'Ví Tiêu Xài: <strong>' + escHtml(global.TempoWalletUI.fmtMoney(w.spendableBalance || 0)) + '</strong> · Hũ Nợ: <strong>' + escHtml(global.TempoWalletUI.fmtMoney(w.debtVaultBalance || 0)) + '</strong>';
        }
      }
      syncScope();
      body.querySelectorAll('[data-tr-scope]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          trScope = btn.getAttribute('data-tr-scope') === 'channel' ? 'channel' : 'wallet';
          body.querySelectorAll('[data-tr-scope]').forEach(function (b) { b.classList.toggle('active', b === btn); });
          syncScope();
        });
      });
      body.querySelector('#btn-confirm-transfer').addEventListener('click', function () {
        try {
          const amt = Number(body.querySelector('#tr-amt').value) || 0;
          if (trScope === 'channel') {
            global.TempoStore.transferChannels({ from: dirEl.value, amount: amt });
            closeModal();
            showToast(dirEl.value === 'bank' ? 'Đã rút tiền mặt từ Ngân hàng.' : 'Đã nạp tiền mặt vào Ngân hàng.');
          } else {
            global.TempoStore.transferWallets({ from: dirEl.value, amount: amt });
            closeModal();
            showToast('Đã chuyển số dư giữa 2 ngăn ví.');
          }
        } catch (err) {
          showToast(err.message, true);
        }
      });
    });
  }

  function openAddDebtModal() {
    openQuickTxModal(null, 'debt');
  }

  function openDisburseModal(cfg) {
    const state = global.TempoStore.getState();
    const o = cfg || {};

    if (o.kind === 'momo') {
      const loan = state.momoLoan;
      if (!loan || !loan.enabled) {
        showToast('Hãy bật ' + global.TempoStore.getLoanPackageName(state) + ' trước khi giải ngân.', true);
        return;
      }
      if (loan.disbursed) {
        const wlDisb = global.TempoStore.getWalletLabels(state);
        const pkgDisb = global.TempoStore.getLoanPackageName(state);
        const wLabel = loan.disburseTarget === 'spendable' ? wlDisb.spendable : wlDisb.vault;
        const mLabel = loan.disburseMethod === 'cash' ? 'Tiền mặt' : 'Ngân hàng';
        openConfirmModal({
          title: 'Hoàn tác giải ngân ' + pkgDisb,
          messageHtml: 'Hoàn tác giải ngân <strong>' + escHtml(global.TempoWalletUI.fmtMoney(loan.principal)) + '</strong>? Hệ thống sẽ trừ lại từ <strong>' + escHtml(wLabel) + '</strong> (' + escHtml(mLabel) + ') và xóa giao dịch giải ngân liên kết.',
          confirmLabel: 'Xác nhận hoàn tác',
          onConfirm: function () {
            global.TempoStore.toggleMomoDisbursed();
            showToast('Đã hoàn tác giải ngân ' + global.TempoStore.getLoanPackageName(state) + '.');
          },
        });
        return;
      }

      const defWallet = loan.disburseTarget === 'spendable' ? 'spendable' : 'vault';
      const defMethod = loan.disburseMethod === 'cash' ? 'cash' : 'bank';
      const defDate = (/^\d{4}-\d{2}-\d{2}$/.test(String(loan.disburseDate || ''))) ? loan.disburseDate : state.today;
      const html =
        '<div class="debt-preview-box tnum" style="margin-bottom:12px">' +
        '<div><strong>' + escHtml(global.TempoStore.getLoanPackageName(state)) + ' (' + escHtml(loan.months) + ' kỳ)</strong></div>' +
        '<div class="card-sub">Số tiền giải ngân: <strong class="text-emerald">' + escHtml(global.TempoWalletUI.fmtMoney(loan.principal)) + '</strong> · Đóng ' + escHtml(global.TempoWalletUI.fmtMoney(loan.monthlyPayment)) + '/tháng</div>' +
        '</div>' +
        '<div class="field-group"><label class="field-label" for="disb-wallet">Ví nhận tiền</label>' +
        '<select id="disb-wallet" class="field-input">' +
        '<option value="vault"' + (defWallet === 'vault' ? ' selected' : '') + '>' + escHtml(global.TempoStore.getWalletLabels(state).vault) + ' (đang có ' + escHtml(global.TempoWalletUI.fmtMoney(state.wallets.debtVaultBalance)) + ')</option>' +
        '<option value="spendable"' + (defWallet === 'spendable' ? ' selected' : '') + '>' + escHtml(global.TempoStore.getWalletLabels(state).spendable) + ' (đang có ' + escHtml(global.TempoWalletUI.fmtMoney(state.wallets.spendableBalance)) + ')</option>' +
        '</select></div>' +
        '<div class="field-group"><label class="field-label" for="disb-method">Kênh nhận tiền</label>' +
        '<select id="disb-method" class="field-input">' +
        '<option value="bank"' + (defMethod === 'bank' ? ' selected' : '') + '>Ngân hàng / Ví điện tử (đang có ' + escHtml(global.TempoWalletUI.fmtMoney(state.wallets.bankBalance || 0)) + ')</option>' +
        '<option value="cash"' + (defMethod === 'cash' ? ' selected' : '') + '>Tiền mặt (đang có ' + escHtml(global.TempoWalletUI.fmtMoney(state.wallets.cashBalance || 0)) + ')</option>' +
        '</select></div>' +
        '<div class="field-group"><label class="field-label" for="disb-date">Ngày giải ngân</label>' +
        '<input id="disb-date" class="field-input tnum" type="date" value="' + escHtml(defDate) + '" /></div>' +
        '<button type="button" class="btn-primary" id="btn-confirm-disburse">Xác nhận giải ngân ' + escHtml(global.TempoWalletUI.fmtMoney(loan.principal)) + '</button>';

      openModal('Giải ngân ' + global.TempoStore.getLoanPackageName(state), html, function (body) {
        bindStoreClick(body.querySelector('#btn-confirm-disburse'), function () {
          const confirmBtn = body.querySelector('#btn-confirm-disburse');
          const walletTarget = body.querySelector('#disb-wallet').value === 'spendable' ? 'spendable' : 'vault';
          const method = body.querySelector('#disb-method').value === 'cash' ? 'cash' : 'bank';
          const dtVal = body.querySelector('#disb-date').value;
          const disburseDate = /^\d{4}-\d{2}-\d{2}$/.test(dtVal) ? dtVal : defDate;
          const runDisburse = function () {
            global.TempoStore.toggleMomoDisbursed({
              walletTarget: walletTarget,
              method: method,
              disburseDate: disburseDate,
            });
            closeModal();
            showToast('Đã giải ngân ' + global.TempoWalletUI.fmtMoney(loan.principal) + ' vào ' + (walletTarget === 'spendable' ? 'Ví Tiêu Xài' : 'Hũ Nợ') + '.');
          };
          if (global.TempoLucian && typeof global.TempoLucian.playBtnDone === 'function') {
            global.TempoLucian.playBtnDone(confirmBtn, runDisburse, { onError: function (err) { showToast(err.message, true); } });
          } else {
            runDisburse();
          }
        });
      });
      return;
    }

    const item = (state.debts || []).find(function (d) { return d.id === o.debtId; });
    if (!item) return;
    const targets = item.groupId
      ? state.debts.filter(function (d) { return d.groupId === item.groupId && d.isPlanned; })
      : [item];
    const activeTargets = targets.length > 0 ? targets : [item];
    const groupPrincipal = activeTargets.reduce(function (sum, d) { return sum + (Number(d.principal) || 0); }, 0);
    const metrics = global.TempoStore.getDebtMetrics(item);
    const defaultAmt = groupPrincipal > 0 ? groupPrincipal : metrics.remaining;
    let addPrincipalOn = defaultAmt > 0;

    const html =
      '<div class="debt-preview-box tnum" style="margin-bottom:12px">' +
      '<div><strong>' + escHtml(item.title) + '</strong></div>' +
      '<div class="card-sub">' + (activeTargets.length > 1 ? 'Chuỗi ' + escHtml(activeTargets.length) + ' kỳ dự kiến · ' : '') + 'Tổng gốc/nợ: <strong class="text-emerald">' + escHtml(global.TempoWalletUI.fmtMoney(defaultAmt)) + '</strong></div>' +
      '</div>' +
      '<div class="clean-row" style="padding:4px 0 10px">' +
      '<span class="card-sub">Cộng tiền giải ngân vào số dư ví</span>' +
      '<button type="button" id="disb-credit-toggle" class="switch-pill ' + (addPrincipalOn ? 'on' : '') + '" role="switch" aria-checked="' + (addPrincipalOn ? 'true' : 'false') + '" aria-label="Cộng tiền giải ngân vào ví"></button>' +
      '</div>' +
      '<div id="disb-credit-fields"' + (addPrincipalOn ? '' : ' hidden') + '>' +
      '<div class="field-group"><label class="field-label" for="disb-amount">Số tiền giải ngân nhận về (đ)</label>' +
      '<input id="disb-amount" class="field-input tnum" type="number" min="0" step="1000" value="' + escHtml(defaultAmt) + '" /></div>' +
      '<div class="field-group"><label class="field-label" for="disb-wallet">Ví nhận tiền</label>' +
      '<select id="disb-wallet" class="field-input">' +
      '<option value="vault">Hũ Khóa Trả Nợ (đang có ' + escHtml(global.TempoWalletUI.fmtMoney(state.wallets.debtVaultBalance)) + ')</option>' +
      '<option value="spendable">Ví Tiêu Xài (đang có ' + escHtml(global.TempoWalletUI.fmtMoney(state.wallets.spendableBalance)) + ')</option>' +
      '</select></div>' +
      '<div class="field-group"><label class="field-label" for="disb-method">Kênh nhận tiền</label>' +
      '<select id="disb-method" class="field-input">' +
      '<option value="bank">Ngân hàng / Ví điện tử (đang có ' + escHtml(global.TempoWalletUI.fmtMoney(state.wallets.bankBalance || 0)) + ')</option>' +
      '<option value="cash">Tiền mặt (đang có ' + escHtml(global.TempoWalletUI.fmtMoney(state.wallets.cashBalance || 0)) + ')</option>' +
      '</select></div>' +
      '<div class="field-group"><label class="field-label" for="disb-date">Ngày giải ngân</label>' +
      '<input id="disb-date" class="field-input tnum" type="date" value="' + escHtml(state.today) + '" /></div>' +
      '</div>' +
      '<button type="button" class="btn-primary" id="btn-confirm-disburse">' + (addPrincipalOn ? 'Xác nhận giải ngân' : 'Chuyển thành nợ thực tế') + '</button>';

    openModal('Giải ngân khoản dự kiến', html, function (body) {
      const toggleBtn = body.querySelector('#disb-credit-toggle');
      const fieldsWrap = body.querySelector('#disb-credit-fields');
      const confirmBtn = body.querySelector('#btn-confirm-disburse');
      toggleBtn.addEventListener('click', function () {
        addPrincipalOn = !addPrincipalOn;
        toggleBtn.classList.toggle('on', addPrincipalOn);
        toggleBtn.setAttribute('aria-checked', addPrincipalOn ? 'true' : 'false');
        fieldsWrap.hidden = !addPrincipalOn;
        confirmBtn.textContent = addPrincipalOn ? 'Xác nhận giải ngân' : 'Chuyển thành nợ thực tế';
      });
      bindStoreClick(confirmBtn, function () {
        const amt = Math.max(0, Math.round(Number(body.querySelector('#disb-amount').value) || 0));
        const walletTarget = body.querySelector('#disb-wallet').value === 'spendable' ? 'spendable' : 'vault';
        const method = body.querySelector('#disb-method').value === 'cash' ? 'cash' : 'bank';
        const dtVal = body.querySelector('#disb-date').value;
        const disburseDate = /^\d{4}-\d{2}-\d{2}$/.test(dtVal) ? dtVal : state.today;
        global.TempoStore.activatePlannedDebt(item.id, {
          addPrincipal: addPrincipalOn && amt > 0,
          amount: amt,
          walletTarget: walletTarget,
          method: method,
          disburseDate: disburseDate,
        });
        closeModal();
        showToast(addPrincipalOn && amt > 0
          ? 'Đã giải ngân ' + global.TempoWalletUI.fmtMoney(amt) + ' vào ' + (walletTarget === 'spendable' ? 'Ví Tiêu Xài' : 'Hũ Nợ') + '.'
          : 'Đã chuyển khoản dự kiến thành nợ thực tế.');
      });
    });
  }

  function openMomoLoanModal() {
    const state = global.TempoStore.getState();
    const loan = state.momoLoan;
    const pkgName = global.TempoStore.getLoanPackageName(state);
    const wLabels = global.TempoStore.getWalletLabels(state);
    let enabledOn = Boolean(loan.enabled);

    const presets = [
      { label: 'Không vay', enabled: false, principal: 0, months: 0, pmt: 0 },
      { label: '3tr / 3T', enabled: true, principal: 3000000, months: 3, pmt: 1166000 },
      { label: '4tr / 4T', enabled: true, principal: 4000000, months: 4, pmt: 1200000 },
      { label: '5tr / 5T', enabled: true, principal: 5000000, months: 5, pmt: 1240000 },
      { label: '6tr / 6T', enabled: true, principal: 6000000, months: 6, pmt: 1280000 },
    ];

    let instHtml = '';
    if (loan.enabled && loan.months > 0) {
      for (let k = 1; k <= loan.months; k += 1) {
        const paid = (loan.paidInstallments || []).indexOf(k) !== -1;
        const dueYmd = global.TempoStore.addMonthsSameDayYmd(loan.disburseDate, k);
        instHtml += (
          '<div class="clean-row">' +
          '<div class="row-main"><div class="row-title ' + (paid ? 'paid' : '') + '">Kỳ ' + escHtml(k) + '/' + escHtml(loan.months) + '</div><div class="row-meta tnum">Hạn ' + escHtml(global.TempoWalletUI.fmtDateVi(dueYmd)) + '</div></div>' +
          '<div class="row-right">' +
          '<span class="row-amount tnum">' + escHtml(global.TempoWalletUI.fmtMoney(loan.monthlyPayment)) + '</span>' +
          '<button type="button" class="check-pill-btn chip-xs ' + (paid ? 'paid' : '') + '" data-ml-inst-k="' + escHtml(k) + '">' +
          (paid ? 'Đã trả' : 'Đánh dấu trả') +
          '</button>' +
          '</div>' +
          '</div>'
        );
      }
    }

    const html =
      '<div class="clean-row" style="padding:2px 0 10px">' +
      '<div><strong>Kích hoạt ' + escHtml(pkgName) + '</strong><div class="card-sub">Dùng để mô phỏng và giải ngân nhanh</div></div>' +
      '<button type="button" id="ml-enabled" class="switch-pill ' + (enabledOn ? 'on' : '') + '" role="switch" aria-checked="' + (enabledOn ? 'true' : 'false') + '" aria-label="Bật tắt gói vay trả góp"></button>' +
      '</div>' +
      '<div class="field-group"><label class="field-label" for="ml-name">Tên gói vay</label>' +
      '<input id="ml-name" class="field-input" type="text" placeholder="Ví dụ: Vay trả góp ngân hàng / MoMo" value="' + escHtml(pkgName) + '" /></div>' +
      '<div class="pill-row" style="margin-bottom:12px">' +
      presets.map(function (p) {
        const isActive = p.enabled ? (enabledOn && loan.principal === p.principal && loan.months === p.months) : !enabledOn;
        return '<button type="button" class="chip-pill chip-xs ' + (isActive ? 'active' : '') + '" data-ml-preset="1" data-enabled="' + (p.enabled ? '1' : '0') + '" data-principal="' + escHtml(p.principal) + '" data-months="' + escHtml(p.months) + '" data-pmt="' + escHtml(p.pmt) + '">' + escHtml(p.label) + '</button>';
      }).join('') +
      '</div>' +
      '<div class="btn-row-2">' +
      '<div class="field-group"><label class="field-label" for="ml-principal">Số tiền gốc vay (đ)</label>' +
      '<input id="ml-principal" class="field-input tnum" type="number" min="0" step="100000" value="' + escHtml(loan.principal || 0) + '" /></div>' +
      '<div class="field-group"><label class="field-label" for="ml-months">Số kỳ (tháng)</label>' +
      '<input id="ml-months" class="field-input tnum" type="number" min="1" max="36" value="' + escHtml(loan.months || 5) + '" /></div>' +
      '</div>' +
      '<div class="btn-row-2">' +
      '<div class="field-group"><label class="field-label" for="ml-pmt">Mức đóng / tháng (đ)</label>' +
      '<input id="ml-pmt" class="field-input tnum" type="number" min="0" step="1000" value="' + escHtml(loan.monthlyPayment || 0) + '" /></div>' +
      '<div class="field-group"><label class="field-label" for="ml-date">Ngày giải ngân</label>' +
      '<input id="ml-date" class="field-input tnum" type="date" value="' + escHtml(loan.disburseDate || state.today) + '" /></div>' +
      '</div>' +
      (loan.disbursed ? '' :
        '<div class="field-group"><label class="field-label" for="ml-target">Ví nhận giải ngân dự kiến</label>' +
        '<select id="ml-target" class="field-input"><option value="vault">' + escHtml(wLabels.vault) + '</option>' +
        '<option value="spendable"' + (loan.disburseTarget === 'spendable' ? ' selected' : '') + '>' + escHtml(wLabels.spendable) + '</option></select></div>') +
      '<div class="btn-row-2" style="margin-top:4px">' +
      '<button type="button" class="btn-primary" id="btn-save-momo-loan">Lưu gói vay</button>' +
      (loan.enabled
        ? '<button type="button" class="btn-soft ' + (loan.disbursed ? '' : 'emerald') + '" id="btn-ml-disburse">' + (loan.disbursed ? 'Hoàn tác giải ngân' : 'Giải ngân ngay') + '</button>'
        : '') +
      '</div>' +
      (instHtml
        ? '<div class="drawer-head" style="margin-top:14px"><span class="field-label">Danh sách kỳ đóng (' + escHtml(loan.months) + ' kỳ)</span></div><div class="clean-list momo-modal-inst-list">' + instHtml + '</div>'
        : '');

    openModal('Chỉnh ' + pkgName, html, function (body) {
      const enabledBtn = body.querySelector('#ml-enabled');
      const nameEl = body.querySelector('#ml-name');
      const prinEl = body.querySelector('#ml-principal');
      const monthsEl = body.querySelector('#ml-months');
      const pmtEl = body.querySelector('#ml-pmt');
      const dateEl = body.querySelector('#ml-date');
      const presetBtns = body.querySelectorAll('[data-ml-preset]');

      function syncSwitchUi() {
        enabledBtn.classList.toggle('on', enabledOn);
        enabledBtn.setAttribute('aria-checked', enabledOn ? 'true' : 'false');
      }

      enabledBtn.addEventListener('click', function () {
        enabledOn = !enabledOn;
        syncSwitchUi();
      });

      presetBtns.forEach(function (b) {
        b.addEventListener('click', function () {
          const isEn = b.getAttribute('data-enabled') === '1';
          enabledOn = isEn;
          syncSwitchUi();
          if (isEn) {
            prinEl.value = b.getAttribute('data-principal') || '0';
            monthsEl.value = b.getAttribute('data-months') || '1';
            pmtEl.value = b.getAttribute('data-pmt') || '0';
          }
          presetBtns.forEach(function (other) { other.classList.remove('active'); });
          b.classList.add('active');
        });
      });

      bindStoreClick(body.querySelector('#btn-save-momo-loan'), function () {
        const nextPrincipal = Math.max(0, Math.round(Number(prinEl.value) || 0));
        const nextMonths = Math.max(1, Math.min(36, Math.round(Number(monthsEl.value) || 1)));
        const nextPmt = Math.max(0, Math.round(Number(pmtEl.value) || 0));
        const nextName = nameEl && nameEl.value.trim() ? nameEl.value.trim() : 'Gói vay trả góp';
        const patch = {
          enabled: enabledOn,
          packageName: nextName,
          principal: nextPrincipal,
          months: nextMonths,
          monthlyPayment: nextPmt,
        };
        if (/^\d{4}-\d{2}-\d{2}$/.test(dateEl.value)) {
          patch.disburseDate = dateEl.value;
        }
        const target = body.querySelector('#ml-target');
        if (target) patch.disburseTarget = target.value;
        global.TempoStore.updateMomoLoan(patch);
        closeModal();
        showToast('Đã lưu ' + nextName + '.');
      });

      const disbBtn = body.querySelector('#btn-ml-disburse');
      if (disbBtn) {
        disbBtn.addEventListener('click', function () {
          openDisburseModal({ kind: 'momo' });
        });
      }

      body.querySelectorAll('[data-ml-inst-k]').forEach(function (b) {
        b.addEventListener('click', function () {
          try {
            global.TempoStore.toggleMomoInstallment(Number(b.getAttribute('data-ml-inst-k')));
            openMomoLoanModal();
          } catch (err) {
            showToast(err.message, true);
          }
        });
      });
    });
  }

  function defaultDueForSource(src, dt) {
    if (src === 'momo_vts') return global.TempoStore.calcMomoVtsDueDate(dt);
    if (src === 'spaylater') return global.TempoStore.calcSpayLaterDueDate(dt);
    return global.TempoStore.calcTikTokPayLaterDueDate(dt);
  }

  function openEditDebtModal(debtId) {
    const state = global.TempoStore.getState();
    const d = state.debts.find(function (x) { return x.id === debtId; });
    if (!d) return;
    const m = global.TempoStore.getDebtMetrics(d);
    let plannedOn = Boolean(d.isPlanned);
    const minAmt = Math.max(m.paidAmount, m.subSum);

    const html =
      '<div class="field-group"><label class="field-label" for="ed-debt-title">Tên khoản nợ</label><input id="ed-debt-title" class="field-input" type="text" value="' + escHtml(d.title) + '" /></div>' +
      '<div class="btn-row-2">' +
      '<div class="field-group"><label class="field-label" for="ed-debt-src">Nguồn</label><select id="ed-debt-src" class="field-input">' +
      global.TempoStore.getDebtSources(state).filter(function (sc) { return !sc.hidden || sc.id === d.source; }).map(function (sc) {
        return '<option value="' + escHtml(sc.id) + '"' + (d.source === sc.id ? ' selected' : '') + '>' + escHtml(sc.label) + '</option>';
      }).join('') +
      '</select></div>' +
      '<div class="field-group"><label class="field-label" for="ed-debt-due">Hạn đóng</label><input id="ed-debt-due" class="field-input tnum" type="date" value="' + escHtml(d.dueDate) + '" /></div>' +
      '</div>' +
      '<div class="field-group"><label class="field-label" for="ed-debt-amt">Tổng tiền khoản nợ (tối thiểu ' + escHtml(global.TempoWalletUI.fmtMoney(minAmt)) + ')</label>' +
      '<input id="ed-debt-amt" class="field-input tnum" type="number" min="' + escHtml(minAmt) + '" step="1000" value="' + escHtml(m.total) + '" />' +
      '<div class="pill-row quick-delta-row" style="margin-top:4px">' +
      [-100000, -50000, 50000, 100000].map(function (delta) {
        return '<button type="button" class="chip-pill chip-xs tnum" data-ed-delta="' + escHtml(delta) + '">' + (delta > 0 ? '+' : '') + escHtml(delta / 1000) + 'k</button>';
      }).join('') +
      '</div></div>' +
      '<div class="btn-row-2">' +
      '<div class="field-group"><label class="field-label" for="ed-debt-rate">Lãi suất (%)</label><input id="ed-debt-rate" class="field-input tnum" type="number" min="0" step="0.1" value="' + escHtml(d.interestRate || 0) + '" /></div>' +
      '<div class="field-group"><label class="field-label" for="ed-debt-fee">Phí thu hộ/kỳ (đ)</label><input id="ed-debt-fee" class="field-input tnum" type="number" min="0" step="1000" value="' + escHtml(d.feePerPeriod || 0) + '" /></div>' +
      '</div>' +
      '<div class="clean-row" style="padding:6px 0 10px">' +
      '<span class="card-sub">Đánh dấu là khoản dự kiến (chưa giải ngân)</span>' +
      '<button type="button" id="ed-debt-planned" class="switch-pill ' + (plannedOn ? 'on' : '') + '" role="switch" aria-checked="' + (plannedOn ? 'true' : 'false') + '"></button>' +
      '</div>' +
      '<div class="field-group"><label class="field-label" for="ed-debt-note">Ghi chú</label><input id="ed-debt-note" class="field-input" type="text" value="' + escHtml(d.note) + '" /></div>' +
      '<button type="button" class="btn-primary" id="btn-save-edit-debt">Lưu điều chỉnh</button>' +
      (d.groupId ? '<button type="button" class="btn-soft danger" style="width:100%;margin-top:8px" id="btn-del-debt-group">Xóa cả chuỗi trả góp cùng nhóm</button>' : '');

    openModal('Điều chỉnh khoản nợ', html, function (body) {
      const amtEl = body.querySelector('#ed-debt-amt');
      const plBtn = body.querySelector('#ed-debt-planned');
      body.querySelectorAll('[data-ed-delta]').forEach(function (b) {
        b.addEventListener('click', function () {
          const cur = Number(amtEl.value) || 0;
          const next = Math.max(minAmt, cur + Number(b.getAttribute('data-ed-delta')));
          amtEl.value = String(next);
        });
      });
      plBtn.addEventListener('click', function () {
        plannedOn = !plannedOn;
        plBtn.classList.toggle('on', plannedOn);
        plBtn.setAttribute('aria-checked', plannedOn ? 'true' : 'false');
      });
      body.querySelector('#btn-save-edit-debt').addEventListener('click', function () {
        try {
          global.TempoStore.updateDebtItem(debtId, {
            title: body.querySelector('#ed-debt-title').value,
            source: body.querySelector('#ed-debt-src').value,
            dueDate: body.querySelector('#ed-debt-due').value,
            amount: Number(amtEl.value) || 0,
            interestRate: Number(body.querySelector('#ed-debt-rate').value) || 0,
            feePerPeriod: Number(body.querySelector('#ed-debt-fee').value) || 0,
            isPlanned: plannedOn,
            note: body.querySelector('#ed-debt-note').value,
          });
          closeModal();
          showToast('Đã cập nhật khoản nợ.');
        } catch (err) {
          showToast(err.message, true);
        }
      });
      const delGrpBtn = body.querySelector('#btn-del-debt-group');
      if (delGrpBtn) {
        delGrpBtn.addEventListener('click', function () {
          global.TempoStore.deleteDebtGroup(d.groupId);
          closeModal();
          showToast('Đã xóa cả chuỗi trả góp.');
        });
      }
    });
  }

  function openPayPartialModal(debtId) {
    const state = global.TempoStore.getState();
    const d = state.debts.find(function (x) { return x.id === debtId; });
    if (!d) return;
    const m = global.TempoStore.getDebtMetrics(d);
    if (m.remaining <= 0) {
      showToast('Khoản nợ này đã được trả đủ.');
      return;
    }

    const html =
      '<div class="debt-preview-box tnum" style="margin-bottom:12px">' +
      '<div><strong>' + escHtml(d.title) + '</strong></div>' +
      '<div class="card-sub">Tổng: ' + escHtml(global.TempoWalletUI.fmtMoney(m.total)) + ' · Đã trả: ' + escHtml(global.TempoWalletUI.fmtMoney(m.paidAmount)) + ' · Còn lại: <strong class="text-cobalt">' + escHtml(global.TempoWalletUI.fmtMoney(m.remaining)) + '</strong></div>' +
      '</div>' +
      '<div class="field-group"><label class="field-label" for="pp-amt">Số tiền muốn trả đợt này (đ)</label>' +
      '<input id="pp-amt" class="field-input tnum" type="number" min="1000" max="' + escHtml(m.remaining) + '" step="1000" value="' + escHtml(m.remaining) + '" />' +
      '<div class="pill-row" style="margin-top:4px">' +
      '<button type="button" class="chip-pill chip-xs tnum" data-pp-pct="0.25">25%</button>' +
      '<button type="button" class="chip-pill chip-xs tnum" data-pp-pct="0.5">50%</button>' +
      '<button type="button" class="chip-pill chip-xs tnum" data-pp-pct="1">Trả hết phần còn lại</button>' +
      '</div></div>' +
      '<div class="field-group"><label class="field-label" for="pp-wallet">Trừ từ ngăn ví</label>' +
      '<select id="pp-wallet" class="field-input"><option value="vault">Hũ Khóa Trả Nợ (đang có ' + escHtml(global.TempoWalletUI.fmtMoney(state.wallets.debtVaultBalance)) + ')</option><option value="spendable">Ví Tiêu Xài (đang có ' + escHtml(global.TempoWalletUI.fmtMoney(state.wallets.spendableBalance)) + ')</option></select></div>' +
      '<div class="field-group"><label class="field-label" for="pp-method">Kênh thanh toán</label>' +
      '<select id="pp-method" class="field-input"><option value="bank">Ngân hàng / Ví điện tử (đang có ' + escHtml(global.TempoWalletUI.fmtMoney(state.wallets.bankBalance || 0)) + ')</option><option value="cash">Tiền mặt (đang có ' + escHtml(global.TempoWalletUI.fmtMoney(state.wallets.cashBalance || 0)) + ')</option></select></div>' +
      '<div class="field-group"><label class="field-label" for="pp-note">Ghi chú (tuỳ chọn)</label><input id="pp-note" class="field-input" type="text" placeholder="Ví dụ: Trả trước 1 phần..." /></div>' +
      '<button type="button" class="btn-primary" id="btn-confirm-partial-pay">Xác nhận trả nợ</button>';

    openModal('Trả nợ 1 phần', html, function (body) {
      const amtEl = body.querySelector('#pp-amt');
      body.querySelectorAll('[data-pp-pct]').forEach(function (b) {
        b.addEventListener('click', function () {
          const ratio = Number(b.getAttribute('data-pp-pct'));
          amtEl.value = String(ratio >= 1 ? m.remaining : Math.max(1000, Math.round(m.remaining * ratio)));
          amtEl.dispatchEvent(new Event('input', { bubbles: true }));
        });
      });
      body.querySelector('#btn-confirm-partial-pay').addEventListener('click', function () {
        try {
          global.TempoStore.payDebtPartial(debtId, {
            amount: Number(amtEl.value) || 0,
            walletTarget: body.querySelector('#pp-wallet').value,
            method: body.querySelector('#pp-method').value,
            note: body.querySelector('#pp-note').value,
          });
          closeModal();
          showToast('Đã ghi nhận trả nợ 1 phần.');
        } catch (err) {
          showToast(err.message, true);
        }
      });
    });
  }

  function openPayMonthModal(ym) {
    const state = global.TempoStore.getState();
    const parts = ym.split('-');
    const monthLabel = parts.length === 2 ? (parts[1] + '/' + parts[0]) : ym;
    const plan = global.TempoStore.getMonthPaymentPlan(state, ym, false);
    const monthDebts = plan.items;
    const actualRem = plan.totalNeed;

    const html =
      '<div class="debt-preview-box tnum" style="margin-bottom:12px">' +
      '<div><strong>Tháng ' + escHtml(monthLabel) + '</strong> · ' + escHtml(monthDebts.length + plan.installments.length) + ' khoản thực tế chưa xong</div>' +
      '<div class="card-sub">Tổng nợ thực tế còn lại trong tháng: <strong class="text-cobalt">' + escHtml(global.TempoWalletUI.fmtMoney(actualRem)) + '</strong></div>' +
      '</div>' +
      '<div class="btn-row-2">' +
      '<div class="field-group"><label class="field-label" for="pm-wallet">Ngăn ví</label><select id="pm-wallet" class="field-input"><option value="vault">Hũ Khóa Trả Nợ</option><option value="spendable">Ví Tiêu Xài</option></select></div>' +
      '<div class="field-group"><label class="field-label" for="pm-method">Kênh tiền</label><select id="pm-method" class="field-input"><option value="bank">Ngân hàng</option><option value="cash">Tiền mặt</option></select></div>' +
      '</div>' +
      (actualRem > 0
        ? '<button type="button" class="btn-primary" id="btn-pay-whole-month" style="margin-bottom:14px">Trả hết toàn bộ tháng ' + escHtml(monthLabel) + ' (' + escHtml(global.TempoWalletUI.fmtMoney(actualRem)) + ')</button>'
        : '<p class="card-sub" style="margin-bottom:12px">Tháng này chỉ có khoản dự kiến chưa giải ngân.</p>') +
      (monthDebts.length > 0
        ? '<div class="drawer-head" style="margin-top:4px"><span class="field-label">Hoặc chọn trả 1 phần cho 1 khoản trong tháng</span></div>' +
          '<div class="field-group"><select id="pm-debt-sel" class="field-input">' +
          monthDebts.map(function (d) {
            const m = global.TempoStore.getDebtMetrics(d);
            return '<option value="' + escHtml(d.id) + '">' + escHtml(d.title) + ' (Còn ' + escHtml(global.TempoWalletUI.fmtMoney(m.remaining)) + ')</option>';
          }).join('') +
          '</select></div>' +
          '<div class="inline-input-row" style="margin-top:0"><input id="pm-part-amt" class="field-input tnum" type="number" min="1000" step="1000" placeholder="Số tiền muốn trả..." /><button type="button" class="btn-soft active" id="btn-pay-part-in-month">Trả khoản đã chọn</button></div>'
        : '');

    openModal('Thanh toán tháng ' + monthLabel, html, function (body) {
      const wSel = body.querySelector('#pm-wallet');
      const mSel = body.querySelector('#pm-method');
      const allBtn = body.querySelector('#btn-pay-whole-month');
      if (allBtn) {
        allBtn.addEventListener('click', function () {
          try {
            global.TempoStore.payMonthDebts(ym, { walletTarget: wSel.value, method: mSel ? mSel.value : 'bank' });
            closeModal();
            showToast('Đã thanh toán xong các khoản thực tế tháng ' + monthLabel + '.');
          } catch (err) {
            showToast(err.message, true);
          }
        });
      }
      const partBtn = body.querySelector('#btn-pay-part-in-month');
      const selEl = body.querySelector('#pm-debt-sel');
      const amtEl = body.querySelector('#pm-part-amt');
      if (partBtn && selEl && amtEl) {
        const syncDefault = function () {
          const item = monthDebts.find(function (d) { return d.id === selEl.value; });
          if (item) {
            amtEl.value = String(global.TempoStore.getDebtMetrics(item).remaining);
          }
        };
        selEl.addEventListener('change', syncDefault);
        syncDefault();
        partBtn.addEventListener('click', function () {
          try {
            global.TempoStore.payDebtPartial(selEl.value, {
              amount: Number(amtEl.value) || 0,
              walletTarget: wSel.value,
              method: mSel ? mSel.value : 'bank',
            });
            closeModal();
            showToast('Đã thanh toán 1 phần khoản đã chọn.');
          } catch (err) {
            showToast(err.message, true);
          }
        });
      }
    });
  }

  function openSubItemModal(debtId, existingSub) {
    const isEdit = !!existingSub;
    const state = global.TempoStore.getState();
    const debt = state.debts.find(function (d) { return d.id === debtId; });
    const isVts = !!(debt && debt.source === 'momo_vts');
    const curKind = existingSub ? (existingSub.subKind || (existingSub.isFee ? 'fee' : (existingSub.installmentIndex > 0 ? 'installment' : 'postpaid'))) : 'postpaid';
    const html =
      (isVts
        ? '<div class="field-group"><label class="field-label" for="sub-kind">Nhóm trong MoMo VTS</label><select id="sub-kind" class="field-input">' +
          '<option value="postpaid"' + (curKind === 'postpaid' ? ' selected' : '') + '>Trả sau</option>' +
          '<option value="installment"' + (curKind === 'installment' ? ' selected' : '') + '>Trả góp</option>' +
          '<option value="fee"' + (curKind === 'fee' ? ' selected' : '') + '>Phí dịch vụ</option>' +
          '</select></div>'
        : '') +
      '<div class="field-group"><label class="field-label" for="sub-title">Tên món mua sắm / chi tiết</label><input id="sub-title" class="field-input" type="text" placeholder="Ví dụ: Quần áo Shopee, Tai nghe, Phí..." value="' + escHtml(isEdit ? existingSub.title : '') + '" /></div>' +
      '<div class="field-group"><label class="field-label" for="sub-amt">Số tiền (đ)</label><input id="sub-amt" class="field-input tnum" type="number" min="1000" step="1000" value="' + escHtml(isEdit ? existingSub.amount : '') + '" /></div>' +
      '<div class="field-group"><label class="field-label" for="sub-note">Ghi chú (tuỳ chọn)</label><input id="sub-note" class="field-input" type="text" placeholder="Kỳ mấy, đơn hàng nào..." value="' + escHtml(isEdit ? existingSub.note : '') + '" /></div>' +
      '<button type="button" class="btn-primary" id="btn-save-sub-item">' + (isEdit ? 'Lưu món này' : 'Thêm vào chi tiết') + '</button>';

    openModal(isEdit ? 'Sửa món mua sắm con' : 'Thêm món mua sắm con', html, function (body) {
      body.querySelector('#btn-save-sub-item').addEventListener('click', function () {
        try {
          const kindEl = body.querySelector('#sub-kind');
          const payload = {
            title: body.querySelector('#sub-title').value,
            amount: Number(body.querySelector('#sub-amt').value) || 0,
            note: body.querySelector('#sub-note').value,
          };
          if (kindEl) payload.subKind = kindEl.value;
          if (isEdit) {
            global.TempoStore.updateSubItem(debtId, existingSub.id, payload);
            showToast('Đã cập nhật món mua sắm.');
          } else {
            global.TempoStore.addSubItemToDebt(debtId, payload);
            uiState.expandedDebtIds[debtId] = true;
            if (isVts) {
              uiState.expandedVtsGroups[debtId + ':' + (payload.subKind || 'postpaid')] = true;
            }
            showToast('Đã thêm món mua sắm vào chi tiết.');
          }
          closeModal();
        } catch (err) {
          showToast(err.message, true);
        }
      });
    });
  }

  function openEditWalletsModal() {
    const w = global.TempoStore.getState().wallets;
    openModal(
      'Chỉnh số dư thực tế',
      '<div class="field-label" style="margin-bottom:6px">Phân bổ 2 ngăn ví</div>' +
      '<div class="btn-row-2" style="margin-bottom:10px">' +
      '<div class="field-group" style="margin-bottom:0"><label class="field-label" for="ed-spend">Ví Tiêu Xài (đ)</label><input id="ed-spend" class="field-input tnum" type="number" min="0" step="1000" value="' + escHtml(w.spendableBalance || 0) + '" /></div>' +
      '<div class="field-group" style="margin-bottom:0"><label class="field-label" for="ed-vault">Hũ Khóa Trả Nợ (đ)</label><input id="ed-vault" class="field-input tnum" type="number" min="0" step="1000" value="' + escHtml(w.debtVaultBalance || 0) + '" /></div>' +
      '</div>' +
      '<div class="field-label" style="margin-bottom:6px">Số dư khả dụng theo kênh thực tế</div>' +
      '<div class="btn-row-2" style="margin-bottom:10px">' +
      '<div class="field-group" style="margin-bottom:0"><label class="field-label" for="ed-bank">Ngân hàng / Bank (đ)</label><input id="ed-bank" class="field-input tnum" type="number" min="0" step="1000" value="' + escHtml(w.bankBalance || 0) + '" /></div>' +
      '<div class="field-group" style="margin-bottom:0"><label class="field-label" for="ed-cash">Tiền mặt (đ)</label><input id="ed-cash" class="field-input tnum" type="number" min="0" step="1000" value="' + escHtml(w.cashBalance || 0) + '" /></div>' +
      '</div>' +
      '<div id="ed-wallet-reconcile" class="debt-preview-box tnum" style="margin-bottom:10px"></div>' +
      '<div class="btn-row-2" style="margin-bottom:10px">' +
      '<button type="button" class="btn-soft" id="btn-sync-bank">Khớp Bank theo 2 ngăn</button>' +
      '<button type="button" class="btn-soft" id="btn-sync-spendable">Khớp Tiêu Xài theo tổng kênh</button>' +
      '</div>' +
      '<button type="button" class="btn-primary" id="btn-confirm-wallets">Lưu số dư mới</button>',
      function (body) {
        const spendEl = body.querySelector('#ed-spend');
        const vaultEl = body.querySelector('#ed-vault');
        const bankEl = body.querySelector('#ed-bank');
        const cashEl = body.querySelector('#ed-cash');
        const recEl = body.querySelector('#ed-wallet-reconcile');

        const confirmBtn = body.querySelector('#btn-confirm-wallets');

        function normVal(el) {
          return Math.max(0, Math.round(Number(el.value) || 0));
        }

        function refreshRec() {
          const sumW = normVal(spendEl) + normVal(vaultEl);
          const sumC = normVal(bankEl) + normVal(cashEl);
          const diff = sumC - sumW;
          if (confirmBtn) confirmBtn.disabled = diff !== 0;
          recEl.innerHTML =
            'Tổng 2 ngăn: <strong>' + escHtml(global.TempoWalletUI.fmtMoney(sumW)) + '</strong> · Tổng Bank+Mặt: <strong>' + escHtml(global.TempoWalletUI.fmtMoney(sumC)) + '</strong>' +
            (diff === 0
              ? ' · <span class="text-emerald">Đã khớp</span>'
              : ' · <span class="text-amber">Lệch ' + escHtml(global.TempoWalletUI.fmtMoney(Math.abs(diff))) + ' — hãy bấm nút Khớp hoặc chỉnh bằng nhau trước khi lưu</span>');
        }
        [spendEl, vaultEl, bankEl, cashEl].forEach(function (inp) {
          inp.addEventListener('input', refreshRec);
        });
        refreshRec();

        body.querySelector('#btn-sync-bank').addEventListener('click', function () {
          const sumW = Math.max(0, Math.round(Number(spendEl.value) || 0)) + Math.max(0, Math.round(Number(vaultEl.value) || 0));
          const cashVal = Math.max(0, Math.round(Number(cashEl.value) || 0));
          if (cashVal > sumW) {
            cashEl.value = String(sumW);
            bankEl.value = '0';
          } else {
            bankEl.value = String(sumW - cashVal);
          }
          refreshRec();
        });
        body.querySelector('#btn-sync-spendable').addEventListener('click', function () {
          const sumC = Math.max(0, Math.round(Number(bankEl.value) || 0)) + Math.max(0, Math.round(Number(cashEl.value) || 0));
          const vaultVal = Math.max(0, Math.round(Number(vaultEl.value) || 0));
          if (vaultVal > sumC) {
            vaultEl.value = String(sumC);
            spendEl.value = '0';
          } else {
            spendEl.value = String(sumC - vaultVal);
          }
          refreshRec();
        });
        bindStoreClick(confirmBtn, function () {
          global.TempoStore.setWalletBalances({
            spendableBalance: Number(spendEl.value) || 0,
            debtVaultBalance: Number(vaultEl.value) || 0,
            bankBalance: Number(bankEl.value) || 0,
            cashBalance: Number(cashEl.value) || 0,
            requireBalanced: true,
          });
          closeModal();
          showToast('Đã cập nhật số dư ví và kênh Bank / Tiền mặt.');
        });
      }
    );
  }

  function openBudgetModal() {
    const state = global.TempoStore.getState();
    const b = state.budgetConfig;
    openModal(
      'Định mức sinh hoạt & Sàn an toàn',
      '<p class="card-sub" style="margin-bottom:10px">Dòng tiền Hũ Nợ chỉ cộng tiền công từ ca đã làm qua (không tự giả định lương hàng tuần).</p>' +
      '<div class="field-group"><label class="field-label" for="bg-week">Định mức sinh hoạt mỗi tuần (đ)</label><input id="bg-week" class="field-input tnum" type="number" min="0" step="10000" value="' + escHtml(b.weeklyLivingBudget) + '" /></div>' +
      '<div class="field-group"><label class="field-label" for="bg-floor">Mức đệm an toàn tối thiểu (đ)</label><input id="bg-floor" class="field-input tnum" type="number" min="0" step="50000" value="' + escHtml(b.safetyFloor) + '" /></div>' +
      '<button type="button" class="btn-primary" id="btn-confirm-budget">Lưu &amp; tính lại dòng tiền</button>',
      function (body) {
        body.querySelector('#btn-confirm-budget').addEventListener('click', function () {
          global.TempoStore.updateBudgetConfig({
            weeklyLivingBudget: Math.max(0, Math.round(Number(body.querySelector('#bg-week').value) || 0)),
            safetyFloor: Math.max(0, Math.round(Number(body.querySelector('#bg-floor').value) || 0)),
          });
          closeModal();
          showToast('Đã cập nhật định mức tuần.');
        });
      }
    );
  }

  function shiftYm(ym, deltaMonths) {
    const p = String(ym || '2026-12').split('-').map(Number);
    const d = new Date(p[0], (p[1] || 1) - 1 + deltaMonths, 1);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  }

  let pendingReceiptCtx = null;
  let pendingCutoutHandler = null;

  async function hydrateLedgerThumbnails() {
    if (!global.TempoReceiptStore || typeof global.TempoReceiptStore.getReceiptsMap !== 'function') return;
    const panel = el('panel-ledger');
    if (!panel) return;
    const imgs = panel.querySelectorAll('img[data-receipt-thumb]');
    if (!imgs || imgs.length === 0) return;

    const missingIds = [];
    imgs.forEach(function (img) {
      const rid = img.getAttribute('data-receipt-thumb');
      if (!rid) return;
      const cached = uiState.receiptThumbCache[rid];
      if (cached) {
        if (img.getAttribute('src') !== cached) img.setAttribute('src', cached);
        img.classList.remove('is-loading');
      } else if (!img.getAttribute('src')) {
        missingIds.push(rid);
      }
    });
    if (missingIds.length === 0) return;

    try {
      const map = await global.TempoReceiptStore.getReceiptsMap(missingIds);
      Object.keys(map).forEach(function (rid) {
        if (map[rid]) uiState.receiptThumbCache[rid] = map[rid];
      });
      if (!panel.isConnected) return;
      panel.querySelectorAll('img[data-receipt-thumb]').forEach(function (img) {
        const rid = img.getAttribute('data-receipt-thumb');
        const src = rid ? uiState.receiptThumbCache[rid] : '';
        if (src) {
          img.setAttribute('src', src);
          img.classList.remove('is-loading');
        } else {
          const tile = img.closest('.tx-item-thumb');
          if (tile) tile.classList.add('is-missing');
        }
      });
    } catch (_) {}
  }

  function openReceiptSourcePicker() {
    openModal(
      'Chụp ảnh món đồ',
      '<p class="card-sub" style="margin:0 0 12px">Chụp hoặc chọn ảnh món đồ bạn vừa mua (ví dụ gói bim bim, ly cà phê...). Ứng dụng tự xóa nền &amp; lưu sticker vào lịch sử.</p>' +
      '<div class="btn-row-2">' +
      '<button type="button" class="btn-primary" id="btn-pick-src-camera">Chụp ảnh</button>' +
      '<button type="button" class="btn-soft active" id="btn-pick-src-gallery">Chọn từ thư viện</button>' +
      '</div>',
      function (body) {
        body.querySelector('#btn-pick-src-camera').addEventListener('click', function () {
          closeModal();
          startReceiptCapture('camera', { existingTx: null, defaultKind: 'expense' });
        });
        body.querySelector('#btn-pick-src-gallery').addEventListener('click', function () {
          closeModal();
          startReceiptCapture('gallery', { existingTx: null, defaultKind: 'expense' });
        });
      }
    );
  }

  function startReceiptCapture(mode, ctx) {
    pendingReceiptCtx = Object.assign({ existingTx: null, defaultKind: 'expense', sourceMode: mode }, ctx || {});
    const isCamera = mode === 'camera';
    if (global.TempoNative && typeof global.TempoNative[isCamera ? 'captureReceiptPhoto' : 'pickReceiptPhoto'] === 'function') {
      if (isCamera) {
        global.TempoNative.captureReceiptPhoto();
      } else {
        global.TempoNative.pickReceiptPhoto();
      }
      return;
    }
    const inp = el(isCamera ? 'receipt-camera-input' : 'receipt-gallery-input');
    if (inp) {
      inp.click();
    } else {
      showToast('Thiết bị không hỗ trợ chọn ảnh món đồ.', true);
    }
  }

  function handleCapturedItemImage(detail) {
    const ctx = pendingReceiptCtx || { existingTx: null, defaultKind: 'expense', sourceMode: 'gallery' };
    pendingReceiptCtx = null;
    const d = detail || {};
    const removedBg = Boolean(d.removedBg);
    if (d.note) {
      showToast(d.note);
    } else if (removedBg) {
      showToast('Đã tự động xóa nền món đồ!');
    }
    openQuickTxModal(ctx.existingTx, ctx.defaultKind, {
      dataUrl: d.dataUrl,
      cutoutDataUrl: removedBg ? d.dataUrl : null,
      originalDataUrl: d.originalDataUrl || d.dataUrl,
      useCutout: removedBg,
      removedBg: removedBg,
      width: Number(d.width) || 0,
      height: Number(d.height) || 0,
      replacedOld: true,
    }, ctx);
  }

  async function openReceiptViewerModal(receiptId, txNote) {
    if (!receiptId || !global.TempoReceiptStore) return;
    const rec = await global.TempoReceiptStore.getReceipt(receiptId);
    if (!rec || !rec.dataUrl) {
      showToast('Không tìm thấy ảnh món đồ (có thể đã được dọn dẹp).', true);
      return;
    }
    const kb = Math.max(1, Math.round((rec.bytes || 0) / 1024));
    openModal(
      txNote ? ('Ảnh: ' + txNote) : 'Ảnh món đồ',
      '<img class="receipt-viewer-img" src="' + escHtml(rec.dataUrl) + '" alt="Ảnh món đồ" />' +
      '<p class="card-sub tnum" style="margin:8px 0 10px">Lưu offline · ' + escHtml(kb) + ' KB' + (rec.width && rec.height ? (' · ' + escHtml(rec.width) + '×' + escHtml(rec.height)) : '') + '</p>' +
      '<button type="button" class="btn-soft" style="width:100%" id="btn-close-rcpt-view">Đóng</button>',
      function (body) {
        body.querySelector('#btn-close-rcpt-view').addEventListener('click', closeModal);
      }
    );
  }

  function openQuickTxModal(existingTx, defaultKind, receiptDraft, preservedCtx) {
    global.TempoStore.syncRealTimeClock();
    const state = global.TempoStore.getState();
    const isEdit = !!existingTx;
    const funds = (uiState.lastEval && uiState.lastEval.walletSummary.specialBudgets.funds) || [];
    const allCats = global.TempoLedgerUI.getAllCategories(state);

    const cOverride = preservedCtx || null;

    let mKind = isEdit ? existingTx.kind : ((cOverride && cOverride.mKind) || defaultKind || 'expense');
    let mCat = isEdit ? (existingTx.category || 'food') : ((cOverride && cOverride.mCat) || uiState.txCategory || 'food');
    let mBucket = isEdit ? (existingTx.bucket || 'living') : ((cOverride && cOverride.mBucket) || uiState.txBucket || 'living');
    let mWallet = isEdit ? (existingTx.walletTarget === 'vault' ? 'vault' : 'spendable') : ((cOverride && cOverride.mWallet) || (uiState.txPaymentSource === 'vault' ? 'vault' : 'spendable'));
    let mMethod = isEdit ? (existingTx.method || 'cash') : ((cOverride && cOverride.mMethod) || uiState.txMethod || 'cash');
    const mDate = isEdit ? existingTx.date : ((cOverride && cOverride.mDate) || state.today);
    const mTime = isEdit ? (existingTx.time || '') : ((cOverride && cOverride.mTime) || global.TempoStore.nowTimeHm());
    const initAmt = isEdit ? String(existingTx.amount) : ((cOverride && cOverride.mAmt) || '');
    const initNote = isEdit ? String(existingTx.note || '') : ((cOverride && cOverride.mNote) || '');

    let currentReceipt = receiptDraft ? Object.assign({}, receiptDraft) : null;
    let removedOldReceipt = false;
    let thumbZoomed = false;
    let segmentingNow = false;

    let dSource = uiState.txDebtSource || 'momo_vts';
    let dMode = uiState.txDebtMode || 'postpaid';
    let dDue = uiState.txDebtDueDate || defaultDueForSource(dSource, mDate);
    let dDueManual = false;
    let dPlanned = false;
    let advOpen = isEdit || mDate !== state.today;

    const html =
      (!isEdit
        ? '<div class="seg-control seg-full" style="margin-bottom:12px">' +
          '<button type="button" class="seg-btn ' + (mKind === 'expense' ? 'active' : '') + '" data-qm-kind="expense">Chi tiêu</button>' +
          '<button type="button" class="seg-btn ' + (mKind === 'income' ? 'active' : '') + '" data-qm-kind="income">Thu nhập</button>' +
          '<button type="button" class="seg-btn ' + (mKind === 'debt' ? 'active' : '') + '" data-qm-kind="debt">Ghi dư nợ</button>' +
          '</div>'
        : '') +
      '<div id="qm-receipt-wrap"></div>' +
      '<div class="field-group" style="margin-bottom:8px"><label class="field-label" id="qm-amt-label" for="qm-amt">Số tiền (đ)</label><input id="qm-amt" class="field-input tnum" type="number" min="1000" step="1000" placeholder="Ví dụ: 35000" value="' + escHtml(initAmt) + '" /></div>' +
      '<div class="pill-row" style="margin-bottom:10px">' +
      [25000, 35000, 50000, 100000, 500000].map(function (v) {
        return '<button type="button" class="chip-pill chip-xs tnum" data-qm-add="' + escHtml(v) + '">+' + escHtml(v / 1000) + 'k</button>';
      }).join('') +
      '</div>' +
      '<div id="qm-cat-wrap" class="field-group">' +
      '<div class="drawer-head" style="margin-bottom:4px"><span class="field-label">Danh mục</span><button type="button" class="inline-link-btn" id="btn-qm-cats">+ Quản lý mục</button></div>' +
      '<div class="pill-row">' +
      allCats.map(function (c) {
        return '<button type="button" class="chip-pill chip-xs ' + (mCat === c.id ? 'active' : '') + '" data-qm-cat="' + escHtml(c.id) + '">' + escHtml(c.name) + '</button>';
      }).join('') +
      '</div></div>' +
      '<div id="qm-cash-wrap">' +
      '<div class="field-group" style="margin-bottom:8px"><span class="field-label">Kênh thanh toán</span><div id="qm-method-row" class="seg-control seg-full"></div></div>' +
      '<button type="button" class="qm-adv-summary" id="qm-adv-toggle" aria-expanded="' + (advOpen ? 'true' : 'false') + '">' +
      '<span id="qm-adv-text"></span>' +
      '<span class="qm-adv-chev">' + (advOpen ? 'Thu gọn' : 'Tùy chỉnh') + '</span>' +
      '</button>' +
      '</div>' +
      '<div id="qm-adv-wrap" class="collapsible-panel ' + (advOpen ? 'is-open' : '') + '" aria-hidden="' + (advOpen ? 'false' : 'true') + '"' + (advOpen ? '' : ' inert') + '>' +
      '<div class="collapsible-inner"><div class="qm-adv-body">' +
      '<div class="btn-row-2" style="margin-bottom:10px">' +
      '<div class="field-group" style="margin-bottom:0"><label class="field-label" id="qm-date-label" for="qm-date">Ngày</label><input id="qm-date" class="field-input tnum" type="date" value="' + escHtml(mDate) + '" /></div>' +
      '<div class="field-group" style="margin-bottom:0"><label class="field-label" for="qm-time">Giờ</label><input id="qm-time" class="field-input tnum" type="time" value="' + escHtml(mTime) + '" /></div>' +
      '</div>' +
      '<div id="qm-bucket-wrap" class="field-group"><span class="field-label">Nhóm ngân sách</span><div id="qm-bucket-row" class="pill-row"></div></div>' +
      '<div id="qm-wallet-wrap" class="field-group"><span class="field-label">Ngăn ví</span><div id="qm-wallet-row" class="pill-row"></div></div>' +
      '</div></div></div>' +
      '<div id="qm-debt-wrap" hidden>' +
      '<div class="field-group"><span class="field-label">Nguồn tín dụng / Khoản vay</span><div id="qm-debt-src-row" class="pill-row"></div></div>' +
      '<div id="qm-debt-mode-wrap" class="field-group"><span class="field-label">Hình thức ghi nhận</span><div id="qm-debt-mode-row" class="seg-control seg-full"></div></div>' +
      '<div class="field-group"><label class="field-label" id="qm-debt-due-label" for="qm-debt-due">Hạn đóng</label><input id="qm-debt-due" class="field-input tnum" type="date" value="' + escHtml(dDue) + '" /></div>' +
      '<div id="qm-inst-wrap" hidden>' +
      '<div class="btn-row-2">' +
      '<div class="field-group"><label class="field-label" for="qm-debt-cycle">Chu kỳ trả</label><select id="qm-debt-cycle" class="field-input"><option value="monthly">Hằng tháng</option><option value="once">Trả 1 lần</option><option value="weekly">Hằng tuần</option><option value="biweekly">2 tuần / lần</option></select></div>' +
      '<div class="field-group" id="qm-debt-cnt-wrap"><label class="field-label" for="qm-debt-cnt">Số kỳ trả</label><input id="qm-debt-cnt" class="field-input tnum" type="number" min="1" max="60" value="3" /></div>' +
      '</div>' +
      '<div class="btn-row-2">' +
      '<div class="field-group"><label class="field-label" for="qm-debt-int">Kiểu tính lãi</label><select id="qm-debt-int" class="field-input"><option value="none">0% (Không lãi)</option><option value="flat_monthly">Lãi phẳng %/kỳ</option><option value="reducing_yearly">Giảm dần %/năm</option><option value="fixed_pmt">Tự nhập tiền/kỳ</option></select></div>' +
      '<div class="field-group" id="qm-debt-rate-wrap" hidden><label class="field-label" id="qm-debt-rate-lbl" for="qm-debt-rate">Lãi suất (%)</label><input id="qm-debt-rate" class="field-input tnum" type="number" min="0" step="0.1" value="0" /></div>' +
      '</div>' +
      '<div class="field-group" id="qm-debt-fixed-wrap" hidden><label class="field-label" for="qm-debt-fixed">Số tiền đóng mỗi kỳ (đ)</label><input id="qm-debt-fixed" class="field-input tnum" type="number" min="0" step="1000" value="0" /></div>' +
      '<div class="field-group"><label class="field-label" for="qm-debt-fee">Phí thu hộ / kỳ (đ)</label><input id="qm-debt-fee" class="field-input tnum" type="number" min="0" step="1000" value="0" /></div>' +
      '<div class="clean-row" style="padding:4px 0 10px"><span class="card-sub">Khoản dự kiến (chưa giải ngân)</span><button type="button" id="qm-debt-planned" class="switch-pill" role="switch" aria-checked="false"></button></div>' +
      '<div id="qm-debt-preview" class="debt-preview-box tnum" style="margin-bottom:10px"></div>' +
      '</div></div>' +
      '<div class="field-group" style="margin-top:8px"><label class="field-label" for="qm-note">Tên món / Ghi chú</label><input id="qm-note" class="field-input" type="text" placeholder="Cơm trưa, Dịch vụ Google, Vé xem phim..." value="' + escHtml(initNote) + '" /></div>' +
      '<button type="button" class="btn-primary" id="btn-qm-save">' + (isEdit ? 'Lưu chỉnh sửa' : 'Lưu vào sổ') + '</button>';

    openModal(isEdit ? 'Chỉnh sửa giao dịch' : 'Ghi nhanh sổ', html, function (body) {
      const receiptWrap = body.querySelector('#qm-receipt-wrap');
      const amtEl = body.querySelector('#qm-amt');
      const noteEl = body.querySelector('#qm-note');
      const amtLbl = body.querySelector('#qm-amt-label');
      const dateEl = body.querySelector('#qm-date');
      const timeEl = body.querySelector('#qm-time');
      const dateLbl = body.querySelector('#qm-date-label');
      const catWrap = body.querySelector('#qm-cat-wrap');
      const cashWrap = body.querySelector('#qm-cash-wrap');
      const advToggle = body.querySelector('#qm-adv-toggle');
      const advTextEl = body.querySelector('#qm-adv-text');
      const advWrap = body.querySelector('#qm-adv-wrap');
      const bucketWrap = body.querySelector('#qm-bucket-wrap');
      const walletWrap = body.querySelector('#qm-wallet-wrap');
      const debtWrap = body.querySelector('#qm-debt-wrap');
      const bucketRow = body.querySelector('#qm-bucket-row');
      const walletRow = body.querySelector('#qm-wallet-row');
      const methodRow = body.querySelector('#qm-method-row');
      const dSrcRow = body.querySelector('#qm-debt-src-row');
      const dModeWrap = body.querySelector('#qm-debt-mode-wrap');
      const dModeRow = body.querySelector('#qm-debt-mode-row');
      const dDueEl = body.querySelector('#qm-debt-due');
      const dDueLbl = body.querySelector('#qm-debt-due-label');
      const instWrap = body.querySelector('#qm-inst-wrap');
      const dCycEl = body.querySelector('#qm-debt-cycle');
      const dCntWrap = body.querySelector('#qm-debt-cnt-wrap');
      const dCntEl = body.querySelector('#qm-debt-cnt');
      const dIntEl = body.querySelector('#qm-debt-int');
      const dRateWrap = body.querySelector('#qm-debt-rate-wrap');
      const dRateLbl = body.querySelector('#qm-debt-rate-lbl');
      const dRateEl = body.querySelector('#qm-debt-rate');
      const dFixedWrap = body.querySelector('#qm-debt-fixed-wrap');
      const dFixedEl = body.querySelector('#qm-debt-fixed');
      const dFeeEl = body.querySelector('#qm-debt-fee');
      const dPlanBtn = body.querySelector('#qm-debt-planned');
      const dPrevEl = body.querySelector('#qm-debt-preview');

      function captureCtx(mode) {
        return {
          existingTx: existingTx || null,
          defaultKind: defaultKind || mKind,
          mKind: mKind,
          mCat: mCat,
          mBucket: mBucket,
          mWallet: mWallet,
          mMethod: mMethod,
          mDate: dateEl.value,
          mTime: timeEl.value,
          mAmt: amtEl.value,
          mNote: noteEl.value,
          reopenOnCancel: true,
          prevDraft: currentReceipt,
          sourceMode: mode,
        };
      }

      function renderReceiptWrap() {
        if (!receiptWrap) return;
        if (mKind === 'income') {
          receiptWrap.innerHTML = '';
          return;
        }
        if (!currentReceipt || !currentReceipt.dataUrl) {
          receiptWrap.innerHTML =
            '<div class="receipt-scan-bar">' +
            '<button type="button" class="btn-soft active" id="btn-qm-rcpt-cam">Chụp món đồ</button>' +
            '<button type="button" class="btn-soft" id="btn-qm-rcpt-gal">Chọn ảnh</button>' +
            '</div>';
          receiptWrap.querySelector('#btn-qm-rcpt-cam').addEventListener('click', function () {
            startReceiptCapture('camera', captureCtx('camera'));
          });
          receiptWrap.querySelector('#btn-qm-rcpt-gal').addEventListener('click', function () {
            startReceiptCapture('gallery', captureCtx('gallery'));
          });
          return;
        }

        const canNativeCutout = !!(global.TempoNative && typeof global.TempoNative.removeBgFromDataUrl === 'function');
        const hasCutout = Boolean(currentReceipt.cutoutDataUrl);
        const showBgToggle = hasCutout || canNativeCutout;
        const statusText = currentReceipt.useCutout
          ? 'Đã tách nền · Nhấn ảnh để phóng to'
          : 'Ảnh món đồ · Nhấn ảnh để phóng to';
        const toggleLabel = segmentingNow
          ? 'Đang tách nền...'
          : (currentReceipt.useCutout ? 'Giữ nền gốc' : 'Xóa nền');

        receiptWrap.innerHTML =
          '<div class="receipt-preview-card">' +
          '<button type="button" class="receipt-thumb-btn" id="btn-qm-thumb-zoom" title="Phóng to / Thu nhỏ">' +
          '<img src="' + escHtml(currentReceipt.dataUrl) + '" alt="Món đồ" />' +
          '</button>' +
          '<div class="receipt-preview-meta">' +
          '<div class="row-title" style="font-size:0.8rem">' + escHtml(statusText) + '</div>' +
          '<div class="pill-row" style="margin-top:5px">' +
          '<button type="button" class="chip-pill chip-xs" id="btn-qm-recrop">Cắt / Xoay</button>' +
          (showBgToggle
            ? '<button type="button" class="chip-pill chip-xs ' + (currentReceipt.useCutout ? 'active' : '') + '" id="btn-qm-toggle-bg"' + (segmentingNow ? ' disabled' : '') + '>' + escHtml(toggleLabel) + '</button>'
            : '') +
          '<button type="button" class="chip-pill chip-xs danger-chip" id="btn-qm-rcpt-del">Gỡ ảnh</button>' +
          '</div>' +
          '</div>' +
          '</div>' +
          (thumbZoomed
            ? '<img class="receipt-viewer-img" style="margin-bottom:10px" src="' + escHtml(currentReceipt.dataUrl) + '" alt="Ảnh món đồ phóng to" />'
            : '');

        receiptWrap.querySelector('#btn-qm-thumb-zoom').addEventListener('click', function () {
          thumbZoomed = !thumbZoomed;
          renderReceiptWrap();
        });

        receiptWrap.querySelector('#btn-qm-recrop').addEventListener('click', function () {
          if (!global.TempoReceiptScanner || typeof global.TempoReceiptScanner.openCropModal !== 'function') return;
          const snapCtx = captureCtx('gallery');
          const cropSource = currentReceipt.dataUrl;
          const isCroppingCutout = Boolean(currentReceipt.useCutout && currentReceipt.cutoutDataUrl);
          global.TempoReceiptScanner.openCropModal({
            imageSrc: cropSource,
            title: 'Cắt & Xoay ảnh',
            maxEdge: 512,
            opaque: !isCroppingCutout,
            openModal: openModal,
            closeModal: closeModal,
            onCancel: function () {
              openQuickTxModal(existingTx, defaultKind, currentReceipt, snapCtx);
            },
            onConfirm: function (cropped) {
              const nextDraft = Object.assign({}, currentReceipt, {
                dataUrl: cropped.dataUrl,
                width: cropped.width,
                height: cropped.height,
                isExisting: false,
                replacedOld: true,
              });
              if (isCroppingCutout) {
                nextDraft.cutoutDataUrl = cropped.dataUrl;
              } else {
                nextDraft.originalDataUrl = cropped.dataUrl;
                nextDraft.cutoutDataUrl = null;
                nextDraft.useCutout = false;
              }
              openQuickTxModal(existingTx, defaultKind, nextDraft, snapCtx);
            },
          });
        });

        const toggleBgBtn = receiptWrap.querySelector('#btn-qm-toggle-bg');
        if (toggleBgBtn) {
          toggleBgBtn.addEventListener('click', function () {
            if (!currentReceipt || segmentingNow) return;
            if (currentReceipt.cutoutDataUrl && currentReceipt.originalDataUrl) {
              const nextUseCutout = !currentReceipt.useCutout;
              currentReceipt.useCutout = nextUseCutout;
              currentReceipt.dataUrl = nextUseCutout ? currentReceipt.cutoutDataUrl : currentReceipt.originalDataUrl;
              currentReceipt.isExisting = false;
              renderReceiptWrap();
              return;
            }
            if (canNativeCutout) {
              const srcForCutout = currentReceipt.originalDataUrl || currentReceipt.dataUrl;
              segmentingNow = true;
              renderReceiptWrap();
              pendingCutoutHandler = function (res) {
                segmentingNow = false;
                if (!body.isConnected || !currentReceipt) return;
                if (res && res.ok && res.dataUrl && res.removedBg) {
                  currentReceipt.cutoutDataUrl = res.dataUrl;
                  currentReceipt.originalDataUrl = res.originalDataUrl || srcForCutout;
                  currentReceipt.dataUrl = res.dataUrl;
                  currentReceipt.useCutout = true;
                  currentReceipt.removedBg = true;
                  currentReceipt.width = res.width || currentReceipt.width;
                  currentReceipt.height = res.height || currentReceipt.height;
                  currentReceipt.isExisting = false;
                  showToast('Đã xóa nền món đồ!');
                } else {
                  showToast((res && (res.note || res.error)) || 'Chưa tách được nền ảnh này.', true);
                }
                renderReceiptWrap();
              };
              global.TempoNative.removeBgFromDataUrl(srcForCutout);
            }
          });
        }

        receiptWrap.querySelector('#btn-qm-rcpt-del').addEventListener('click', function () {
          currentReceipt = null;
          removedOldReceipt = true;
          thumbZoomed = false;
          renderReceiptWrap();
        });
      }

      if (isEdit && existingTx.receiptId && !currentReceipt && global.TempoReceiptStore) {
        global.TempoReceiptStore.getReceipt(existingTx.receiptId).then(function (rec) {
          if (!rec || !rec.dataUrl || !body.isConnected || currentReceipt || removedOldReceipt) return;
          currentReceipt = {
            receiptId: rec.id,
            dataUrl: rec.dataUrl,
            originalDataUrl: rec.dataUrl,
            cutoutDataUrl: null,
            useCutout: false,
            width: rec.width,
            height: rec.height,
            isExisting: true,
          };
          renderReceiptWrap();
        }).catch(function () {});
      }

      function renderDynamicRows() {
        catWrap.hidden = mKind === 'income';
        cashWrap.hidden = mKind === 'debt';
        debtWrap.hidden = mKind !== 'debt';
        bucketWrap.hidden = mKind === 'debt';
        walletWrap.hidden = mKind === 'debt';
        if (mKind === 'debt') {
          toggleCollapsibleDom({ panel: advWrap, open: true });
        } else {
          toggleCollapsibleDom({ trigger: advToggle, panel: advWrap, open: advOpen });
          const chevSpan = advToggle.querySelector('.qm-adv-chev');
          if (chevSpan) chevSpan.textContent = advOpen ? 'Thu gọn' : 'Tùy chỉnh';
        }
        amtLbl.textContent = mKind === 'debt' ? 'Số tiền gốc / Giá đơn (đ)' : 'Số tiền (đ)';
        dateLbl.textContent = mKind === 'debt' ? 'Ngày phát sinh' : 'Ngày';

        if (mKind !== 'debt') {
          const bList = mKind === 'expense'
            ? [{ id: 'living', label: 'Sinh hoạt tuần' }].concat(funds.map(function (f) { return { id: 'fund:' + f.id, label: f.name }; })).concat([{ id: 'extra', label: 'Phát sinh' }])
            : [{ id: 'other_income', label: 'Thu nhập phụ' }, { id: 'bonus', label: 'Thưởng' }, { id: 'wage', label: 'Lương lẻ' }];
          if (!bList.some(function (b) { return b.id === mBucket; })) mBucket = bList[0].id;
          bucketRow.innerHTML = bList.map(function (b) {
            return '<button type="button" class="chip-pill chip-xs ' + (mBucket === b.id ? 'active' : '') + '" data-qm-bucket="' + escHtml(b.id) + '">' + escHtml(b.label) + '</button>';
          }).join('');

          walletRow.innerHTML = ['spendable', 'vault'].map(function (w) {
            return '<button type="button" class="chip-pill chip-xs ' + (mWallet === w ? 'active' : '') + '" data-qm-wallet="' + escHtml(w) + '">' + (w === 'spendable' ? 'Ví Tiêu Xài' : 'Hũ Nợ') + '</button>';
          }).join('');
          methodRow.innerHTML = ['cash', 'bank'].map(function (m) {
            return '<button type="button" class="seg-btn ' + (mMethod === m ? 'active' : '') + '" data-qm-method="' + escHtml(m) + '">' + (m === 'cash' ? 'Tiền mặt' : 'Ngân hàng') + '</button>';
          }).join('');
          const bObj = bList.find(function (b) { return b.id === mBucket; });
          const dayLabel = dateEl.value === state.today ? 'Hôm nay' : global.TempoWalletUI.fmtDateVi(dateEl.value);
          const timeLabel = timeEl && timeEl.value ? timeEl.value : mTime;
          advTextEl.textContent = dayLabel + ' ' + timeLabel + ' · ' + (bObj ? bObj.label : '') + ' · ' + (mWallet === 'spendable' ? 'Ví Tiêu Xài' : 'Hũ Nợ');
          return;
        }

        const sources = global.TempoStore.getDebtSources(state).filter(function (sc) { return !sc.hidden; });
        if (sources.length && !sources.some(function (sc) { return sc.id === dSource; })) {
          dSource = sources[0].id;
        }
        dSrcRow.innerHTML = sources.map(function (s) {
          return '<button type="button" class="chip-pill chip-xs ' + (dSource === s.id ? 'active' : '') + '" data-qm-dsrc="' + escHtml(s.id) + '">' + escHtml(s.label) + '</button>';
        }).join('');

        const supportsPostpaid = dSource === 'momo_vts' || dSource === 'spaylater';
        dModeWrap.hidden = !supportsPostpaid;
        if (supportsPostpaid) {
          dModeRow.innerHTML =
            '<button type="button" class="seg-btn ' + (dMode === 'postpaid' ? 'active' : '') + '" data-qm-dmode="postpaid">Trả sau</button>' +
            '<button type="button" class="seg-btn ' + (dMode === 'installment' ? 'active' : '') + '" data-qm-dmode="installment">Trả góp</button>';
        }
        const showInst = !supportsPostpaid || dMode === 'installment';
        instWrap.hidden = !showInst;
        dDueLbl.textContent = showInst ? 'Hạn đóng kỳ đầu' : 'Hạn đóng kỳ này';

        if (!dDueManual) {
          dDue = defaultDueForSource(dSource, dateEl.value);
          dDueEl.value = dDue;
        }

        if (showInst) {
          dCntWrap.hidden = dCycEl.value === 'once';
          const itype = dIntEl.value;
          dFixedWrap.hidden = itype !== 'fixed_pmt';
          dRateWrap.hidden = itype === 'fixed_pmt' || itype === 'none';
          if (itype === 'flat_monthly') dRateLbl.textContent = 'Lãi phẳng (%/kỳ)';
          else if (itype === 'reducing_yearly') dRateLbl.textContent = 'Lãi suất (%/năm)';

          const prev = global.TempoStore.calcDebtSchedulePreview({
            source: dSource,
            principal: Number(amtEl.value) || 0,
            cycle: dCycEl.value,
            installmentsCount: Number(dCntEl.value) || 1,
            interestType: itype,
            interestRate: Number(dRateEl.value) || 0,
            fixedPayment: Number(dFixedEl.value) || 0,
            feePerPeriod: Number(dFeeEl.value) || 0,
            firstDueDate: dDueEl.value,
            isPlanned: dPlanned,
            includeMomoVtsFee: false,
          });
          dPrevEl.innerHTML = prev.grandTotal > 0
            ? ('Mỗi kỳ: <strong>' + escHtml(global.TempoWalletUI.fmtMoney(prev.perPeriod)) + '</strong> (' + escHtml(prev.installments.length) + ' kỳ) · Tổng lãi/phí: <strong>' + escHtml(global.TempoWalletUI.fmtMoney(prev.totalInterestAndFee)) + '</strong> · Tổng: <strong class="text-cobalt">' + escHtml(global.TempoWalletUI.fmtMoney(prev.grandTotal)) + '</strong>')
            : 'Nhập số tiền để xem lịch trả góp dự kiến.';
        }
      }

      body.addEventListener('click', function (ev) {
        const kBtn = ev.target.closest('[data-qm-kind]');
        if (kBtn) {
          mKind = kBtn.getAttribute('data-qm-kind');
          body.querySelectorAll('[data-qm-kind]').forEach(function (x) { x.classList.toggle('active', x === kBtn); });
          renderReceiptWrap();
          renderDynamicRows();
          return;
        }
        const addBtn = ev.target.closest('[data-qm-add]');
        if (addBtn) {
          amtEl.value = String((Number(amtEl.value) || 0) + Number(addBtn.getAttribute('data-qm-add')));
          amtEl.dispatchEvent(new Event('input', { bubbles: true }));
          renderDynamicRows();
          return;
        }
        const cBtn = ev.target.closest('[data-qm-cat]');
        if (cBtn) {
          mCat = cBtn.getAttribute('data-qm-cat');
          body.querySelectorAll('[data-qm-cat]').forEach(function (x) { x.classList.toggle('active', x === cBtn); });
          return;
        }
        const bBtn = ev.target.closest('[data-qm-bucket]');
        if (bBtn) { mBucket = bBtn.getAttribute('data-qm-bucket'); renderDynamicRows(); return; }
        const wBtn = ev.target.closest('[data-qm-wallet]');
        if (wBtn) { mWallet = wBtn.getAttribute('data-qm-wallet'); renderDynamicRows(); return; }
        const mBtn = ev.target.closest('[data-qm-method]');
        if (mBtn) { mMethod = mBtn.getAttribute('data-qm-method'); renderDynamicRows(); return; }
        const dsBtn = ev.target.closest('[data-qm-dsrc]');
        if (dsBtn) {
          dSource = dsBtn.getAttribute('data-qm-dsrc');
          dDueManual = false;
          renderDynamicRows();
          return;
        }
        const dmBtn = ev.target.closest('[data-qm-dmode]');
        if (dmBtn) {
          dMode = dmBtn.getAttribute('data-qm-dmode');
          renderDynamicRows();
        }
      });

      advToggle.addEventListener('click', function () {
        advOpen = !advOpen;
        renderDynamicRows();
      });

      const catsBtn = body.querySelector('#btn-qm-cats');
      if (catsBtn) {
        catsBtn.addEventListener('click', function () {
          openAddCategoryModal();
        });
      }

      dPlanBtn.addEventListener('click', function () {
        dPlanned = !dPlanned;
        dPlanBtn.classList.toggle('on', dPlanned);
        dPlanBtn.setAttribute('aria-checked', dPlanned ? 'true' : 'false');
        renderDynamicRows();
      });

      dDueEl.addEventListener('change', function () { dDueManual = true; renderDynamicRows(); });
      dateEl.addEventListener('change', function () { dDueManual = false; renderDynamicRows(); });
      timeEl.addEventListener('change', renderDynamicRows);
      [amtEl, dCycEl, dCntEl, dIntEl, dRateEl, dFixedEl, dFeeEl].forEach(function (node) {
        node.addEventListener('input', renderDynamicRows);
        node.addEventListener('change', renderDynamicRows);
      });
      renderReceiptWrap();
      renderDynamicRows();

      body.querySelector('#btn-qm-save').addEventListener('click', async function () {
        const saveBtn = body.querySelector('#btn-qm-save');
        if (saveBtn) saveBtn.disabled = true;
        let newlySavedReceiptId = null;
        try {
          const noteVal = noteEl.value;
          const timeVal = timeEl && timeEl.value ? timeEl.value : (isEdit ? (existingTx.time || '') : global.TempoStore.nowTimeHm());
          const skipReceiptForPlannedDebt = mKind === 'debt' && dPlanned;

          let finalReceiptId = isEdit ? (existingTx.receiptId || null) : null;
          if (skipReceiptForPlannedDebt) {
            finalReceiptId = null;
          } else if (currentReceipt && currentReceipt.dataUrl && !currentReceipt.isExisting && global.TempoReceiptStore) {
            const savedRcpt = await global.TempoReceiptStore.putReceipt({
              dataUrl: currentReceipt.dataUrl,
              width: currentReceipt.width,
              height: currentReceipt.height,
            });
            newlySavedReceiptId = savedRcpt.id;
            finalReceiptId = savedRcpt.id;
            uiState.receiptThumbCache[finalReceiptId] = currentReceipt.dataUrl;
          } else if (removedOldReceipt) {
            finalReceiptId = null;
          }

          if (mKind === 'debt') {
            const supportsPostpaid = dSource === 'momo_vts' || dSource === 'spaylater';
            const modeToSave = supportsPostpaid ? dMode : 'installment';
            const isInst = !supportsPostpaid || modeToSave === 'installment';
            global.TempoStore.addDebtPlan({
              title: noteVal || (global.TempoLedgerUI.getAllCategories(state).find(function (c) { return c.id === mCat; }) || { name: 'Khoản dư nợ' }).name,
              source: dSource,
              vtsMode: modeToSave,
              txDate: dateEl.value,
              txTime: timeVal,
              category: mCat,
              firstDueDate: dDueEl.value,
              principal: Number(amtEl.value) || 0,
              cycle: isInst ? dCycEl.value : 'once',
              installmentsCount: isInst ? (Number(dCntEl.value) || 1) : 1,
              interestType: isInst ? dIntEl.value : 'none',
              interestRate: isInst ? (Number(dRateEl.value) || 0) : 0,
              fixedPayment: isInst ? (Number(dFixedEl.value) || 0) : 0,
              feePerPeriod: isInst ? (Number(dFeeEl.value) || 0) : 0,
              isPlanned: dPlanned,
              mergeIntoMonthly: true,
              receiptId: finalReceiptId,
              note: noteVal,
            });
            showToast('Đã ghi dư nợ mới.');
          } else {
            const payload = {
              date: dateEl.value,
              time: timeVal,
              kind: mKind,
              category: mCat,
              bucket: mBucket,
              method: mMethod,
              paymentSource: mWallet,
              walletTarget: mWallet,
              receiptId: finalReceiptId,
              amount: Number(amtEl.value) || 0,
              note: noteVal,
            };
            if (isEdit) {
              global.TempoStore.updateTransaction(existingTx.id, payload);
              if (existingTx.receiptId && existingTx.receiptId !== finalReceiptId && global.TempoReceiptStore) {
                delete uiState.receiptThumbCache[existingTx.receiptId];
                global.TempoReceiptStore.deleteReceipt(existingTx.receiptId).catch(function () {});
              }
              showToast('Đã cập nhật giao dịch.');
            } else {
              global.TempoStore.addTransaction(payload);
              showToast(mKind === 'expense' ? 'Đã ghi khoản chi.' : 'Đã ghi khoản thu.');
            }
          }
          closeModal();
        } catch (err) {
          if (newlySavedReceiptId && global.TempoReceiptStore) {
            delete uiState.receiptThumbCache[newlySavedReceiptId];
            global.TempoReceiptStore.deleteReceipt(newlySavedReceiptId).catch(function () {});
          }
          if (saveBtn) saveBtn.disabled = false;
          showToast(err.message, true);
        }
      });
    });
  }

  function openAddCategoryModal() {
    const state = global.TempoStore.getState();
    const custom = Array.isArray(state.customCategories) ? state.customCategories : [];
    const html =
      '<div class="field-group"><label class="field-label" for="new-cat-name">Tên danh mục mới</label>' +
      '<div class="inline-input-row" style="margin-top:0"><input id="new-cat-name" class="field-input" type="text" placeholder="Ví dụ: Gửi xe, Tạp hóa, Quà tặng..." /><button type="button" class="btn-primary" style="width:auto;min-width:96px" id="btn-create-cat">Thêm</button></div></div>' +
      (custom.length > 0
        ? '<div class="field-label" style="margin-bottom:6px">Danh mục bạn đã thêm</div><div class="clean-list">' +
          custom.map(function (c) {
            return '<div class="clean-row"><span class="row-title">' + escHtml(c.name) + '</span><button type="button" class="chip-pill chip-xs" data-del-cat="' + escHtml(c.id) + '">Xóa</button></div>';
          }).join('') +
          '</div>'
        : '<p class="card-sub">Chưa có danh mục tùy chỉnh nào.</p>');

    openModal('Quản lý danh mục chi tiêu', html, function (body) {
      body.querySelector('#btn-create-cat').addEventListener('click', function () {
        try {
          global.TempoStore.addExpenseCategory(body.querySelector('#new-cat-name').value);
          closeModal();
          showToast('Đã thêm danh mục mới.');
        } catch (err) {
          showToast(err.message, true);
        }
      });
      body.querySelectorAll('[data-del-cat]').forEach(function (b) {
        b.addEventListener('click', function () {
          global.TempoStore.deleteExpenseCategory(b.getAttribute('data-del-cat'));
          closeModal();
          showToast('Đã xóa danh mục.');
        });
      });
    });
  }

  function renderSettingsOtaInnerHtml() {
    const ota = uiState.otaStatus || { state: 'idle', versionName: '1.0.0', versionCode: 1, message: 'Chưa kiểm tra', progress: 0, readyToInstall: false };
    const isApk = !!(global.TempoNative && typeof global.TempoNative.getVersionJson === 'function');
    const offlineOk = typeof navigator !== 'undefined' && 'serviceWorker' in navigator;
    return (
      '<div class="drawer-head" style="margin-bottom:4px">' +
      '<strong>Ứng dụng &amp; Cập nhật (OTA)</strong>' +
      '<span class="badge ' + (offlineOk || isApk ? 'badge-emerald' : 'badge-cobalt') + '">' + (isApk ? 'Android Offline' : (offlineOk ? 'PWA Offline 100%' : 'Local Web')) + '</span>' +
      '</div>' +
      '<div class="card-sub tnum" style="margin-bottom:8px">Phiên bản: <strong>v' + escHtml(ota.versionName || '1.0.0') + '</strong> · ' + escHtml(ota.message || 'Sẵn sàng.') + '</div>' +
      (ota.state === 'downloading'
        ? '<div class="progress-track" style="margin-bottom:8px"><div class="progress-fill cobalt" style="width:' + Math.round((ota.progress || 0) * 100) + '%"></div></div>'
        : '') +
      '<div class="btn-row-2">' +
      '<button type="button" class="btn-soft active" id="set-check-ota"' + (ota.state === 'downloading' ? ' disabled' : '') + '>Kiểm tra bản mới</button>' +
      ((ota.state === 'available' || ota.readyToInstall)
        ? '<button type="button" class="btn-primary" id="set-install-ota">' + (ota.readyToInstall ? 'Cài đặt ngay' : 'Tải &amp; cài đặt') + '</button>'
        : '<button type="button" class="btn-soft" id="set-load-demo">Nạp dữ liệu mẫu</button>') +
      '</div>'
    );
  }

  function bindSettingsOtaEvents(otaBox) {
    if (!otaBox) return;
    const checkBtn = otaBox.querySelector('#set-check-ota');
    if (checkBtn) {
      checkBtn.addEventListener('click', function () {
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          showToast('Đang ngoại tuyến — không thể kiểm tra bản cập nhật OTA.', true);
          return;
        }
        if (global.TempoNative && typeof global.TempoNative.checkUpdate === 'function') {
          uiState.otaStatus.state = 'checking';
          uiState.otaStatus.message = 'Đang kiểm tra bản mới trên GitHub Releases...';
          refreshSettingsOtaBox();
          global.TempoNative.checkUpdate();
        } else {
          showToast('OTA tự cài đặt hoạt động khi mở bằng file Tempo.apk trên Android.');
        }
      });
    }
    const installBtn = otaBox.querySelector('#set-install-ota');
    if (installBtn && global.TempoNative && typeof global.TempoNative.downloadAndInstall === 'function') {
      installBtn.addEventListener('click', function () {
        if (!uiState.otaStatus.readyToInstall && typeof navigator !== 'undefined' && navigator.onLine === false) {
          showToast('Đang ngoại tuyến — cần có mạng để tải bản cập nhật.', true);
          return;
        }
        global.TempoNative.downloadAndInstall();
      });
    }
    const demoBtn = otaBox.querySelector('#set-load-demo');
    if (demoBtn) {
      demoBtn.addEventListener('click', function () {
        global.TempoStore.loadDemoSample();
        uiState.selectedDate = null;
        closeModal();
        showToast('Đã nạp dữ liệu mẫu ẩn danh.');
      });
    }
  }

  function refreshSettingsOtaBox() {
    const settingsBtn = el('btn-header-settings');
    const ota = uiState.otaStatus || {};
    if (settingsBtn) {
      settingsBtn.classList.toggle('has-update-dot', ota.state === 'available' || Boolean(ota.readyToInstall));
    }
    const otaBox = el('set-ota-box');
    if (otaBox) {
      otaBox.innerHTML = renderSettingsOtaInnerHtml();
      bindSettingsOtaEvents(otaBox);
    }
  }

  function readNativeRefreshInfo() {
    try {
      if (global.TempoNative && typeof global.TempoNative.getDisplayRefreshRate === 'function') {
        const raw = global.TempoNative.getDisplayRefreshRate();
        if (raw) return JSON.parse(raw);
      }
    } catch (_e) {}
    return null;
  }

  function measureRefreshRateOnce(targetEl, durationMs) {
    if (!targetEl) return;
    const nativeInfo = readNativeRefreshInfo();
    const curHz = nativeInfo ? Math.round(Number(nativeInfo.currentHz) || 0) : 0;
    const maxHz = nativeInfo ? Math.round(Number(nativeInfo.maxHz) || 0) : 0;
    if (typeof requestAnimationFrame !== 'function' || typeof performance === 'undefined' || typeof performance.now !== 'function') {
      targetEl.textContent = maxHz > 0
        ? ('Tần số màn hình: ' + (curHz || maxHz) + ' Hz')
        : 'Tần số khung hình: trình duyệt không hỗ trợ đo rAF';
      return;
    }

    const maxMs = Math.max(300, Number(durationMs) || 800);
    let startTs = null;
    let frames = 0;

    function tick(now) {
      if (!targetEl.isConnected) return;
      if (startTs === null) {
        startTs = now;
        requestAnimationFrame(tick);
        return;
      }
      frames += 1;
      const elapsed = now - startTs;
      if (elapsed >= maxMs && frames >= 2) {
        const fps = Math.max(1, Math.round((frames * 1000) / elapsed));
        if (maxHz > 0) {
          if (fps >= 85) {
            targetEl.textContent = 'Tần số khung hình: ~' + fps + ' FPS (Màn hình ' + (curHz || maxHz) + ' Hz · Mượt cao)';
          } else if (maxHz >= 90) {
            targetEl.textContent = 'Tần số khung hình: ~' + fps + ' FPS / Màn ' + maxHz + ' Hz (Bật 120Hz cho Tempo ở Cài đặt máy)';
          } else {
            targetEl.textContent = 'Tần số khung hình: ~' + fps + ' FPS (Màn hình ' + (curHz || maxHz) + ' Hz)';
          }
        } else {
          targetEl.textContent = 'Tần số khung hình: ~' + fps + ' FPS' + (fps >= 85 ? ' (Mượt cao)' : '');
        }
        return;
      }
      requestAnimationFrame(tick);
    }

    requestAnimationFrame(tick);
  }

  function openFinanceSettingsModal() {
    const state = global.TempoStore.getState();
    const ps = state.paySchedule || global.TempoStore.defaultPaySchedule();
    const wl = global.TempoStore.getWalletLabels(state);
    const bc = state.budgetConfig || {};
    const recList = Array.isArray(state.recurringIncomes) ? state.recurringIncomes : [];
    const srcList = global.TempoStore.getDebtSources(state);
    let mode = ps.mode || 'weekly';
    let debtOn = state.enableDebtTracking !== false;
    let salaryMode = ps.salaryMode === 'fixed' ? 'fixed' : 'shifts';

    const wdOpts = ['', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật'];

    const recRowsHtml = recList.length
      ? recList.map(function (inc) {
          const cycleTxt = inc.cycle === 'weekly' ? ('Mỗi ' + (wdOpts[inc.day] || 'Thứ 2')) : ('Ngày ' + inc.day + '/tháng');
          const walletTxt = inc.targetWallet === 'vault' ? wl.vault : wl.spendable;
          return (
            '<div class="clean-row">' +
            '<div class="row-main"><div class="row-title">' + escHtml(inc.name) + '</div>' +
            '<div class="row-meta tnum">' + escHtml(global.TempoWalletUI.fmtMoney(inc.amount)) + ' · ' + escHtml(cycleTxt) + ' · ' + escHtml(walletTxt) + '</div></div>' +
            '<div class="row-right" style="flex-direction:row;align-items:center;gap:6px">' +
            '<button type="button" class="switch-pill ' + (inc.enabled ? 'on' : '') + '" data-fs-rec-toggle="' + escHtml(inc.id) + '" role="switch" aria-checked="' + (inc.enabled ? 'true' : 'false') + '" aria-label="Bật tắt thu nhập định kỳ"></button>' +
            '<button type="button" class="chip-pill chip-xs" data-fs-rec-del="' + escHtml(inc.id) + '">Xóa</button>' +
            '</div></div>'
          );
        }).join('')
      : '<p class="card-sub">Chưa có khoản thu định kỳ nào (trợ cấp, học bổng, phụ cấp...).</p>';

    const srcRowsHtml = srcList.map(function (sc) {
      const isDef = ['momo_vts', 'spaylater', 'momo_loan', 'other'].indexOf(sc.id) !== -1;
      return (
        '<div class="clean-row">' +
        '<div class="row-main" style="display:flex;align-items:center;gap:8px">' +
        '<input type="color" class="fs-src-color" data-fs-src-color="' + escHtml(sc.id) + '" value="' + escHtml(sc.color || '#64748b') + '" aria-label="Màu nguồn nợ" style="width:28px;height:28px;padding:0;border:0;background:transparent;cursor:pointer" />' +
        '<input type="text" class="field-input" data-fs-src-label="' + escHtml(sc.id) + '" value="' + escHtml(sc.label) + '" style="flex:1;padding:6px 10px" />' +
        '</div>' +
        '<div class="row-right">' +
        '<button type="button" class="chip-pill chip-xs ' + (sc.hidden ? 'active' : '') + '" data-fs-src-vis="' + escHtml(sc.id) + '" data-hidden="' + (sc.hidden ? '1' : '0') + '">' +
        (sc.hidden ? 'Hiện lại' : (isDef ? 'Ẩn' : 'Xóa')) +
        '</button>' +
        '</div></div>'
      );
    }).join('');

    const html =
      '<div class="clean-row" style="padding:2px 0 10px">' +
      '<div><strong>Chế độ theo dõi Nợ</strong><div class="card-sub">Tắt nếu bạn chưa có nợ để ẩn gọn tab Dư nợ</div></div>' +
      '<button type="button" id="fs-debt-on" class="switch-pill ' + (debtOn ? 'on' : '') + '" role="switch" aria-checked="' + (debtOn ? 'true' : 'false') + '" aria-label="Bật tắt chế độ theo dõi Nợ"></button>' +
      '</div>' +
      '<div class="field-group"><span class="field-label">Nhãn ví &amp; Định mức chi tiêu</span>' +
      '<div class="btn-row-2">' +
      '<input id="fs-lbl-spend" class="field-input" type="text" placeholder="Nhãn ví tiêu xài" value="' + escHtml(wl.spendable) + '" />' +
      '<input id="fs-lbl-vault" class="field-input" type="text" placeholder="Nhãn hũ nợ" value="' + escHtml(wl.vault) + '" />' +
      '</div>' +
      '<div class="btn-row-2" style="margin-top:6px">' +
      '<div><label class="field-label" for="fs-living">Định mức tuần (đ)</label><input id="fs-living" class="field-input tnum" type="number" min="0" step="10000" value="' + escHtml(bc.weeklyLivingBudget || 0) + '" /></div>' +
      '<div><label class="field-label" for="fs-floor">Sàn an toàn (đ)</label><input id="fs-floor" class="field-input tnum" type="number" min="0" step="10000" value="' + escHtml(bc.safetyFloor || 0) + '" /></div>' +
      '</div></div>' +
      '<div class="field-group"><span class="field-label">Chu kỳ nhận lương</span>' +
      '<div class="pill-row" style="margin-bottom:8px">' +
      [
        { id: 'weekly', label: 'Hàng tuần' },
        { id: 'biweekly', label: '2 tuần/lần' },
        { id: 'monthly', label: 'Hàng tháng' },
        { id: 'none', label: 'Tự do' },
      ].map(function (m) {
        return '<button type="button" class="chip-pill chip-xs ' + (mode === m.id ? 'active' : '') + '" data-fs-mode="' + m.id + '">' + m.label + '</button>';
      }).join('') +
      '</div>' +
      '<div id="fs-ps-weekly" ' + (mode === 'weekly' || mode === 'biweekly' ? '' : 'hidden') + '>' +
      '<div class="btn-row-2">' +
      '<div><label class="field-label" for="fs-wd">Thứ trả lương</label><select id="fs-wd" class="field-input">' +
      [1, 2, 3, 4, 5, 6, 7].map(function (d) { return '<option value="' + d + '"' + (Number(ps.paydayWeekday) === d ? ' selected' : '') + '>' + wdOpts[d] + '</option>'; }).join('') +
      '</select></div>' +
      '<div><label class="field-label" for="fs-offset">Độ trễ chốt công (ngày)</label><input id="fs-offset" class="field-input tnum" type="number" min="' + (mode === 'biweekly' ? 14 : 0) + '" max="60" value="' + escHtml(ps.settleOffsetDays != null ? ps.settleOffsetDays : (mode === 'biweekly' ? 14 : 10)) + '" /></div>' +
      '</div>' +
      '<div id="fs-ps-anchor-wrap" style="margin-top:6px" ' + (mode === 'biweekly' ? '' : 'hidden') + '>' +
      '<label class="field-label" for="fs-anchor">Ngày mốc nhận lương 2 tuần/lần</label>' +
      '<input id="fs-anchor" class="field-input tnum" type="date" value="' + escHtml(ps.biweeklyAnchor || state.today) + '" /></div>' +
      '</div>' +
      '<div id="fs-ps-monthly" ' + (mode === 'monthly' ? '' : 'hidden') + '>' +
      '<div class="btn-row-2">' +
      '<div><label class="field-label" for="fs-mday">Ngày nhận (1–31)</label><input id="fs-mday" class="field-input tnum" type="number" min="1" max="31" value="' + escHtml(ps.monthlyDay || 5) + '" /></div>' +
      '<div><label class="field-label" for="fs-smode">Cách tính</label><select id="fs-smode" class="field-input">' +
      '<option value="shifts"' + (salaryMode === 'shifts' ? ' selected' : '') + '>Cộng theo ca</option>' +
      '<option value="fixed"' + (salaryMode === 'fixed' ? ' selected' : '') + '>Lương cố định</option></select></div>' +
      '</div>' +
      '<div id="fs-ps-fixed-wrap" style="margin-top:6px" ' + (salaryMode === 'fixed' ? '' : 'hidden') + '>' +
      '<label class="field-label" for="fs-fixed">Lương tháng cố định (đ)</label>' +
      '<input id="fs-fixed" class="field-input tnum" type="number" min="0" step="100000" value="' + escHtml(ps.fixedAmount || 0) + '" /></div>' +
      '</div>' +
      '<button type="button" class="btn-primary" style="width:100%;margin-top:10px" id="btn-save-finance-core">Lưu cài đặt ví &amp; lương</button>' +
      '</div>' +
      '<div class="field-group" style="margin-top:14px"><span class="field-label">Thu nhập định kỳ</span>' +
      '<div class="clean-list">' + recRowsHtml + '</div>' +
      '<div class="btn-row-2" style="margin-top:8px">' +
      '<input id="fs-rec-name" class="field-input" type="text" placeholder="Tên (VD: Trợ cấp)" />' +
      '<input id="fs-rec-amt" class="field-input tnum" type="number" min="0" step="10000" placeholder="Số tiền (đ)" />' +
      '</div>' +
      '<div class="btn-row-2" style="margin-top:6px">' +
      '<select id="fs-rec-cycle" class="field-input"><option value="monthly">Hàng tháng</option><option value="weekly">Hàng tuần</option></select>' +
      '<input id="fs-rec-day" class="field-input tnum" type="number" min="1" max="31" value="1" placeholder="Ngày/Thứ" />' +
      '</div>' +
      '<div class="inline-input-row" style="margin-top:6px">' +
      '<select id="fs-rec-wallet" class="field-input"><option value="spendable">Vào ' + escHtml(wl.spendable) + '</option><option value="vault">Vào ' + escHtml(wl.vault) + '</option></select>' +
      '<button type="button" class="btn-soft active" id="btn-fs-rec-add">Thêm</button>' +
      '</div></div>' +
      '<div class="field-group" style="margin-top:14px"><span class="field-label">Nguồn nợ tùy chỉnh</span>' +
      '<div class="clean-list">' + srcRowsHtml + '</div>' +
      '<div class="inline-input-row" style="margin-top:8px">' +
      '<input id="fs-new-src-color" type="color" value="#0ea5e9" aria-label="Màu nguồn nợ mới" style="width:32px;height:36px;padding:0;border:0;background:transparent;cursor:pointer" />' +
      '<input id="fs-new-src-label" class="field-input" type="text" placeholder="Thêm nguồn (VD: Thẻ tín dụng)" />' +
      '<button type="button" class="btn-soft active" id="btn-fs-src-add">Thêm</button>' +
      '</div></div>';

    openModal('Cài đặt tài chính', html, function (body) {
      const debtBtn = body.querySelector('#fs-debt-on');
      const offsetEl = body.querySelector('#fs-offset');
      const weeklyBox = body.querySelector('#fs-ps-weekly');
      const anchorWrap = body.querySelector('#fs-ps-anchor-wrap');
      const monthlyBox = body.querySelector('#fs-ps-monthly');
      const fixedWrap = body.querySelector('#fs-ps-fixed-wrap');
      const smodeEl = body.querySelector('#fs-smode');

      debtBtn.addEventListener('click', function () {
        debtOn = !debtOn;
        debtBtn.classList.toggle('on', debtOn);
        debtBtn.setAttribute('aria-checked', debtOn ? 'true' : 'false');
      });

      function syncModeUi() {
        weeklyBox.hidden = !(mode === 'weekly' || mode === 'biweekly');
        anchorWrap.hidden = mode !== 'biweekly';
        monthlyBox.hidden = mode !== 'monthly';
        fixedWrap.hidden = salaryMode !== 'fixed';
        if (offsetEl) offsetEl.min = mode === 'biweekly' ? '14' : '0';
        body.querySelectorAll('[data-fs-mode]').forEach(function (b) {
          b.classList.toggle('active', b.getAttribute('data-fs-mode') === mode);
        });
      }

      body.querySelectorAll('[data-fs-mode]').forEach(function (b) {
        b.addEventListener('click', function () {
          mode = b.getAttribute('data-fs-mode') || 'weekly';
          if (mode === 'biweekly' && offsetEl && (Number(offsetEl.value) || 0) < 14) {
            offsetEl.value = '14';
          }
          syncModeUi();
        });
      });

      if (smodeEl) {
        smodeEl.addEventListener('change', function () {
          salaryMode = smodeEl.value === 'fixed' ? 'fixed' : 'shifts';
          fixedWrap.hidden = salaryMode !== 'fixed';
        });
      }

      bindStoreClick(body.querySelector('#btn-save-finance-core'), function () {
        global.TempoStore.setEnableDebtTracking(debtOn);
        global.TempoStore.updateWalletLabels({
          spendable: body.querySelector('#fs-lbl-spend').value,
          vault: body.querySelector('#fs-lbl-vault').value,
        });
        global.TempoStore.updateBudgetConfig({
          weeklyLivingBudget: Math.max(0, Math.round(Number(body.querySelector('#fs-living').value) || 0)),
          safetyFloor: Math.max(0, Math.round(Number(body.querySelector('#fs-floor').value) || 0)),
        });
        const rawOffsetVal = Number(offsetEl ? offsetEl.value : 0);
        global.TempoStore.updatePaySchedule({
          mode: mode,
          paydayWeekday: Number(body.querySelector('#fs-wd').value) || 4,
          settleOffsetDays: mode === 'biweekly' ? Math.max(14, rawOffsetVal || 14) : rawOffsetVal,
          biweeklyAnchor: body.querySelector('#fs-anchor').value || '',
          monthlyDay: Number(body.querySelector('#fs-mday').value) || 5,
          salaryMode: salaryMode,
          fixedAmount: Math.max(0, Math.round(Number(body.querySelector('#fs-fixed').value) || 0)),
        });
        body.querySelectorAll('[data-fs-src-label]').forEach(function (inp) {
          const id = inp.getAttribute('data-fs-src-label');
          const cInp = body.querySelector('[data-fs-src-color="' + id + '"]');
          const nextLbl = inp.value.trim();
          if (nextLbl) {
            global.TempoStore.updateDebtSource(id, {
              label: nextLbl,
              color: cInp ? cInp.value : undefined,
            });
          }
        });
        closeModal();
        showToast('Đã lưu cài đặt tài chính.');
      });

      bindStoreClick(body.querySelector('#btn-fs-rec-add'), function () {
        global.TempoStore.addRecurringIncome({
          name: body.querySelector('#fs-rec-name').value,
          amount: Number(body.querySelector('#fs-rec-amt').value) || 0,
          cycle: body.querySelector('#fs-rec-cycle').value,
          day: Number(body.querySelector('#fs-rec-day').value) || 1,
          targetWallet: body.querySelector('#fs-rec-wallet').value,
        });
        openFinanceSettingsModal();
        showToast('Đã thêm thu nhập định kỳ.');
      });

      body.querySelectorAll('[data-fs-rec-toggle]').forEach(function (btn) {
        bindStoreClick(btn, function () {
          global.TempoStore.toggleRecurringIncome(btn.getAttribute('data-fs-rec-toggle'));
          openFinanceSettingsModal();
        });
      });

      body.querySelectorAll('[data-fs-rec-del]').forEach(function (btn) {
        bindStoreClick(btn, function () {
          global.TempoStore.deleteRecurringIncome(btn.getAttribute('data-fs-rec-del'));
          openFinanceSettingsModal();
          showToast('Đã xóa khoản thu định kỳ.');
        });
      });

      bindStoreClick(body.querySelector('#btn-fs-src-add'), function () {
        global.TempoStore.addDebtSource({
          label: body.querySelector('#fs-new-src-label').value,
          color: body.querySelector('#fs-new-src-color').value,
        });
        openFinanceSettingsModal();
        showToast('Đã thêm nguồn nợ mới.');
      });

      body.querySelectorAll('[data-fs-src-vis]').forEach(function (btn) {
        bindStoreClick(btn, function () {
          const id = btn.getAttribute('data-fs-src-vis');
          const isHidden = btn.getAttribute('data-hidden') === '1';
          if (isHidden) {
            global.TempoStore.updateDebtSource(id, { hidden: false });
          } else {
            global.TempoStore.deleteDebtSource(id);
          }
          openFinanceSettingsModal();
        });
      });
    });
  }

  function openSettingsModal() {
    const state = global.TempoStore.getState();
    const isRealTime = state.useRealTime !== false;
    const native = global.TempoNative;
    const syncSvc = global.TempoFamilySync;
    const syncCfg = syncSvc ? syncSvc.getConfig() : null;
    const syncSum = syncSvc ? syncSvc.getShareSummary(state) : { sharedCourses: 0, hiddenCourses: 0, sharedEvents: 0, hiddenEvents: 0 };
    const syncBadge = syncCfg && syncCfg.enabled
      ? '<span class="badge badge-emerald" style="padding:1px 7px;font-size:0.66rem">Đang bật · ' + syncSum.sharedCourses + ' môn</span>'
      : '<span class="badge" style="padding:1px 7px;font-size:0.66rem">Chưa bật</span>';
    const remInfo = loadReminderConfigWithMeta();
    const remCfg = remInfo.config;
    const remActiveCount = [remCfg.beforeClassEnabled, remCfg.dayBeforeEnabled, remCfg.nextWeekEnabled, remCfg.morningEnabled].filter(Boolean).length;
    const remBadge = remInfo.isNative && !remInfo.permissionGranted
      ? '<span class="badge badge-amber" style="padding:1px 7px;font-size:0.66rem">Chưa cấp quyền</span>'
      : (remActiveCount > 0
        ? '<span class="badge badge-emerald" style="padding:1px 7px;font-size:0.66rem">' + remActiveCount + '/4 mốc bật</span>'
        : '<span class="badge" style="padding:1px 7px;font-size:0.66rem">Đang tắt</span>');
    const reminderBtn =
      '<button type="button" class="btn-soft family-sync-entry" style="width:100%;margin-top:6px" id="set-reminders">' +
      '<span>Thông báo nhắc lịch (Hệ thống)</span>' + remBadge + '</button>';
    const familySyncBtn = syncSvc
      ? '<button type="button" class="btn-soft family-sync-entry" style="width:100%;margin-top:6px" id="set-family-sync">' +
        '<span>Đồng bộ lịch học cho mẹ</span>' + syncBadge + '</button>'
      : '';
    const widgetSettings = native && typeof native.requestPinWidget === 'function'
      ? '<div class="field-group">' +
        '<span class="field-label">Widget màn hình chính</span>' +
        '<p class="card-sub">Số dư và lịch sẽ hiển thị trên màn hình chính.</p>' +
        '<button type="button" class="btn-soft active" data-pin-widget="overview">Ghim Widget Tổng quan (4×2)</button>' +
        '<button type="button" class="btn-soft" data-pin-widget="quickbar">Ghim thanh Ghi nhanh (4×1)</button>' +
        '</div>'
      : '';

    const html =
      '<div class="field-group">' +
      '<span class="field-label">Sao lưu &amp; Quản lý dữ liệu (Offline)</span>' +
      '<div class="btn-row-2">' +
      '<button type="button" class="btn-soft active" id="set-import-json">Nhập JSON</button>' +
      '<button type="button" class="btn-soft" id="set-export-json">Xuất sao lưu</button>' +
      '</div>' +
      '<button type="button" class="btn-soft active" style="width:100%;margin-top:6px" id="set-finance-settings">Cài đặt tài chính (lương, ví, nguồn nợ)</button>' +
      '<button type="button" class="btn-soft" style="width:100%;margin-top:6px" id="set-manage-cats">Quản lý danh mục chi tiêu</button>' +
      '<button type="button" class="btn-soft" style="width:100%;margin-top:6px" id="set-manage-shifts">Quản lý mẫu ca làm</button>' +
      reminderBtn +
      familySyncBtn +
      '</div>' +
      '<div class="field-group">' +
      '<div class="drawer-head" style="margin-bottom:4px">' +
      '<label class="field-label" for="input-sim-today" style="margin-bottom:0">Thời gian hệ thống</label>' +
      (isRealTime
        ? '<span class="badge badge-emerald" style="padding:1px 7px;font-size:0.66rem">Thời gian thực</span>'
        : '<span class="badge badge-amber" style="padding:1px 7px;font-size:0.66rem">Đang mô phỏng</span>') +
      '</div>' +
      '<div class="inline-input-row" style="margin-top:0">' +
      '<input id="input-sim-today" class="field-input tnum" type="date" value="' + escHtml(state.today) + '" />' +
      '<button type="button" class="btn-soft" id="set-save-today">Đặt ngày</button>' +
      '<button type="button" class="btn-soft ' + (!isRealTime ? 'active' : '') + '" id="set-realtime">Thực tế</button>' +
      '</div>' +
      '</div>' +
      widgetSettings +
      '<div id="set-ota-box" class="debt-preview-box" style="margin-bottom:10px">' +
      renderSettingsOtaInnerHtml() +
      '</div>' +
      '<div class="clean-row" style="padding:4px 0 6px">' +
      '<span class="card-sub tnum" id="set-receipt-stats">Ảnh món đồ offline: đang kiểm tra...</span>' +
      '<button type="button" class="chip-pill chip-xs" id="set-clean-receipts">Dọn ảnh &gt; 30 ngày</button>' +
      '</div>' +
      '<div class="clean-row" style="padding:0 0 10px">' +
      '<span class="card-sub tnum" id="set-hz-stats">Tần số khung hình: đang đo...</span>' +
      '</div>' +
      '<button type="button" class="btn-soft danger" style="width:100%" id="set-reset-data">Xóa toàn bộ dữ liệu về trống</button>';

    openModal('Cài đặt & Dữ liệu', html, function (body) {
      body.querySelectorAll('[data-pin-widget]').forEach(function (button) {
        button.addEventListener('click', function () {
          const kind = button.getAttribute('data-pin-widget');
          if ((!native.isPinWidgetSupported || native.isPinWidgetSupported()) && native.requestPinWidget(kind)) {
            showToast('Chọn Thêm trong hộp thoại Android để ghim Widget.');
          } else {
            showToast('Nhấn giữ màn hình chính, chọn Tiện ích rồi tìm Tempo để thêm Widget.');
          }
        });
      });
      body.querySelector('#set-import-json').addEventListener('click', function () {
        closeModal();
        el('json-file-input').click();
      });
      body.querySelector('#set-export-json').addEventListener('click', function () {
        downloadBackupJson();
        closeModal();
      });
      body.querySelector('#set-finance-settings').addEventListener('click', function () {
        openFinanceSettingsModal();
      });
      body.querySelector('#set-manage-cats').addEventListener('click', function () {
        openAddCategoryModal();
      });
      body.querySelector('#set-manage-shifts').addEventListener('click', function () {
        global.TempoImporterUI.openImporterModal(openModal, closeModal, showToast, 'shifts');
      });
      const remBtn = body.querySelector('#set-reminders');
      if (remBtn) {
        remBtn.addEventListener('click', function () {
          openReminderSettingsModal();
        });
      }
      const fsEntryBtn = body.querySelector('#set-family-sync');
      if (fsEntryBtn) {
        fsEntryBtn.addEventListener('click', function () {
          openFamilySyncModal();
        });
      }
      body.querySelector('#set-save-today').addEventListener('click', function () {
        const inp = body.querySelector('#input-sim-today');
        if (!inp) return;
        try {
          uiState.selectedDate = inp.value;
          uiState.txMonth = inp.value.slice(0, 7);
          global.TempoStore.setToday(inp.value);
          closeModal();
          showToast('Đã đặt ngày mô phỏng.');
        } catch (err) {
          showToast(err.message, true);
        }
      });
      body.querySelector('#set-realtime').addEventListener('click', function () {
        uiState.selectedDate = null;
        uiState.txMonth = null;
        global.TempoStore.enableRealTime();
        closeModal();
        showToast('Đã đồng bộ về thời gian thực.');
      });
      bindSettingsOtaEvents(body.querySelector('#set-ota-box'));
      const rcptStatsEl = body.querySelector('#set-receipt-stats');
      function refreshReceiptStats() {
        if (!rcptStatsEl || !global.TempoReceiptStore) return;
        global.TempoReceiptStore.getStats().then(function (stInfo) {
          if (!rcptStatsEl.isConnected) return;
          const mb = (stInfo.totalBytes / (1024 * 1024)).toFixed(2);
          rcptStatsEl.textContent = 'Ảnh món đồ offline: ' + stInfo.count + ' ảnh (' + mb + ' MB)';
        }).catch(function () {});
      }
      refreshReceiptStats();
      measureRefreshRateOnce(body.querySelector('#set-hz-stats'), 800);
      const cleanRcptBtn = body.querySelector('#set-clean-receipts');
      if (cleanRcptBtn && global.TempoReceiptStore) {
        cleanRcptBtn.addEventListener('click', async function () {
          const curSt = global.TempoStore.getState();
          const keepIds = new Set((curSt.transactions || []).map(function (t) { return t.receiptId; }).filter(Boolean));
          const res = await global.TempoReceiptStore.cleanupOlderThanDays(30, keepIds);
          if (res.deletedCount > 0) {
            const delSet = new Set(res.deletedIds);
            let changed = false;
            curSt.transactions.forEach(function (t) {
              if (t.receiptId && delSet.has(t.receiptId)) {
                t.receiptId = null;
                changed = true;
              }
            });
            res.deletedIds.forEach(function (id) { delete uiState.receiptThumbCache[id]; });
            if (changed) global.TempoStore.save(curSt);
          }
          refreshReceiptStats();
          showToast(res.deletedCount > 0 ? ('Đã dọn ' + res.deletedCount + ' ảnh món đồ cũ.') : 'Không có ảnh nào quá 30 ngày hoặc dư thừa.');
        });
      }
      body.querySelector('#set-reset-data').addEventListener('click', function () {
        openConfirmModal({
          title: 'Xóa toàn bộ dữ liệu về trống',
          message: 'Thao tác này sẽ xóa toàn bộ ví, dư nợ, lịch học, ca làm và giao dịch hiện có trên máy. Hãy chắc chắn bạn đã xuất sao lưu JSON trước.',
          confirmLabel: 'Xóa về trống',
          onConfirm: function () {
            uiState.selectedDate = null;
            uiState.txSelectMode = false;
            uiState.txSelectedIds = {};
            global.TempoStore.resetToEmpty();
            showToast('Đã đặt lại dữ liệu trống.');
          },
        });
      });
    });
  }

  function openReminderSettingsModal() {
    const info = loadReminderConfigWithMeta();
    const cfg = info.config;
    const native = global.TempoNative;
    const weekdayOptions = [
      [1, 'Thứ 2'], [2, 'Thứ 3'], [3, 'Thứ 4'], [4, 'Thứ 5'],
      [5, 'Thứ 6'], [6, 'Thứ 7'], [7, 'Chủ Nhật'],
    ].map(function (pair) {
      return '<option value="' + pair[0] + '"' + (cfg.nextWeekDayOfWeek === pair[0] ? ' selected' : '') + '>' + pair[1] + '</option>';
    }).join('');
    const leadOptions = [30, 45, 60, 90].map(function (mins) {
      return '<option value="' + mins + '"' + (cfg.beforeClassMinutes === mins ? ' selected' : '') + '>Trước ' + mins + ' phút</option>';
    }).join('');

    const statusBanner = info.isNative
      ? (info.permissionGranted
        ? '<div class="debt-preview-box" style="margin-bottom:10px"><div class="clean-row" style="padding:0"><span class="card-sub">Thông báo hệ thống Android đã sẵn sàng (chạy offline).</span><span class="badge badge-emerald">Đã cấp quyền</span></div></div>'
        : '<div class="warn-strip" style="margin-bottom:10px;justify-content:space-between;align-items:center"><span>Cần cấp quyền Thông báo để máy nhắc đúng giờ khi đóng app.</span><button type="button" class="btn-soft active" id="rem-req-perm" style="white-space:nowrap;flex-shrink:0">Cấp quyền</button></div>')
      : '<div class="debt-preview-box" style="margin-bottom:10px"><p class="card-sub" style="margin:0">Trên trình duyệt PWA không đặt được báo thức nền (Zero-Server). Cài đặt này sẽ tự động đồng bộ khi dùng bản APK Android.</p></div>';

    const html =
      statusBanner +
      '<p class="card-sub" style="margin:0 0 10px">Chỉ nhắc <strong>Lịch học &amp; Sự kiện</strong> (không nhắc ca làm). Tự bỏ qua buổi đã đánh dấu nghỉ và kèm ghi chú ngày.</p>' +
      '<div class="debt-preview-box" style="margin-bottom:8px">' +
      '<div class="clean-row" style="padding:0 0 6px">' +
      '<label for="rem-bc-on" class="field-label" style="margin:0">1. Nhắc trước giờ học</label>' +
      '<input id="rem-bc-on" type="checkbox"' + (cfg.beforeClassEnabled ? ' checked' : '') + ' />' +
      '</div>' +
      '<select id="rem-bc-min" class="field-input">' + leadOptions + '</select>' +
      '</div>' +
      '<div class="debt-preview-box" style="margin-bottom:8px">' +
      '<div class="clean-row" style="padding:0 0 6px">' +
      '<label for="rem-db-on" class="field-label" style="margin:0">2. Nhắc trước 1 ngày (lịch ngày mai)</label>' +
      '<input id="rem-db-on" type="checkbox"' + (cfg.dayBeforeEnabled ? ' checked' : '') + ' />' +
      '</div>' +
      '<input id="rem-db-time" class="field-input tnum" type="time" value="' + fmtHourMinInput(cfg.dayBeforeHour, cfg.dayBeforeMinute) + '" />' +
      '</div>' +
      '<div class="debt-preview-box" style="margin-bottom:8px">' +
      '<div class="clean-row" style="padding:0 0 6px">' +
      '<label for="rem-nw-on" class="field-label" style="margin:0">3. Nhắc lịch tuần sau</label>' +
      '<input id="rem-nw-on" type="checkbox"' + (cfg.nextWeekEnabled ? ' checked' : '') + ' />' +
      '</div>' +
      '<div class="inline-input-row" style="margin-top:0">' +
      '<select id="rem-nw-day" class="field-input" style="flex:1">' + weekdayOptions + '</select>' +
      '<input id="rem-nw-time" class="field-input tnum" type="time" style="flex:1" value="' + fmtHourMinInput(cfg.nextWeekHour, cfg.nextWeekMinute) + '" />' +
      '</div>' +
      '</div>' +
      '<div class="debt-preview-box" style="margin-bottom:10px">' +
      '<div class="clean-row" style="padding:0 0 6px">' +
      '<label for="rem-mg-on" class="field-label" style="margin:0">4. Nhắc buổi sáng hôm nay</label>' +
      '<input id="rem-mg-on" type="checkbox"' + (cfg.morningEnabled ? ' checked' : '') + ' />' +
      '</div>' +
      '<input id="rem-mg-time" class="field-input tnum" type="time" value="' + fmtHourMinInput(cfg.morningHour, cfg.morningMinute) + '" />' +
      '</div>' +
      '<div class="field-group">' +
      '<span class="field-label">Gửi thử thông báo ngay</span>' +
      '<div class="pill-row">' +
      '<button type="button" class="chip-pill chip-xs" data-rem-test="before_class">1 tiếng</button>' +
      '<button type="button" class="chip-pill chip-xs" data-rem-test="day_before">Trước 1 ngày</button>' +
      '<button type="button" class="chip-pill chip-xs" data-rem-test="next_week">Tuần sau</button>' +
      '<button type="button" class="chip-pill chip-xs" data-rem-test="morning">Buổi sáng</button>' +
      '</div>' +
      '</div>' +
      '<div class="btn-row-2">' +
      '<button type="button" class="btn-soft" id="rem-back-settings">Quay lại</button>' +
      '<button type="button" class="btn-primary" id="rem-save-btn">Lưu cài đặt</button>' +
      '</div>';

    openModal('Thông báo nhắc lịch', html, function (body) {
      const reqPermBtn = body.querySelector('#rem-req-perm');
      if (reqPermBtn && native && typeof native.requestNotificationPermission === 'function') {
        reqPermBtn.addEventListener('click', function () {
          native.requestNotificationPermission();
        });
      }
      body.querySelector('#rem-back-settings').addEventListener('click', function () {
        openSettingsModal();
      });
      body.querySelector('#rem-save-btn').addEventListener('click', function () {
        const dbTime = parseHourMinInput(body.querySelector('#rem-db-time').value, cfg.dayBeforeHour, cfg.dayBeforeMinute);
        const nwTime = parseHourMinInput(body.querySelector('#rem-nw-time').value, cfg.nextWeekHour, cfg.nextWeekMinute);
        const mgTime = parseHourMinInput(body.querySelector('#rem-mg-time').value, cfg.morningHour, cfg.morningMinute);
        const savedRem = saveReminderConfig({
          beforeClassEnabled: body.querySelector('#rem-bc-on').checked,
          beforeClassMinutes: Number(body.querySelector('#rem-bc-min').value) || 60,
          dayBeforeEnabled: body.querySelector('#rem-db-on').checked,
          dayBeforeHour: dbTime.hour,
          dayBeforeMinute: dbTime.minute,
          nextWeekEnabled: body.querySelector('#rem-nw-on').checked,
          nextWeekDayOfWeek: Number(body.querySelector('#rem-nw-day').value) || 7,
          nextWeekHour: nwTime.hour,
          nextWeekMinute: nwTime.minute,
          morningEnabled: body.querySelector('#rem-mg-on').checked,
          morningHour: mgTime.hour,
          morningMinute: mgTime.minute,
        });
        const anyRemOn = savedRem.beforeClassEnabled || savedRem.dayBeforeEnabled || savedRem.nextWeekEnabled || savedRem.morningEnabled;
        if (anyRemOn && info.isNative && !info.permissionGranted && native && typeof native.requestNotificationPermission === 'function') {
          native.requestNotificationPermission();
        }
        lastReminderSnapshotJson = '';
        syncReminderBridge(global.TempoStore.getState());
        showToast('Đã lưu cài đặt thông báo nhắc lịch.');
        openSettingsModal();
      });
      body.querySelectorAll('[data-rem-test]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          const kind = btn.getAttribute('data-rem-test');
          if (native && typeof native.sendTestReminder === 'function') {
            const ok = native.sendTestReminder(kind);
            if (!ok) {
              if (typeof native.requestNotificationPermission === 'function') {
                native.requestNotificationPermission();
              }
              showToast('Hãy cấp quyền Thông báo để nhận thử.', true);
            } else {
              showToast('Đã gửi thông báo thử lên hệ thống.');
            }
            return;
          }
          if (typeof Notification === 'undefined') {
            showToast('Trình duyệt này không hỗ trợ Notification API. Hãy dùng APK Android.', true);
            return;
          }
          const labels = {
            before_class: 'Sắp tới giờ học (thử)',
            day_before: 'Lịch ngày mai (thử)',
            next_week: 'Lịch tuần sau (thử)',
            morning: 'Lịch sáng hôm nay (thử)',
          };
          const fire = function () {
            new Notification(labels[kind] || 'Tempo', {
              body: 'Trên APK Android, thông báo này tự chạy offline đúng giờ kể cả khi đóng app.',
            });
            showToast('Đã gửi thông báo thử trên trình duyệt.');
          };
          if (Notification.permission === 'granted') {
            fire();
          } else {
            Notification.requestPermission().then(function (perm) {
              if (perm === 'granted') fire();
              else showToast('Bạn đã từ chối quyền thông báo trên trình duyệt.', true);
            });
          }
        });
      });
    });
  }

  function formatSyncTimestamp(iso) {
    if (!iso) return 'Chưa đồng bộ';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return 'Vừa xong';
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const mo = String(d.getMonth() + 1).padStart(2, '0');
    return hh + ':' + mm + ' ' + dd + '/' + mo;
  }

  function copyPlainText(text, onDone) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(text).then(function () {
        onDone(true);
      }).catch(function () {
        fallbackCopy(text, onDone);
      });
      return;
    }
    fallbackCopy(text, onDone);

    function fallbackCopy(val, cb) {
      try {
        const ta = document.createElement('textarea');
        ta.value = val;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(ta);
        cb(Boolean(ok));
      } catch (_) {
        cb(false);
      }
    }
  }

  function openFamilySyncModal() {
    const syncSvc = global.TempoFamilySync;
    if (!syncSvc) {
      showToast('Chưa tải mô-đun đồng bộ.', true);
      return;
    }
    const state = global.TempoStore.getState();
    const cfg = syncSvc.getConfig();
    const sum = syncSvc.getShareSummary(state);
    const hiddenTotal = sum.hiddenCourses + sum.hiddenEvents;

    let html = '';
    if (!cfg.enabled) {
      html =
        '<div class="fs-privacy-box">' +
        '<div class="fs-box-title">Đồng bộ 1 chiều — Tối giản &amp; An toàn (Luật 91/2025/QH15)</div>' +
        '<p class="card-sub" style="margin:0 0 8px">Khi bật, Tempo gửi <strong>chỉ lịch học và sự kiện không ẩn</strong> lên Cloudflare KV để App mẹ xem lại (chỉ đọc).</p>' +
        '<ul class="fs-bullet-list">' +
        '<li><strong>Có gửi:</strong> ' + sum.sharedCourses + ' môn học, ' + sum.sharedEvents + ' sự kiện (gồm ngày nghỉ riêng &amp; ghi chú từng buổi). Đang ẩn <strong>' + hiddenTotal + '</strong> mục.</li>' +
        '<li><strong>Không bao giờ gửi:</strong> ca làm việc, lương, ví tiền, dư nợ, chi tiêu, API key, tài khoản.</li>' +
        '<li><strong>Quyền kiểm soát:</strong> máy chủ tắt toàn bộ nhật ký/IP, tự xóa sau 180 ngày hoặc xóa ngay khi bạn bấm <em>Hủy liên kết</em>.</li>' +
        '</ul>' +
        '</div>' +
        '<button type="button" class="btn-primary" style="width:100%;margin-bottom:10px" id="fs-enable-btn">Bật đồng bộ &amp; Tạo mã QR cho mẹ</button>' +
        '<details class="fs-advanced">' +
        '<summary>Tùy chỉnh máy chủ (nâng cao)</summary>' +
        '<div class="field-group" style="margin:8px 0 0">' +
        '<label class="field-label" for="fs-endpoint-input">Địa chỉ Worker HTTPS</label>' +
        '<input id="fs-endpoint-input" class="field-input" type="url" value="' + escHtml(cfg.endpoint) + '" placeholder="https://tempo-family-sync....workers.dev" />' +
        '</div>' +
        '</details>';
    } else {
      const pairingCode = syncSvc.buildPairingCode(cfg);
      let qrMarkup = '';
      if (global.TempoQrSvg && pairingCode) {
        try {
          qrMarkup = global.TempoQrSvg.renderSvg(pairingCode, { margin: 4 });
        } catch (err) {
          qrMarkup = '<p class="card-sub" style="color:var(--semantic-danger)">Không tạo được QR: ' + escHtml(err.message) + '</p>';
        }
      }
      const statusPill = cfg.lastError
        ? '<span class="badge" style="color:var(--semantic-danger);background:var(--semantic-danger-soft)">Lỗi đồng bộ</span>'
        : (cfg.pendingSync
          ? '<span class="badge badge-amber">Chờ có mạng</span>'
          : '<span class="badge badge-emerald">v' + cfg.lastVersion + ' · ' + escHtml(formatSyncTimestamp(cfg.lastSyncedAt)) + '</span>');

      html =
        '<div class="fs-status-strip">' +
        '<div>' +
        '<div class="fs-status-title">Đang chia sẻ: ' + sum.sharedCourses + ' môn · ' + sum.sharedEvents + ' sự kiện</div>' +
        '<div class="card-sub">Đang ẩn với mẹ: ' + hiddenTotal + ' mục (cùng toàn bộ ca làm &amp; tài chính)</div>' +
        '</div>' +
        statusPill +
        '</div>' +
        (cfg.lastError
          ? '<p class="fs-err-line" role="alert">' + escHtml(cfg.lastError) + '</p>'
          : '') +
        '<div class="fs-qr-section">' +
        '<div id="fs-qr-box" class="qr-frame">' + qrMarkup + '</div>' +
        '<p class="card-sub" style="text-align:center;margin:8px 0 6px">Dùng App lịch học của mẹ quét mã QR này 1 lần để ghép nối (chỉ đọc).</p>' +
        '<div class="inline-input-row" style="margin-top:0">' +
        '<input id="fs-pairing-text" class="field-input fs-code-input tnum" type="text" readonly aria-label="Chuỗi ghép nối gia đình" value="' + escHtml(pairingCode) + '" />' +
        '<button type="button" class="btn-soft active" id="fs-copy-code">Sao chép mã</button>' +
        '</div>' +
        '</div>' +
        '<label class="fs-toggle-row" for="fs-auto-toggle">' +
        '<span>Tự động đồng bộ khi đổi lịch</span>' +
        '<input id="fs-auto-toggle" type="checkbox"' + (cfg.autoSync ? ' checked' : '') + ' />' +
        '</label>' +
        '<div class="btn-row-2" style="margin-bottom:8px">' +
        '<button type="button" class="btn-soft active" id="fs-sync-now">Đồng bộ ngay</button>' +
        '<button type="button" class="btn-soft" id="fs-rotate-btn">Đổi mã QR mới</button>' +
        '</div>' +
        '<button type="button" class="btn-soft danger" style="width:100%;margin-bottom:10px" id="fs-unlink-btn">Hủy liên kết &amp; Xóa trên đám mây</button>' +
        '<details class="fs-advanced">' +
        '<summary>Tùy chỉnh máy chủ (nâng cao)</summary>' +
        '<div class="field-group" style="margin:8px 0 0">' +
        '<label class="field-label" for="fs-endpoint-input">Địa chỉ Worker hiện tại</label>' +
        '<input id="fs-endpoint-input" class="field-input" type="url" readonly aria-label="Địa chỉ Worker hiện tại" value="' + escHtml(cfg.endpoint) + '" />' +
        '<p class="card-sub" style="margin:4px 0 0">Muốn đổi máy chủ, hãy hủy liên kết cũ rồi bật lại.</p>' +
        '</div>' +
        '</details>';
    }

    openModal('Đồng bộ lịch học cho mẹ', html, function (body) {
      const enableBtn = body.querySelector('#fs-enable-btn');
      if (enableBtn) {
        enableBtn.addEventListener('click', async function () {
          const epInput = body.querySelector('#fs-endpoint-input');
          const customEp = epInput ? epInput.value.trim() : '';
          enableBtn.disabled = true;
          enableBtn.textContent = 'Đang tạo kênh bảo mật...';
          try {
            await syncSvc.enableAndSync(global.TempoStore.getState(), customEp);
            showToast('Đã bật đồng bộ và tạo mã QR cho mẹ.');
            if (body.isConnected) openFamilySyncModal();
          } catch (err) {
            showToast(err && err.message ? err.message : 'Không thể bật đồng bộ.', true);
            if (body.isConnected) {
              enableBtn.disabled = false;
              enableBtn.textContent = 'Bật đồng bộ & Tạo mã QR cho mẹ';
            }
          }
        });
        return;
      }

      const codeInp = body.querySelector('#fs-pairing-text');
      if (codeInp) {
        codeInp.addEventListener('focus', function () { codeInp.select(); });
      }
      const copyBtn = body.querySelector('#fs-copy-code');
      if (copyBtn && codeInp) {
        copyBtn.addEventListener('click', function () {
          copyPlainText(codeInp.value, function (ok) {
            showToast(ok ? 'Đã sao chép mã ghép nối.' : 'Không sao chép được, hãy giữ chọn thủ công.', !ok);
          });
        });
      }
      const autoToggle = body.querySelector('#fs-auto-toggle');
      if (autoToggle) {
        autoToggle.addEventListener('change', function () {
          syncSvc.saveConfig({ autoSync: Boolean(autoToggle.checked) });
          showToast(autoToggle.checked ? 'Đã bật tự động đồng bộ.' : 'Đã tạm tắt tự động đồng bộ.');
        });
      }
      const syncNowBtn = body.querySelector('#fs-sync-now');
      if (syncNowBtn) {
        syncNowBtn.addEventListener('click', async function () {
          syncNowBtn.disabled = true;
          syncNowBtn.textContent = 'Đang đồng bộ...';
          try {
            const res = await syncSvc.syncNow(global.TempoStore.getState(), { force: true, rethrow: true });
            showToast('Đã đồng bộ lên đám mây (v' + (res.version || 1) + ').');
            if (body.isConnected) openFamilySyncModal();
          } catch (err) {
            showToast(err && err.message ? err.message : 'Đồng bộ thất bại.', true);
            if (body.isConnected) openFamilySyncModal();
          }
        });
      }
      const rotateBtn = body.querySelector('#fs-rotate-btn');
      if (rotateBtn) {
        rotateBtn.addEventListener('click', function () {
          openConfirmModal({
            title: 'Đổi mã QR mới',
            message: 'Mã QR cũ trên máy mẹ sẽ ngừng hoạt động ngay lập tức. Bạn cần cho mẹ quét lại mã QR mới để tiếp tục xem lịch.',
            confirmLabel: 'Tạo mã mới',
            onConfirm: async function () {
              try {
                await syncSvc.rotateReadToken(global.TempoStore.getState());
                showToast('Đã thu hồi mã cũ và tạo mã QR mới.');
              } catch (err) {
                showToast(err && err.message ? err.message : 'Không thể đổi mã QR.', true);
              }
              openFamilySyncModal();
            },
          });
        });
      }
      const unlinkBtn = body.querySelector('#fs-unlink-btn');
      if (unlinkBtn) {
        unlinkBtn.addEventListener('click', function () {
          openConfirmModal({
            title: 'Hủy liên kết & Xóa dữ liệu đám mây',
            message: 'Toàn bộ bản lịch học đã chia sẻ trên Cloudflare KV sẽ bị xóa ngay lập tức và App mẹ sẽ ngừng cập nhật.',
            confirmLabel: 'Xóa & Hủy liên kết',
            onConfirm: async function () {
              try {
                await syncSvc.unlinkAndDelete();
                showToast('Đã hủy liên kết và xóa sạch dữ liệu trên đám mây.');
                openSettingsModal();
              } catch (err) {
                showToast(err && err.message ? err.message : 'Không thể xóa trên đám mây.', true);
                openFamilySyncModal();
              }
            },
          });
        });
      }
    });
  }

  function openJsonModal() {
    openModal(
      'Nhập / Xuất dữ liệu Tempo',
      '<p class="card-sub" style="margin-bottom:12px">Dữ liệu được lưu cục bộ trên máy. Bạn có thể chọn tệp sao lưu JSON của bạn hoặc xuất bản sao lưu.</p>' +
      '<div class="btn-row-2" style="margin-bottom:12px">' +
      '<button type="button" class="btn-primary" id="btn-modal-pick-json">Chọn tệp JSON</button>' +
      '<button type="button" class="btn-soft" id="btn-modal-export-json">Tải bản sao lưu</button>' +
      '</div>',
      function (body) {
        body.querySelector('#btn-modal-pick-json').addEventListener('click', function () {
          closeModal();
          el('json-file-input').click();
        });
        body.querySelector('#btn-modal-export-json').addEventListener('click', function () {
          downloadBackupJson();
          closeModal();
        });
      }
    );
  }

  function downloadBackupJson() {
    const text = global.TempoStore.exportJsonText();
    const filename = 'tempo-backup-' + global.TempoStore.getState().today + '.json';
    if (global.TempoNative && typeof global.TempoNative.saveBackupJson === 'function') {
      global.TempoNative.saveBackupJson(filename, text);
      return;
    }
    const blob = new Blob([text], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('Đã xuất bản sao lưu JSON.');
  }

  function handleActionClick(e) {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.getAttribute('data-action');
    const state = global.TempoStore.getState();

    if (action === 'trigger-import') {
      el('json-file-input').click();
    } else if (action === 'export-json') {
      downloadBackupJson();
    } else if (action === 'load-demo') {
      global.TempoStore.loadDemoSample();
      uiState.selectedDate = null;
      showToast('Đã nạp dữ liệu mẫu ẩn danh.');
    } else if (action === 'week-prev' && uiState.lastEval) {
      const prevMon = addDaysYmd(uiState.lastEval.weekSchedule.weekMonday, -7);
      uiState.selectedDate = prevMon;
      global.TempoStore.setViewWeekMonday(prevMon);
    } else if (action === 'week-next' && uiState.lastEval) {
      const nextMon = addDaysYmd(uiState.lastEval.weekSchedule.weekMonday, 7);
      uiState.selectedDate = nextMon;
      global.TempoStore.setViewWeekMonday(nextMon);
    } else if (action === 'copy-prev-week') {
      try {
        global.TempoStore.copyPreviousWeekShifts(btn.getAttribute('data-monday'));
        showToast('Đã sao chép lịch làm từ tuần trước.');
      } catch (err) {
        showToast(err.message, true);
      }
    } else if (action === 'clear-week') {
      const mon = btn.getAttribute('data-monday');
      openConfirmModal({
        title: 'Xóa lịch làm tuần này',
        message: 'Toàn bộ ca đã xếp trong tuần này sẽ chuyển về trống.',
        confirmLabel: 'Giữ để xóa lịch',
        holdToDelete: true,
        onConfirm: function () {
          global.TempoStore.clearWeekShifts(mon);
          showToast('Đã xóa lịch làm tuần này.');
        },
      });
    } else if (action === 'week-today') {
      syncClockAndRefresh(false);
      const freshState = global.TempoStore.getState();
      uiState.selectedDate = freshState.today;
      global.TempoStore.setViewWeekMonday(null);
    } else if (action === 'cal-mode') {
      uiState.calendarMode = btn.getAttribute('data-mode') || 'live';
      renderActiveUiOnly(state);
    } else if (action === 'select-day') {
      uiState.selectedDate = btn.getAttribute('data-date');
      renderActiveUiOnly(state);
    } else if (action === 'set-sim-time') {
      const val = btn.getAttribute('data-val');
      uiState.simTimeMin = val === 'real' ? null : Number(val);
      renderActiveUiOnly(state);
    } else if (action === 'quick-pick-shift') {
      const dt = btn.getAttribute('data-date');
      const code = btn.getAttribute('data-code');
      global.TempoStore.setShiftForDate(dt, code);
      showToast('Đã đăng ký ca ' + code + ' ngày ' + global.TempoWalletUI.fmtDateVi(dt));
    } else if (action === 'open-shift-picker') {
      openShiftPickerModal(btn.getAttribute('data-date'));
    } else if (action === 'toggle-holiday-off') {
      global.TempoStore.togglePaydayHolidayOff(btn.getAttribute('data-payday'));
    } else if (action === 'open-payday-adj') {
      openPaydayAdjModal(btn.getAttribute('data-payday'));
    } else if (action === 'snap-suggested-save') {
      const wageIn = el('inline-wage-input');
      const saveIn = el('inline-save-vault-input');
      if (wageIn && saveIn && uiState.lastEval) {
        const split = global.TempoWalletUI.calcSuggestedSplit(Number(wageIn.value) || 0, state, uiState.lastEval);
        saveIn.value = String(split.suggestedSave);
        saveIn.dataset.manual = '0';
      }
    } else if (action === 'toggle-salary-form') {
      uiState.salaryFormOpen = !uiState.salaryFormOpen;
      const card = btn.closest('.glass-card');
      const panel = card ? card.querySelector('[data-collapsible="salary-form"]') : null;
      if (toggleCollapsibleDom({ trigger: btn, panel: panel, open: uiState.salaryFormOpen })) {
        btn.classList.toggle('active', !uiState.salaryFormOpen);
        const lblSpan = btn.querySelector('span');
        if (lblSpan) {
          lblSpan.textContent = uiState.salaryFormOpen
            ? (btn.getAttribute('data-open-label') || 'Thu gọn nhập lương Thứ 5')
            : (btn.getAttribute('data-closed-label') || 'Nhập lương Thứ 5');
        }
      } else {
        renderActiveUiOnly(state);
      }
    } else if (action === 'undo-payday-salary' || action === 'reopen-payday') {
      const pd = btn.getAttribute('data-payday');
      if (!pd) return;
      const tx = global.TempoStore.findPaydaySalaryTx(state, pd);
      const pdVi = global.TempoWalletUI.fmtDateVi(pd);
      let msgHtml = 'Mở lại trạng thái chưa nhận cho kỳ lương <strong>' + escHtml(pdVi) + '</strong>?';
      if (tx) {
        const saved = Math.min(tx.amount, Math.max(0, Number(tx.savedToVault) || 0));
        const kept = tx.amount - saved;
        const chLabel = tx.method === 'cash' ? 'Tiền mặt' : 'Ngân hàng';
        msgHtml =
          'Sẽ xóa giao dịch nhận lương <strong>' + escHtml(global.TempoWalletUI.fmtMoney(tx.amount)) + '</strong>' +
          ' và trừ ngược <strong>' + escHtml(global.TempoWalletUI.fmtMoney(saved)) + '</strong> khỏi Hũ Nợ,' +
          ' <strong>' + escHtml(global.TempoWalletUI.fmtMoney(kept)) + '</strong> khỏi Ví Tiêu Xài' +
          ' (kênh <strong>' + chLabel + '</strong>), đồng thời mở lại kỳ lương <strong>' + escHtml(pdVi) + '</strong>.';
      }
      openConfirmModal({
        title: 'Hoàn tác nhận lương kỳ ' + pdVi,
        messageHtml: msgHtml,
        confirmLabel: 'Hoàn tác kỳ lương',
        onConfirm: function () {
          try {
            global.TempoStore.undoPaydaySalary(pd);
            showToast('Đã hoàn tác nhận lương kỳ ' + pdVi + '.');
          } catch (err) {
            showToast(err.message, true);
          }
        },
      });
    } else if (action === 'toggle-mark-payday') {
      uiState.markPaydayOnReceive = !uiState.markPaydayOnReceive;
      renderActiveUiOnly(state);
    } else if (action === 'salary-method') {
      uiState.salaryMethod = btn.getAttribute('data-method') === 'cash' ? 'cash' : 'bank';
      renderActiveUiOnly(state);
    } else if (action === 'submit-inline-salary') {
      const wageIn = el('inline-wage-input');
      const saveIn = el('inline-save-vault-input');
      const runSalary = function () {
        try {
          global.TempoStore.receiveSalaryCustom({
            wage: Number(wageIn && wageIn.value) || 0,
            saveToVault: Number(saveIn && saveIn.value) || 0,
            method: uiState.salaryMethod === 'cash' ? 'cash' : 'bank',
            paydayDate: btn.getAttribute('data-payday'),
            markPaydayReceived: uiState.markPaydayOnReceive,
          });
          showToast('Đã nhận lương và cập nhật số dư.');
        } catch (err) {
          showToast(err.message, true);
          throw err;
        }
      };
      if (global.TempoLucian && typeof global.TempoLucian.playBtnDone === 'function') {
        global.TempoLucian.playBtnDone(btn, runSalary, {
          validate: function () { return (Number(wageIn && wageIn.value) || 0) >= 0; },
          onError: function (err) { if (err && err.message) showToast(err.message, true); },
        });
      } else {
        runSalary();
      }
    } else if (action === 'open-transfer') {
      openTransferModal();
    } else if (action === 'open-edit-wallets') {
      openEditWalletsModal();
    } else if (action === 'open-budget') {
      openBudgetModal();
    } else if (action === 'open-add-fund') {
      openFundModal(null);
    } else if (action === 'open-edit-fund' && uiState.lastEval) {
      const fid = btn.getAttribute('data-id');
      const f = (uiState.lastEval.walletSummary.specialBudgets.funds || []).find(function (x) { return x.id === fid; });
      if (f) openFundModal(f);
    } else if (action === 'delete-fund') {
      const fid = btn.getAttribute('data-id');
      const fObj = ((state.budgetConfig && state.budgetConfig.customFunds) || []).find(function (x) { return x.id === fid; });
      openConfirmModal({
        title: 'Xóa quỹ mục tiêu',
        messageHtml: 'Xóa quỹ <strong>' + escHtml(fObj ? fObj.name : 'đã chọn') + '</strong>?',
        confirmLabel: 'Xóa quỹ',
        onConfirm: function () {
          global.TempoStore.deleteCustomFund(fid);
          showToast('Đã xóa quỹ.');
        },
      });
    } else if (action === 'debt-filter') {
      uiState.debtFilter = btn.getAttribute('data-filter') || 'unpaid';
      renderActiveUiOnly(state);
    } else if (action === 'open-add-debt') {
      openAddDebtModal();
    } else if (action === 'toggle-debt-expand') {
      const did = btn.getAttribute('data-id');
      const nextOpen = !uiState.expandedDebtIds[did];
      uiState.expandedDebtIds[did] = nextOpen;
      const card = btn.closest('.debt-item-card');
      const panel = card ? card.querySelector('[data-collapsible="debt-detail"]') : null;
      if (!toggleCollapsibleDom({ trigger: btn, container: card, panel: panel, open: nextOpen, openClass: 'is-expanded' })) {
        renderActiveUiOnly(state);
      }
    } else if (action === 'toggle-vts-section') {
      const key = btn.getAttribute('data-key');
      const nextOpen = !uiState.expandedVtsGroups[key];
      uiState.expandedVtsGroups[key] = nextOpen;
      const card = btn.closest('.vts-sec-card');
      const panel = card ? card.querySelector('[data-collapsible="vts-section"]') : null;
      if (!toggleCollapsibleDom({ trigger: btn, container: card, panel: panel, open: nextOpen, openClass: 'is-open' })) {
        renderActiveUiOnly(state);
      }
    } else if (action === 'open-edit-debt') {
      openEditDebtModal(btn.getAttribute('data-id'));
    } else if (action === 'delete-debt') {
      const did = btn.getAttribute('data-id');
      const dObj = (state.debts || []).find(function (x) { return x.id === did; });
      const dMet = dObj ? global.TempoStore.getDebtMetrics(dObj) : { total: 0 };
      openConfirmModal({
        title: 'Xóa khoản nợ',
        messageHtml: 'Xóa <strong>' + escHtml(dObj ? dObj.title : 'khoản nợ') + '</strong> (' + escHtml(global.TempoWalletUI.fmtMoney(dMet.total)) + ')? Tiền đã trả (nếu có) sẽ tự hoàn lại ví.',
        confirmLabel: 'Giữ để xóa nợ',
        holdToDelete: true,
        onConfirm: function () {
          global.TempoStore.deleteDebtItem(did);
          showToast('Đã xóa khoản nợ.');
        },
      });
    } else if (action === 'open-pay-partial') {
      openPayPartialModal(btn.getAttribute('data-id'));
    } else if (action === 'open-pay-month') {
      openPayMonthModal(btn.getAttribute('data-ym'));
    } else if (action === 'open-add-sub-item') {
      openSubItemModal(btn.getAttribute('data-id'), null);
    } else if (action === 'open-edit-sub-item') {
      const did = btn.getAttribute('data-debt-id');
      const sid = btn.getAttribute('data-sub-id');
      const d = state.debts.find(function (x) { return x.id === did; });
      const sub = d && (d.subItems || []).find(function (s) { return s.id === sid; });
      if (sub) openSubItemModal(did, sub);
    } else if (action === 'delete-sub-item') {
      const did = btn.getAttribute('data-debt-id');
      const sid = btn.getAttribute('data-sub-id');
      const dObj = (state.debts || []).find(function (x) { return x.id === did; });
      const subObj = dObj && (dObj.subItems || []).find(function (s) { return s.id === sid; });
      openConfirmModal({
        title: 'Xóa món mua sắm',
        messageHtml: 'Xóa món <strong>' + escHtml(subObj ? subObj.title : 'đã chọn') + '</strong>' + (subObj ? ' (' + escHtml(global.TempoWalletUI.fmtMoney(subObj.amount)) + ')' : '') + '?',
        confirmLabel: 'Xóa món này',
        onConfirm: function () {
          global.TempoStore.deleteSubItem(did, sid);
          showToast('Đã xóa món mua sắm.');
        },
      });
    } else if (action === 'toggle-sub-item') {
      try {
        global.TempoStore.toggleSubItemPaid(btn.getAttribute('data-debt-id'), btn.getAttribute('data-sub-id'), 'vault');
      } catch (err) {
        showToast(err.message, true);
      }
    } else if (action === 'undo-debt-payment') {
      global.TempoStore.undoDebtPayment(btn.getAttribute('data-debt-id'), btn.getAttribute('data-pay-id'));
      showToast('Đã hoàn tác khoản thanh toán và trả tiền về ví.');
    } else if (action === 'toggle-debt-month') {
      const ym = btn.getAttribute('data-ym');
      if (ym) {
        const curOpen = btn.getAttribute('aria-expanded') === 'true';
        const nextOpen = !curOpen;
        uiState.debtMonthOpen[ym] = nextOpen;
        const group = btn.closest('.month-debt-group');
        const panel = group ? group.querySelector('[data-collapsible="debt-month"]') : null;
        if (!toggleCollapsibleDom({ trigger: btn, container: group, panel: panel, open: nextOpen, openClass: 'is-open' })) {
          renderActiveUiOnly(state);
        }
      }
    } else if (action === 'toggle-debt-summary') {
      uiState.debtSummaryTableOpen = !uiState.debtSummaryTableOpen;
      const card = btn.closest('.debt-summary-card');
      const panel = card ? card.querySelector('[data-collapsible="debt-summary"]') : null;
      if (!toggleCollapsibleDom({ trigger: btn, container: card, panel: panel, open: uiState.debtSummaryTableOpen, openClass: 'is-open' })) {
        renderActiveUiOnly(state);
      }
    } else if (action === 'toggle-forecast-months' || action === 'toggle-cashflow-chart') {
      const isMonths = action === 'toggle-forecast-months';
      const nextOpen = isMonths
        ? (uiState.forecastMonthsOpen = !uiState.forecastMonthsOpen)
        : (uiState.cashflowChartOpen = !uiState.cashflowChartOpen);
      const sec = btn.closest('.forecast-fold-section') || btn.closest(isMonths ? '.forecast-months-section' : '.forecast-chart-section');
      const panel = sec ? sec.querySelector('[data-collapsible="' + (isMonths ? 'forecast-months' : 'cashflow-chart') + '"]') : null;
      if (toggleCollapsibleDom({ trigger: btn, container: sec, panel: panel, open: nextOpen, openClass: 'is-open' })) {
        const lblSpan = btn.querySelector('.forecast-fold-label, .forecast-chart-label');
        if (lblSpan) {
          lblSpan.textContent = nextOpen
            ? (btn.getAttribute('data-open-label') || (isMonths ? 'Ẩn chi tiết các kỳ nợ' : 'Ẩn biểu đồ dòng tiền'))
            : (btn.getAttribute('data-closed-label') || (isMonths ? 'Chi tiết các kỳ nợ' : 'Xem biểu đồ dòng tiền'));
        }
      } else {
        renderActiveUiOnly(state);
      }
    } else if (action === 'open-finance-settings') {
      openFinanceSettingsModal();
    } else if (action === 'open-momo-loan-modal') {
      openMomoLoanModal();
    } else if (action === 'open-disburse-momo') {
      openDisburseModal({ kind: 'momo' });
    } else if (action === 'undo-momo-disbursed') {
      openDisburseModal({ kind: 'momo' });
    } else if (action === 'open-disburse-debt' || action === 'activate-planned-debt') {
      openDisburseModal({ kind: 'debt', debtId: btn.getAttribute('data-id') });
    } else if (action === 'toggle-debt') {
      try {
        global.TempoStore.toggleDebtPaid(btn.getAttribute('data-id'));
      } catch (err) {
        showToast(err.message, true);
      }
    } else if (action === 'toggle-momo-enabled') {
      global.TempoStore.updateMomoLoan({ enabled: !state.momoLoan.enabled });
    } else if (action === 'preset-momo') {
      global.TempoStore.updateMomoLoan({
        enabled: btn.getAttribute('data-enabled') === '1',
        principal: Number(btn.getAttribute('data-principal')) || 0,
        months: Number(btn.getAttribute('data-months')) || 0,
        monthlyPayment: Number(btn.getAttribute('data-pmt')) || 0,
      });
    } else if (action === 'save-momo-pmt') {
      const input = el('input-momo-pmt');
      const dateIn = el('input-momo-disburse-date');
      const patch = {};
      if (input) patch.monthlyPayment = Math.max(0, Number(input.value) || 0);
      if (dateIn && /^\d{4}-\d{2}-\d{2}$/.test(dateIn.value)) patch.disburseDate = dateIn.value;
      global.TempoStore.updateMomoLoan(patch);
      showToast('Đã lưu ' + global.TempoStore.getLoanPackageName(global.TempoStore.getState()) + '.');
    } else if (action === 'toggle-momo-disbursed') {
      openDisburseModal({ kind: 'momo' });
    } else if (action === 'toggle-momo-inst') {
      try {
        global.TempoStore.toggleMomoInstallment(Number(btn.getAttribute('data-k')));
      } catch (err) {
        showToast(err.message, true);
      }
    } else if (action === 'tx-type-filter') {
      uiState.txTypeFilter = btn.getAttribute('data-filter') || 'all';
      uiState.txDayLimit = 7;
      renderActiveUiOnly(state);
    } else if (action === 'tx-cat-filter') {
      uiState.txCatFilter = btn.getAttribute('data-cat') || 'all';
      uiState.txDayLimit = 7;
      renderActiveUiOnly(state);
    } else if (action === 'tx-toggle-filters') {
      uiState.txFiltersOpen = !uiState.txFiltersOpen;
      const card = btn.closest('.glass-card');
      const panel = card ? card.querySelector('[data-collapsible="tx-filters"]') : null;
      if (global.TempoLucian && typeof global.TempoLucian.syncPillIndicators === 'function') {
        setTimeout(function () { global.TempoLucian.syncPillIndicators(el('panel-ledger')); }, 60);
      }
      if (toggleCollapsibleDom({ trigger: btn, panel: panel, open: uiState.txFiltersOpen })) {
        const activeCnt = Number(btn.getAttribute('data-active-filters')) || 0;
        btn.classList.toggle('active', uiState.txFiltersOpen || activeCnt > 0);
      } else {
        renderActiveUiOnly(state);
      }
    } else if (action === 'tx-reset-filters') {
      uiState.txTypeFilter = 'all';
      uiState.txCatFilter = 'all';
      uiState.txDayLimit = 7;
      renderActiveUiOnly(state);
    } else if (action === 'tx-toggle-cats') {
      uiState.txCatsExpanded = !uiState.txCatsExpanded;
      renderActiveUiOnly(state);
    } else if (action === 'tx-toggle-day') {
      const dKey = btn.getAttribute('data-date');
      if (dKey) {
        const curExpanded = btn.getAttribute('aria-expanded') === 'true';
        const nextOpen = !curExpanded;
        uiState.ledgerDayOpen[dKey] = nextOpen;
        const group = btn.closest('.day-tx-group');
        const panel = group ? group.querySelector('[data-collapsible="tx-day"]') : null;
        if (!toggleCollapsibleDom({ trigger: btn, container: group, panel: panel, open: nextOpen, openClass: 'is-open' })) {
          renderActiveUiOnly(state);
        }
      }
    } else if (action === 'tx-show-more-days') {
      uiState.txDayLimit = (Number(uiState.txDayLimit) || 7) + 10;
      renderActiveUiOnly(state);
    } else if (action === 'tx-clear-search') {
      uiState.txSearch = '';
      renderActiveUiOnly(state);
    } else if (action === 'tx-month-prev') {
      uiState.txMonth = shiftYm(uiState.txMonth || state.today.slice(0, 7), -1);
      uiState.txDayLimit = 7;
      renderActiveUiOnly(state);
    } else if (action === 'tx-month-next') {
      uiState.txMonth = shiftYm(uiState.txMonth || state.today.slice(0, 7), 1);
      uiState.txDayLimit = 7;
      renderActiveUiOnly(state);
    } else if (action === 'tx-month-today') {
      syncClockAndRefresh(false);
      uiState.txMonth = global.TempoStore.getState().today.slice(0, 7);
      uiState.txDayLimit = 7;
      renderActiveUiOnly(global.TempoStore.getState());
    } else if (action === 'open-quick-tx') {
      openQuickTxModal(null);
    } else if (action === 'open-receipt-scan') {
      openReceiptSourcePicker();
    } else if (action === 'view-receipt') {
      openReceiptViewerModal(btn.getAttribute('data-receipt-id'), btn.getAttribute('data-note'));
    } else if (action === 'open-edit-tx') {
      const txObj = (state.transactions || []).find(function (t) { return t.id === btn.getAttribute('data-id'); });
      if (txObj) openQuickTxModal(txObj);
    } else if (action === 'open-add-category') {
      openAddCategoryModal();
    } else if (action === 'delete-tx') {
      const txId = btn.getAttribute('data-id');
      const txObj = (state.transactions || []).find(function (t) { return t.id === txId; });
      const txRow = btn.closest('.clean-row');
      if (txRow && global.TempoLucian && typeof global.TempoLucian.triggerRowUndo === 'function') {
        global.TempoLucian.triggerRowUndo({
          row: txRow,
          label: 'Đã xóa: ' + (txObj ? txObj.note : 'giao dịch'),
          onCommit: function () {
            try {
              global.TempoStore.deleteTransaction(txId);
              showToast('Đã xóa giao dịch và hoàn tác ví/nợ.');
            } catch (err) {
              if (txRow && txRow.isConnected) {
                txRow.classList.add('is-back');
                txRow.classList.remove('is-gone');
                setTimeout(function () {
                  if (txRow) txRow.classList.remove('is-back');
                }, 460);
              } else {
                renderActiveUiOnly(global.TempoStore.getState());
              }
              showToast(err.message, true);
            }
          },
          onUndo: function () {
            showToast('Đã hoàn tác xóa giao dịch.', 'info');
          },
        });
      } else {
        openConfirmModal({
          title: 'Xóa giao dịch',
          messageHtml: 'Xóa giao dịch <strong>' + escHtml(txObj ? txObj.note : 'đã chọn') + '</strong>' + (txObj ? ' (' + escHtml(global.TempoWalletUI.fmtMoney(txObj.amount)) + ')' : '') + '? Số dư ví và dư nợ liên quan sẽ tự hoàn tác.',
          confirmLabel: 'Giữ để xóa',
          holdToDelete: true,
          onConfirm: function () {
            global.TempoStore.deleteTransaction(txId);
            showToast('Đã xóa giao dịch và hoàn tác ví/nợ.');
          },
        });
      }
    } else if (action === 'tx-toggle-select') {
      uiState.txSelectMode = !uiState.txSelectMode;
      uiState.txSelectedIds = {};
      renderActiveUiOnly(state);
    } else if (action === 'tx-toggle-item') {
      const txId = btn.getAttribute('data-id');
      uiState.txSelectedIds[txId] = !uiState.txSelectedIds[txId];
      renderActiveUiOnly(state);
    } else if (action === 'tx-select-all') {
      const nodes = document.querySelectorAll('#panel-ledger [data-action="tx-toggle-item"]');
      const ids = [];
      nodes.forEach(function (n) {
        const id = n.getAttribute('data-id');
        if (id) ids.push(id);
      });
      const allSel = ids.length > 0 && ids.every(function (id) { return !!uiState.txSelectedIds[id]; });
      if (allSel) {
        uiState.txSelectedIds = {};
      } else {
        const nextMap = {};
        ids.forEach(function (id) { nextMap[id] = true; });
        uiState.txSelectedIds = nextMap;
      }
      renderActiveUiOnly(state);
    } else if (action === 'tx-bulk-delete') {
      const ids = Object.keys(uiState.txSelectedIds || {}).filter(function (id) { return !!uiState.txSelectedIds[id]; });
      if (ids.length === 0) return;
      openConfirmModal({
        title: 'Xóa nhiều giao dịch',
        messageHtml: 'Xóa và hoàn tác ví/nợ cho <strong>' + escHtml(ids.length) + '</strong> giao dịch đã chọn?',
        confirmLabel: 'Giữ để xóa ' + ids.length + ' mục',
        holdToDelete: true,
        onConfirm: function () {
          global.TempoStore.deleteTransactionsBulk(ids);
          uiState.txSelectMode = false;
          uiState.txSelectedIds = {};
          showToast('Đã xóa ' + ids.length + ' giao dịch và hoàn tác ví/nợ.');
        },
      });
    } else if (action === 'save-today') {
      const inp = el('input-sim-today');
      if (inp) {
        try {
          uiState.selectedDate = inp.value;
          uiState.txDate = null;
          uiState.txDateManual = false;
          uiState.txTime = null;
          uiState.txTimeManual = false;
          uiState.txMonth = inp.value.slice(0, 7);
          uiState.txDebtDueDate = null;
          global.TempoStore.setToday(inp.value);
          showToast('Đã đặt ngày mô phỏng.');
        } catch (err) {
          showToast(err.message, true);
        }
      }
    } else if (action === 'enable-realtime') {
      uiState.selectedDate = null;
      uiState.txDate = null;
      uiState.txDateManual = false;
      uiState.txTime = null;
      uiState.txTimeManual = false;
      uiState.txMonth = null;
      uiState.txDebtDueDate = null;
      global.TempoStore.enableRealTime();
      showToast('Đã đồng bộ về thời gian thực.');
    } else if (action === 'open-importer') {
      global.TempoImporterUI.openImporterModal(openModal, closeModal, showToast);
    } else if (action === 'open-ocr-importer') {
      global.TempoImporterUI.openImporterModal(openModal, closeModal, showToast, 'ocr');
    } else if (action === 'open-shift-manager') {
      global.TempoImporterUI.openImporterModal(openModal, closeModal, showToast, 'shifts', { openAddShift: btn.getAttribute('data-open-add') === '1' });
    } else if (action === 'toggle-cal-shifts') {
      uiState.calShiftsCollapsed = !uiState.calShiftsCollapsed;
      if (global.TempoStore.setCalendarShiftsCollapsed) {
        global.TempoStore.setCalendarShiftsCollapsed(uiState.calShiftsCollapsed);
      }
      const calRoot = el('panel-calendar');
      const gridCard = calRoot ? calRoot.querySelector('.week-grid-card') : null;
      const miniActions = calRoot ? calRoot.querySelector('.week-mini-actions') : null;
      if (gridCard) {
        gridCard.classList.toggle('is-shifts-collapsed', uiState.calShiftsCollapsed);
        const subEl = gridCard.querySelector('.grid-card-sub');
        if (subEl) {
          subEl.textContent = uiState.calShiftsCollapsed
            ? 'Đang thu gọn lịch làm · Chạm ô trống để thêm lịch'
            : 'Chạm ô trống thêm lịch · Chạm khối để sửa';
        }
        gridCard.querySelectorAll('[data-action="toggle-cal-shifts"]').forEach(function (tBtn) {
          tBtn.setAttribute('aria-expanded', uiState.calShiftsCollapsed ? 'false' : 'true');
          if (tBtn.classList.contains('grid-shift-toggle-pill')) {
            tBtn.classList.toggle('active', !uiState.calShiftsCollapsed);
            tBtn.classList.toggle('is-collapsed', uiState.calShiftsCollapsed);
            tBtn.textContent = uiState.calShiftsCollapsed ? 'Hiện lại lịch làm' : 'Ẩn lịch làm';
          }
        });
        gridCard.querySelectorAll('.grid-shift').forEach(function (sBtn) {
          if (uiState.calShiftsCollapsed) {
            sBtn.setAttribute('tabindex', '-1');
            sBtn.setAttribute('aria-hidden', 'true');
          } else {
            sBtn.removeAttribute('tabindex');
            sBtn.removeAttribute('aria-hidden');
          }
        });
        const nightPanel = gridCard.querySelector('[data-collapsible="cal-night-strip"]');
        if (nightPanel) {
          toggleCollapsibleDom({ trigger: btn, panel: nightPanel, open: !uiState.calShiftsCollapsed });
        }
        if (miniActions) {
          miniActions.classList.toggle('is-shifts-collapsed', uiState.calShiftsCollapsed);
        }
      } else {
        renderActiveUiOnly(state);
      }
    } else if (action === 'grid-slot-tap') {
      const targetDate = btn.getAttribute('data-date') || uiState.selectedDate || state.today;
      const rect = btn.getBoundingClientRect ? btn.getBoundingClientRect() : { top: 0, height: 300 };
      const relY = typeof e.clientY === 'number' ? (e.clientY - rect.top) : 0;
      const startMin = global.TempoCalendarUI && typeof global.TempoCalendarUI.gridYToMinutes === 'function'
        ? global.TempoCalendarUI.gridYToMinutes(relY, rect.height)
        : 540;
      const endMin = Math.min(1440, startMin + 60);
      openAddScheduleModal({
        date: targetDate,
        startMin: startMin,
        endMin: endMin,
        mode: 'time',
      });
    } else if (action === 'open-add-schedule' || action === 'open-add-event') {
      openAddScheduleModal({
        date: btn.getAttribute('data-date') || uiState.selectedDate || state.today,
        mode: btn.getAttribute('data-mode') || (action === 'open-add-event' ? 'time' : 'period'),
      });
    } else if (action === 'open-edit-course') {
      openAddScheduleModal({
        courseId: btn.getAttribute('data-id'),
        date: btn.getAttribute('data-date') || uiState.selectedDate || state.today,
      });
    } else if (action === 'open-edit-event') {
      openCustomEventModal(btn.getAttribute('data-id'), btn.getAttribute('data-date') || uiState.selectedDate || state.today);
    } else if (action === 'toggle-skip-course') {
      const targetDate = btn.getAttribute('data-date') || uiState.selectedDate || state.today;
      try {
        const res = global.TempoStore.toggleCourseExcludedDate(btn.getAttribute('data-id'), targetDate);
        showToast(res.excluded ? 'Đã đánh dấu nghỉ buổi ' + global.TempoWalletUI.fmtDateVi(targetDate) + '.' : 'Đã khôi phục buổi ' + global.TempoWalletUI.fmtDateVi(targetDate) + '.');
      } catch (err) {
        showToast(err.message, true);
      }
    } else if (action === 'toggle-skip-event') {
      const targetDate = btn.getAttribute('data-date') || uiState.selectedDate || state.today;
      try {
        const res = global.TempoStore.toggleEventExcludedDate(btn.getAttribute('data-id'), targetDate);
        showToast(res.excluded ? 'Đã đánh dấu bỏ ngày ' + global.TempoWalletUI.fmtDateVi(targetDate) + '.' : 'Đã khôi phục ngày ' + global.TempoWalletUI.fmtDateVi(targetDate) + '.');
      } catch (err) {
        showToast(err.message, true);
      }
    } else if (action === 'open-session-note') {
      openSessionNoteModal(
        btn.getAttribute('data-kind') || 'course',
        btn.getAttribute('data-id'),
        btn.getAttribute('data-date') || uiState.selectedDate || state.today
      );
    } else if (action === 'check-ota') {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        showToast('Đang ngoại tuyến — không thể kiểm tra bản cập nhật OTA.', true);
        return;
      }
      if (global.TempoNative && typeof global.TempoNative.checkUpdate === 'function') {
        uiState.otaStatus.message = 'Đang kiểm tra bản mới trên GitHub Releases...';
        renderAll(state);
        global.TempoNative.checkUpdate();
      } else {
        showToast('OTA tự cài đặt hoạt động khi mở bằng file Tempo.apk trên Android.');
      }
    } else if (action === 'install-ota') {
      if (global.TempoNative && typeof global.TempoNative.downloadAndInstall === 'function') {
        global.TempoNative.downloadAndInstall();
      }
    } else if (action === 'reset-data') {
      openConfirmModal({
        title: 'Xóa toàn bộ dữ liệu về trống',
        message: 'Thao tác này sẽ xóa toàn bộ ví, dư nợ, lịch học, ca làm và giao dịch hiện có trên trình duyệt. Hãy chắc chắn bạn đã xuất sao lưu JSON trước.',
        confirmLabel: 'Xóa về trống',
        onConfirm: function () {
          uiState.selectedDate = null;
          uiState.txSelectMode = false;
          uiState.txSelectedIds = {};
          global.TempoStore.resetToEmpty();
          showToast('Đã đặt lại dữ liệu trống.');
        },
      });
    }
  }

  function registerOfflineServiceWorker() {
    if (
      typeof navigator !== 'undefined' &&
      'serviceWorker' in navigator &&
      typeof window !== 'undefined' &&
      window.location &&
      (window.location.protocol === 'https:' ||
        window.location.hostname === 'localhost' ||
        window.location.hostname === '127.0.0.1') &&
      !(global.TempoNative && typeof global.TempoNative.getVersionJson === 'function')
    ) {
      let hadController = Boolean(navigator.serviceWorker.controller);
      if (typeof navigator.serviceWorker.addEventListener === 'function') {
        navigator.serviceWorker.addEventListener('controllerchange', function () {
          if (!hadController) {
            hadController = true;
            return;
          }
          global.TempoWasm.init().then(function (res) {
            if (res && res.ok) renderAll(global.TempoStore.getState());
          }).catch(function () {});
        });
      }
      navigator.serviceWorker.register('./sw.js').catch(function () {});
    }
  }

  async function boot() {
    initTheme();
    if (global.TempoStore && typeof global.TempoStore.getCalendarShiftsCollapsed === 'function') {
      uiState.calShiftsCollapsed = global.TempoStore.getCalendarShiftsCollapsed();
    }
    registerOfflineServiceWorker();

    document.querySelectorAll('.nav-pill').forEach(function (btn) {
      btn.addEventListener('click', function () {
        switchTab(btn.getAttribute('data-tab'));
      });
    });

    el('btn-theme-toggle').addEventListener('click', function () {
      const cur = document.documentElement.getAttribute('data-theme');
      applyTheme(cur === 'dark' ? 'light' : 'dark');
    });
    if (global.TempoLucian) {
      if (typeof global.TempoLucian.syncNotchTab === 'function') global.TempoLucian.syncNotchTab();
      window.addEventListener('resize', function () {
        global.TempoLucian.syncNotchTab();
        global.TempoLucian.syncPillIndicators(el('panel-' + (uiState.activeTab || 'calendar')));
      });
    }

    el('btn-header-import').addEventListener('click', openJsonModal);
    const settingsBtn = el('btn-header-settings');
    if (settingsBtn) {
      settingsBtn.addEventListener('click', openSettingsModal);
    }
    const fabRoot = el('fab-gooey-root');
    if (fabRoot && global.TempoLucian && typeof global.TempoLucian.bindGooeyFab === 'function') {
      global.TempoLucian.bindGooeyFab(fabRoot, function (fabAct) {
        const curState = global.TempoStore.getState();
        if (fabAct === 'quick-tx') openQuickTxModal(null);
        else if (fabAct === 'receipt-scan') openReceiptSourcePicker();
        else if (fabAct === 'add-debt') openAddDebtModal();
        else if (fabAct === 'pick-shift') openQuickScheduleActionSheet(uiState.selectedDate || curState.today);
      });
    } else {
      const fabBtn = el('btn-quick-add-tx');
      if (fabBtn) {
        fabBtn.addEventListener('click', function () { openQuickTxModal(null); });
      }
    }
    el('modal-close-btn').addEventListener('click', closeModal);
    el('modal-backdrop').addEventListener('click', function (e) {
      if (e.target === el('modal-backdrop')) closeModal();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !el('modal-backdrop').hidden) closeModal();
    });

    bindStoreClick(el('main-scroll'), handleActionClick);
    el('main-scroll').addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const row = e.target && e.target.closest('[data-action="tx-toggle-item"], [data-action="toggle-debt-expand"]');
      if (row) {
        e.preventDefault();
        row.click();
      }
    });
    let txSearchDebounceTimer = null;
    el('main-scroll').addEventListener('input', function (e) {
      if (e.target && e.target.id === 'tx-search-input') {
        const pos = e.target.selectionStart || 0;
        uiState.txSearch = e.target.value;
        if (txSearchDebounceTimer) clearTimeout(txSearchDebounceTimer);
        txSearchDebounceTimer = setTimeout(function () {
          txSearchDebounceTimer = null;
          const active = document.activeElement;
          const keepFocus = active && (active.id === 'tx-search-input' || (active.closest && active.closest('#panel-ledger')));
          renderActiveUiOnly(global.TempoStore.getState());
          if (keepFocus) {
            const reFocus = el('tx-search-input');
            if (reFocus) {
              reFocus.focus();
              try { reFocus.setSelectionRange(pos, pos); } catch (_) {}
            }
          }
        }, 120);
      }
    });

    el('json-file-input').addEventListener('change', function (e) {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = function () {
        try {
          uiState.selectedDate = null;
          uiState.txDate = null;
          uiState.txDateManual = false;
          uiState.txTime = null;
          uiState.txTimeManual = false;
          uiState.txMonth = null;
          uiState.txDebtDueDate = null;
          global.TempoStore.importJsonText(String(reader.result || ''));
          showToast('Đã nhập dữ liệu thành công từ ' + file.name);
        } catch (err) {
          showToast(err.message, true);
        }
      };
      reader.readAsText(file, 'utf-8');
      e.target.value = '';
    });

    function bindReceiptFileInput(inputId) {
      const inp = el(inputId);
      if (!inp) return;
      inp.addEventListener('change', function (e) {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = async function () {
          const rawUrl = String(reader.result || '');
          let comp = { dataUrl: rawUrl, width: 0, height: 0 };
          if (global.TempoReceiptScanner && typeof global.TempoReceiptScanner.compressImageSrc === 'function') {
            try {
              comp = await global.TempoReceiptScanner.compressImageSrc(rawUrl, 512);
            } catch (_) {}
          }
          handleCapturedItemImage({
            dataUrl: comp.dataUrl,
            originalDataUrl: comp.dataUrl,
            removedBg: false,
            width: comp.width,
            height: comp.height,
            note: 'Đã gắn ảnh món đồ (tự xóa nền khả dụng trên app Android).',
          });
        };
        reader.readAsDataURL(file);
        e.target.value = '';
      });
    }
    bindReceiptFileInput('receipt-camera-input');
    bindReceiptFileInput('receipt-gallery-input');

    const pill = el('wasm-status-pill');
    const pillText = el('wasm-status-text');
    const initRes = await global.TempoWasm.init('assets/tempo-core.wasm');
    if (initRes.ok) {
      if (pill) pill.classList.add('ready');
      if (pillText) pillText.textContent = 'Sẵn sàng';
    } else {
      if (pill) pill.classList.add('error');
      if (pillText) pillText.textContent = 'Lỗi';
      showToast(initRes.error, true);
      return;
    }

    global.addEventListener('tempo-update-status', function (ev) {
      const d = ev.detail || {};
      const prevState = uiState.otaStatus ? uiState.otaStatus.state : 'idle';
      uiState.otaStatus = Object.assign({}, uiState.otaStatus, d);
      refreshSettingsOtaBox();
      if (d.state === 'available' && d.remoteVersionName && prevState !== 'available' && prevState !== 'downloading') {
        showToast('Có bản cập nhật mới Tempo v' + d.remoteVersionName + '!');
      } else if (d.state === 'latest' && d.message) {
        showToast(d.message);
      } else if (d.state === 'error' && d.message) {
        showToast(d.message, true);
      }
    });

    global.addEventListener('tempo-tlu-courses', function (ev) {
      try {
        const raw = ev.detail && ev.detail.raw ? ev.detail.raw : '';
        const parsed = global.TempoImporterUI.parseCoursesAny(raw, global.TempoStore.getState().bellSchedule);
        global.TempoImporterUI.openPreviewCoursesModal(parsed, openModal, closeModal, showToast);
      } catch (err) {
        showToast('Quét lịch trường thất bại: ' + err.message, true);
      }
    });

    global.addEventListener('tempo-receipt-image', function (ev) {
      const d = ev.detail || {};
      if (!d.ok || !d.dataUrl) {
        if (d.error) showToast(d.error, true);
        return;
      }
      handleCapturedItemImage(d);
    });

    global.addEventListener('tempo-item-cutout', function (ev) {
      const d = ev.detail || {};
      const handler = pendingCutoutHandler;
      pendingCutoutHandler = null;
      if (typeof handler === 'function') handler(d);
    });

    if (global.TempoNative && typeof global.TempoNative.getVersionJson === 'function') {
      try {
        const vInfo = JSON.parse(global.TempoNative.getVersionJson());
        uiState.otaStatus.versionName = vInfo.versionName || '1.0.0';
        uiState.otaStatus.versionCode = vInfo.versionCode || 1;
      } catch (_) {}
      setTimeout(function () {
        if (typeof global.TempoNative.checkUpdateSilent === 'function') {
          global.TempoNative.checkUpdateSilent();
        }
      }, 2000);
    }

    global.TempoStore.load();
    drainPendingWidgetActions();
    global.TempoStore.subscribe(renderAll);
    if (global.TempoFamilySync) {
      global.TempoStore.subscribe(function (st) {
        global.TempoFamilySync.scheduleAutoSync(st);
      });
      global.addEventListener('online', function () {
        global.TempoFamilySync.retryPendingIfNeeded(global.TempoStore.getState());
      });
    }
    uiState.lastClockHm = global.TempoStore.nowTimeHm();
    uiState.lastClockDate = global.TempoStore.todayYmd();
    renderAll(global.TempoStore.getState());

    global.addEventListener('tempo-sync-widget-queue', drainPendingWidgetActions);
    global.addEventListener('tempo-notify-permission', function (ev) {
      const granted = !!(ev.detail && ev.detail.granted);
      showToast(granted ? 'Đã bật quyền Thông báo hệ thống.' : 'Chưa cấp quyền Thông báo — app sẽ không nhắc nền được.', !granted);
      const modalTitle = el('modal-title');
      const backdrop = el('modal-backdrop');
      if (backdrop && !backdrop.hidden && modalTitle && modalTitle.textContent === 'Thông báo nhắc lịch') {
        openReminderSettingsModal();
      }
    });
    global.addEventListener('tempo-native-action', function (ev) {
      if (!ev.detail || ev.detail.action !== 'receipt_capture') return;
      switchTab('ledger');
      if (global.TempoNative && typeof global.TempoNative.captureReceiptPhoto === 'function') {
        startReceiptCapture('camera');
      } else {
        openReceiptSourcePicker();
      }
    });

    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) {
        drainPendingWidgetActions();
        syncClockAndRefresh(true);
        if (global.TempoFamilySync) {
          global.TempoFamilySync.retryPendingIfNeeded(global.TempoStore.getState());
        }
      }
    });
    global.addEventListener('focus', function () {
      drainPendingWidgetActions();
      syncClockAndRefresh(true);
    });

    setInterval(function () {
      if (typeof document !== 'undefined' && document.hidden) return;
      syncClockAndRefresh(false);
    }, 10000);
    if (global.TempoNative && typeof global.TempoNative.onWebAppReady === 'function') {
      global.TempoNative.onWebAppReady();
    }
  }

  document.addEventListener('DOMContentLoaded', boot);
})(typeof window !== 'undefined' ? window : globalThis);
