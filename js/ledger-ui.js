(function (global) {
  'use strict';

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function fmtMoney(n) {
    return Math.round(Number(n) || 0).toLocaleString('vi-VN') + 'đ';
  }

  function fmtMoneyNativeHtml(n) {
    return Math.round(Number(n) || 0).toLocaleString('vi-VN') + '<span class="hero-unit">đ</span>';
  }

  function fmtShortMoney(n) {
    const val = Math.round(Number(n) || 0);
    const abs = Math.abs(val);
    const sign = val < 0 ? '-' : '';
    if (abs >= 1000000) {
      return sign + (abs / 1000000).toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1') + 'tr';
    }
    if (abs >= 1000) {
      return sign + Math.round(abs / 1000) + 'k';
    }
    return val + 'đ';
  }

  function fmtDateVi(ymd) {
    if (!ymd) return '—';
    const p = String(ymd).split('-');
    return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : ymd;
  }

  const ICONS = {
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
    edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>',
    filter: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/></svg>',
    chevLeft: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>',
    chevRight: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>',
    chevronDown: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
    camera: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>',
    image: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>',
  };

  function getAllCategories(state) {
    const base = global.TempoStore.defaultExpenseCategories();
    const custom = Array.isArray(state.customCategories) ? state.customCategories : [];
    return base.concat(custom);
  }

  function categoryInfo(catId, state) {
    const all = getAllCategories(state);
    return all.find(function (c) { return c.id === catId; }) || { id: 'other', name: 'Khác', color: '#64748b' };
  }

  function bucketDisplayName(bucket, funds, state) {
    if (!bucket) return 'Khác';
    const labels = global.TempoStore && global.TempoStore.getWalletLabels ? global.TempoStore.getWalletLabels(state) : { spendable: 'Ví Tiêu Xài', vault: 'Hũ Nợ' };
    if (bucket === 'living') return 'Sinh hoạt tuần';
    if (bucket === 'extra') return 'Phát sinh';
    if (bucket === 'wage') return 'Lương';
    if (bucket === 'bonus') return 'Thưởng / Phụ cấp';
    if (bucket === 'other_income') return 'Thu nhập khác';
    if (bucket === 'loan') return 'Giải ngân vay';
    if (bucket === 'to_vault') return 'Sang ' + labels.vault;
    if (bucket === 'to_spendable') return 'Về ' + labels.spendable;
    if (bucket === 'bank_to_cash') return 'Rút tiền mặt';
    if (bucket === 'cash_to_bank') return 'Nạp Ngân hàng';
    if (bucket.indexOf('fund:') === 0) {
      const fid = bucket.slice(5);
      const found = (funds || []).find(function (f) { return f.id === fid; });
      return found ? found.name : 'Quỹ mục tiêu';
    }
    const foundDirect = (funds || []).find(function (f) { return f.id === bucket; });
    if (foundDirect) return foundDirect.name;
    if (bucket === 'noel') return 'Quỹ Noel';
    if (bucket === 'tet_mom') return 'Quỹ Tết & Gửi mẹ';
    if (global.TempoStore && global.TempoStore.getDebtSourceLabel) {
      const known = global.TempoStore.getDebtSources(state).some(function (s) { return s.id === bucket; });
      if (known) return global.TempoStore.getDebtSourceLabel(bucket, state);
    }
    return bucket;
  }

  function paySourceLabel(tx, state) {
    const labels = global.TempoStore && global.TempoStore.getWalletLabels ? global.TempoStore.getWalletLabels(state) : { spendable: 'Ví Tiêu Xài', vault: 'Hũ Nợ' };
    if (tx.kind === 'vault_transfer') {
      if (tx.bucket === 'bank_to_cash') return 'Bank -> Tiền mặt';
      if (tx.bucket === 'cash_to_bank') return 'Tiền mặt -> Bank';
      return tx.bucket === 'to_vault' ? (labels.spendable + ' -> ' + labels.vault) : (labels.vault + ' -> ' + labels.spendable);
    }
    const src = tx.paymentSource || tx.walletTarget;
    if (src && src !== 'vault' && src !== 'spendable' && src !== 'split') {
      if (global.TempoStore && global.TempoStore.getDebtSourceLabel) {
        return global.TempoStore.getDebtSourceLabel(src, state);
      }
    }
    if (src === 'split') {
      const mName = tx.method === 'cash' ? 'Tiền mặt' : 'Ngân hàng';
      return 'Chia 2 ngăn · ' + mName;
    }
    const walletName = src === 'vault' ? labels.vault : labels.spendable;
    if (tx.kind === 'expense' || tx.kind === 'income' || tx.kind === 'debt_payment') {
      const methodName = tx.method === 'cash' ? 'Tiền mặt' : 'Ngân hàng';
      return walletName + ' · ' + methodName;
    }
    return walletName;
  }

  function txTypeInfo(tx) {
    if (tx.kind === 'income') {
      return { code: 'income', label: 'Thu nhập', badgeClass: 'badge-emerald', sign: '+', amountClass: 'text-emerald' };
    }
    if (tx.kind === 'debt_payment') {
      return { code: 'debt_payment', label: 'Trả nợ', badgeClass: 'badge-amber', sign: '-', amountClass: 'text-amber' };
    }
    if (tx.kind === 'vault_transfer') {
      return { code: 'vault_transfer', label: 'Chuyển ví', badgeClass: 'badge-cobalt', sign: '', amountClass: 'text-cobalt' };
    }
    if (tx.kind === 'debt_record') {
      if (tx.debtSubtype === 'postpaid') {
        return { code: 'postpaid', label: 'Trả sau', badgeClass: 'badge-amber', sign: '-', amountClass: 'text-amber' };
      }
      return { code: 'installment', label: 'Trả góp', badgeClass: 'badge-cobalt', sign: '-', amountClass: 'text-cobalt' };
    }
    if (tx.paymentSource === 'momo_vts' || tx.paymentSource === 'spaylater') {
      return { code: 'postpaid', label: 'Trả sau', badgeClass: 'badge-amber', sign: '-', amountClass: 'text-amber' };
    }
    return { code: 'expense', label: 'Chi tiêu', badgeClass: 'badge-red', sign: '-', amountClass: 'text-red' };
  }

  function renderLedgerTab(container, state, evalRes, uiState) {
    const funds = evalRes.walletSummary.specialBudgets.funds || [];
    const living = evalRes.walletSummary.thisWeekLiving;
    const allCats = getAllCategories(state);

    const activeMonth = uiState.txMonth || String(state.today || global.TempoStore.todayYmd()).slice(0, 7);
    const monthParts = activeMonth.split('-');
    const monthLabel = monthParts.length === 2 ? ('Tháng ' + monthParts[1] + '/' + monthParts[0]) : activeMonth;

    const typeFilter = uiState.txTypeFilter || 'all';
    const catFilter = uiState.txCatFilter || 'all';
    const searchQuery = String(uiState.txSearch || '').trim().toLowerCase();
    const showAllCats = Boolean(uiState.txCatsExpanded);
    const filtersOpen = Boolean(uiState.txFiltersOpen);
    const dayOpenMap = uiState.ledgerDayOpen || {};
    const dayLimit = Math.max(3, Number(uiState.txDayLimit) || 7);

    const txs = Array.isArray(state.transactions) ? state.transactions : [];

    // Thống kê Hôm nay & Tháng đang chọn
    let todaySpend = 0;
    let monthCashExpense = 0;
    let monthCreditSpend = 0;
    let monthIncome = 0;
    const catTotals = {};

    txs.forEach(function (t) {
      const tInfo = txTypeInfo(t);
      const isCredit = tInfo.code === 'postpaid' || tInfo.code === 'installment';
      if (t.date === state.today && (t.kind === 'expense' || t.kind === 'debt_record')) {
        todaySpend += t.amount;
      }
      if (String(t.date || '').slice(0, 7) === activeMonth) {
        if (isCredit) {
          monthCreditSpend += t.amount;
          const cid = t.category || 'shopping';
          catTotals[cid] = (catTotals[cid] || 0) + t.amount;
        } else if (t.kind === 'expense') {
          monthCashExpense += t.amount;
          const cid = t.category || 'other';
          catTotals[cid] = (catTotals[cid] || 0) + t.amount;
        } else if (t.kind === 'income') {
          monthIncome += t.amount;
        }
      }
    });

    const monthTotalSpend = monthCashExpense + monthCreditSpend;
    const catBreakdown = Object.keys(catTotals)
      .map(function (cid) {
        const info = categoryInfo(cid, state);
        return {
          id: cid,
          name: info.name,
          color: info.color,
          amount: catTotals[cid],
          pct: monthTotalSpend > 0 ? Math.round((catTotals[cid] / monthTotalSpend) * 100) : 0,
        };
      })
      .sort(function (a, b) { return b.amount - a.amount; });

    const filteredTx = txs.filter(function (t) {
      const info = txTypeInfo(t);
      if (typeFilter !== 'all' && info.code !== typeFilter) return false;
      if (catFilter !== 'all') {
        if ((t.kind !== 'expense' && t.kind !== 'debt_record') || (t.category || 'other') !== catFilter) return false;
      }
      if (!searchQuery && String(t.date || '').slice(0, 7) !== activeMonth) {
        return false;
      }
      if (searchQuery) {
        const catN = (t.kind === 'expense' || t.kind === 'debt_record') ? categoryInfo(t.category || 'other', state).name : '';
        const srcN = paySourceLabel(t, state);
        const hay = [t.note, bucketDisplayName(t.bucket, funds, state), catN, srcN, info.label, t.date].join(' ').toLowerCase();
        if (hay.indexOf(searchQuery) === -1) return false;
      }
      return true;
    });

    const dayMap = {};
    filteredTx.forEach(function (t) {
      const d = String(t.date || 'Khac');
      if (!dayMap[d]) {
        dayMap[d] = { date: d, items: [], spend: 0, income: 0 };
      }
      dayMap[d].items.push(t);
      if (t.kind === 'expense' || t.kind === 'debt_payment' || t.kind === 'debt_record') {
        dayMap[d].spend += t.amount;
      } else if (t.kind === 'income') {
        dayMap[d].income += t.amount;
      }
    });
    const dayGroups = Object.keys(dayMap)
      .sort(function (a, b) { return b.localeCompare(a); })
      .map(function (d) { return dayMap[d]; });

    let html = '';
    const visibleCats = showAllCats ? catBreakdown : catBreakdown.slice(0, 4);

    // 1. Hero Chi tiêu trực tiếp trên nền khí quyển + Panel KPI / Danh mục bo 26px
    html += (
      '<div class="ledger-native-hero">' +
      '<div class="lnh-top">' +
      '<div class="lnh-month-nav">' +
      '<button type="button" class="icon-circle-btn icon-btn-sm" data-action="tx-month-prev" aria-label="Tháng trước">' + ICONS.chevLeft + '</button>' +
      '<span class="lnh-month-label tnum">' + esc(monthLabel) + '</span>' +
      '<button type="button" class="chip-pill chip-xs" data-action="tx-month-today">Nay</button>' +
      '<button type="button" class="icon-circle-btn icon-btn-sm" data-action="tx-month-next" aria-label="Tháng sau">' + ICONS.chevRight + '</button>' +
      '</div>' +
      '<div class="lnh-actions">' +
      '<button type="button" class="icon-circle-btn icon-btn-sm" data-action="open-receipt-scan" aria-label="Chụp ảnh món đồ" title="Chụp ảnh món đồ">' + ICONS.camera + '</button>' +
      '<button type="button" class="chip-pill chip-xs active" data-action="open-quick-tx">' + ICONS.plus + '<span>Ghi nhanh</span></button>' +
      '</div>' +
      '</div>' +
      '<div class="lnh-figure tnum">' + fmtMoneyNativeHtml(monthTotalSpend) + '</div>' +
      '<div class="lnh-sub tnum">Chi tháng · Hôm nay <strong>' + esc(fmtShortMoney(todaySpend)) + '</strong> · Thu <strong>+' + esc(fmtShortMoney(monthIncome)) + '</strong>' +
      (monthCreditSpend > 0 ? ' · Tín dụng <strong>' + esc(fmtShortMoney(monthCreditSpend)) + '</strong>' : '') +
      '</div>' +
      '</div>' +
      '<article class="glass-card ledger-summary-card">' +
      '<div class="ledger-kpi-grid">' +
      '<div class="ledger-kpi-tile">' +
      '<div class="metric-label">Chi hôm nay</div>' +
      '<div class="metric-value tnum text-red">' + esc(fmtShortMoney(todaySpend)) + '</div>' +
      '</div>' +
      '<div class="ledger-kpi-tile">' +
      '<div class="metric-label">Sinh hoạt tuần</div>' +
      '<div class="metric-value tnum ' + (living.remaining < 0 ? 'text-red' : 'text-emerald') + '">' + esc(fmtShortMoney(living.spent)) + '</div>' +
      '<div class="card-sub tnum">/ ' + esc(fmtShortMoney(living.budget)) + '</div>' +
      '</div>' +
      '<div class="ledger-kpi-tile">' +
      '<div class="metric-label">Tổng chi tháng</div>' +
      '<div class="metric-value tnum text-cobalt">' + esc(fmtShortMoney(monthTotalSpend)) + '</div>' +
      (monthCreditSpend > 0 ? '<div class="card-sub tnum">Tín dụng: ' + esc(fmtShortMoney(monthCreditSpend)) + '</div>' : '<div class="card-sub tnum">Thu: +' + esc(fmtShortMoney(monthIncome)) + '</div>') +
      '</div>' +
      '</div>' +
      (catBreakdown.length > 0
        ? '<div class="cat-bar">' +
          catBreakdown.map(function (c) {
            const w = monthTotalSpend > 0 ? ((c.amount / monthTotalSpend) * 100).toFixed(1) : '0';
            return '<div style="width:' + w + '%;background:' + esc(c.color) + '" title="' + esc(c.name) + '"></div>';
          }).join('') +
          '</div>' +
          '<div class="cat-legend">' +
          visibleCats.map(function (c) {
            return (
              '<div class="cat-legend-row">' +
              '<span><span class="cat-dot" style="background:' + esc(c.color) + '"></span>' + esc(c.name) + '</span>' +
              '<span class="tnum"><strong>' + esc(fmtMoney(c.amount)) + '</strong> (' + c.pct + '%)</span>' +
              '</div>'
            );
          }).join('') +
          '</div>' +
          (catBreakdown.length > 4
            ? '<button type="button" class="inline-link-btn" style="margin-top:6px" data-action="tx-toggle-cats">' + (showAllCats ? 'Thu gọn danh mục' : 'Xem thêm ' + (catBreakdown.length - 4) + ' danh mục') + '</button>'
            : '')
        : '<p class="card-sub" style="margin-top:8px">Chưa có khoản chi nào trong ' + esc(monthLabel) + '. Bấm dấu <strong>+</strong> để ghi nhanh.</p>') +
      '</article>'
    );

    // 2. Lịch sử giao dịch thu gọn (ẩn bộ lọc mặc định, accordion theo ngày + phân trang ngày)
    const typeFilters = [
      { id: 'all', label: 'Tất cả' },
      { id: 'expense', label: 'Chi tiêu' },
      { id: 'income', label: 'Thu nhập' },
      { id: 'debt_payment', label: 'Trả nợ' },
      { id: 'postpaid', label: 'Trả sau' },
      { id: 'installment', label: 'Trả góp' },
      { id: 'vault_transfer', label: 'Chuyển ví' },
    ];

    const selectMode = Boolean(uiState.txSelectMode);
    const selectedMap = uiState.txSelectedIds || {};
    const visibleIds = filteredTx.map(function (t) { return t.id; });
    const selectedCount = visibleIds.filter(function (id) { return !!selectedMap[id]; }).length;
    const allVisibleSelected = visibleIds.length > 0 && selectedCount === visibleIds.length;
    const activeFilterCount = (typeFilter !== 'all' ? 1 : 0) + (catFilter !== 'all' ? 1 : 0);

    html += (
      '<article class="glass-card">' +
      '<div class="card-head">' +
      '<div>' +
      '<h2 class="card-title">Lịch sử giao dịch</h2>' +
      '<p class="card-sub tnum">' + (searchQuery ? 'Đang tìm toàn sổ' : esc(monthLabel)) + ' · <strong>' + filteredTx.length + '</strong> mục</p>' +
      '</div>' +
      '<div class="pill-row">' +
      '<button type="button" class="chip-pill chip-xs ' + (filtersOpen || activeFilterCount > 0 ? 'active' : '') + '" data-action="tx-toggle-filters" aria-expanded="' + (filtersOpen ? 'true' : 'false') + '" data-active-filters="' + activeFilterCount + '">' +
      ICONS.filter +
      '<span>Lọc' + (activeFilterCount > 0 ? ' (' + activeFilterCount + ')' : '') + '</span>' +
      '</button>' +
      (filteredTx.length > 0
        ? '<button type="button" class="chip-pill chip-xs ' + (selectMode ? 'active' : '') + '" data-action="tx-toggle-select">' + (selectMode ? 'Xong' : 'Chọn') + '</button>'
        : '') +
      '</div>' +
      '</div>' +
      '<div class="search-input-wrap">' +
      '<input id="tx-search-input" class="field-input" type="search" placeholder="Tìm ghi chú, danh mục, MoMo..." value="' + esc(uiState.txSearch || '') + '" />' +
      (searchQuery
        ? '<button type="button" class="search-clear-btn" data-action="tx-clear-search" aria-label="Xóa tìm kiếm">' + ICONS.close + '</button>'
        : '') +
      '</div>' +
      '<div class="collapsible-panel ' + (filtersOpen ? 'is-open' : '') + '" data-collapsible="tx-filters" aria-hidden="' + (filtersOpen ? 'false' : 'true') + '"' + (filtersOpen ? '' : ' inert') + '>' +
      '<div class="collapsible-inner">' +
      '<div class="filter-drawer-box">' +
      '<div class="drawer-head" style="margin-bottom:4px">' +
      '<span class="field-label">Loại giao dịch</span>' +
      (activeFilterCount > 0
        ? '<button type="button" class="inline-link-btn" data-action="tx-reset-filters">Xóa lọc</button>'
        : '') +
      '</div>' +
      '<div class="pill-row ux u039-tabs" style="margin-bottom:8px">' +
      typeFilters.map(function (f) {
        return '<button type="button" class="chip-pill chip-xs ' + (typeFilter === f.id ? 'active' : '') + '" data-action="tx-type-filter" data-filter="' + f.id + '">' + esc(f.label) + '</button>';
      }).join('') +
      '</div>' +
      '<div class="drawer-head" style="margin-bottom:4px"><span class="field-label">Danh mục</span><button type="button" class="inline-link-btn" data-action="open-add-category">+ Quản lý mục</button></div>' +
      '<div class="pill-row">' +
      '<button type="button" class="chip-pill chip-xs ' + (catFilter === 'all' ? 'active' : '') + '" data-action="tx-cat-filter" data-cat="all">Mọi danh mục</button>' +
      allCats.map(function (c) {
        return '<button type="button" class="chip-pill chip-xs ' + (catFilter === c.id ? 'active' : '') + '" data-action="tx-cat-filter" data-cat="' + esc(c.id) + '">' + esc(c.name) + '</button>';
      }).join('') +
      '</div>' +
      '</div>' +
      '</div>' +
      '</div>' +
      (filteredTx.length > 0 && selectMode
        ? '<div class="bulk-select-bar" style="margin-top:8px">' +
          '<span class="tnum">Đã chọn <strong>' + selectedCount + '</strong>/' + visibleIds.length + '</span>' +
          '<div class="pill-row">' +
          '<button type="button" class="chip-pill chip-xs" data-action="tx-select-all">' + (allVisibleSelected ? 'Bỏ chọn' : 'Chọn hết') + '</button>' +
          '<button type="button" class="chip-pill chip-xs danger-chip" data-action="tx-bulk-delete"' + (selectedCount === 0 ? ' disabled' : '') + '>Xóa (' + selectedCount + ')</button>' +
          '</div>' +
          '</div>'
        : '')
    );

    if (dayGroups.length === 0) {
      html += '<p class="card-sub" style="margin-top:10px">Chưa có giao dịch nào khớp bộ lọc trong ' + esc(monthLabel) + '.</p>';
    } else {
      const visibleDayGroups = searchQuery ? dayGroups : dayGroups.slice(0, dayLimit);
      const hiddenDaysCount = Math.max(0, dayGroups.length - visibleDayGroups.length);

      html += '<div class="day-tx-stack" style="margin-top:10px">';
      visibleDayGroups.forEach(function (dg, idx) {
        const isDayOpen = searchQuery
          ? true
          : (Object.prototype.hasOwnProperty.call(dayOpenMap, dg.date) ? !!dayOpenMap[dg.date] : idx < 3);

        html += (
          '<section class="day-tx-group ' + (isDayOpen ? 'is-open' : '') + '">' +
          '<button type="button" class="day-tx-head day-tx-toggle tnum" data-action="tx-toggle-day" data-date="' + esc(dg.date) + '" aria-expanded="' + (isDayOpen ? 'true' : 'false') + '">' +
          '<span class="day-tx-title">' + esc(fmtDateVi(dg.date)) + (dg.date === state.today ? ' · Hôm nay' : '') + ' <span class="day-tx-count">(' + dg.items.length + ')</span></span>' +
          '<span class="day-tx-summary">' +
          (dg.spend > 0 ? '<strong class="text-red">-' + esc(fmtShortMoney(dg.spend)) + '</strong>' : '') +
          (dg.spend > 0 && dg.income > 0 ? ' · ' : '') +
          (dg.income > 0 ? '<strong class="text-emerald">+' + esc(fmtShortMoney(dg.income)) + '</strong>' : '') +
          '<span class="day-tx-chev">' + ICONS.chevronDown + '</span>' +
          '</span>' +
          '</button>' +
          '<div class="collapsible-panel ' + (isDayOpen ? 'is-open' : '') + '" data-collapsible="tx-day" aria-hidden="' + (isDayOpen ? 'false' : 'true') + '"' + (isDayOpen ? '' : ' inert') + '>' +
          '<div class="collapsible-inner">' +
          '<div class="clean-list day-tx-list">'
        );

        dg.items.forEach(function (t) {
          const tInfo = txTypeInfo(t);
          const catBadge = (t.kind === 'expense' || t.kind === 'debt_record') && t.category
            ? '<span class="badge badge-cobalt" style="padding:1px 6px;font-size:0.65rem">' + esc(categoryInfo(t.category, state).name) + '</span>'
            : '';
          const srcName = paySourceLabel(t, state);
          const canEdit = t.kind === 'expense' || (t.kind === 'income' && t.walletTarget !== 'split' && t.bucket !== 'loan');
          const isSel = !!selectedMap[t.id];
          const thumbCache = uiState && uiState.receiptThumbCache ? uiState.receiptThumbCache : null;
          const cachedThumbSrc = t.receiptId && thumbCache ? thumbCache[t.receiptId] : '';
          let thumbHtml = '';
          if (t.receiptId) {
            const imgTag = cachedThumbSrc
              ? '<img class="tx-item-thumb-img" data-receipt-thumb="' + esc(t.receiptId) + '" src="' + esc(cachedThumbSrc) + '" alt="" />'
              : '<img class="tx-item-thumb-img is-loading" data-receipt-thumb="' + esc(t.receiptId) + '" alt="" />';
            thumbHtml = selectMode
              ? '<span class="tx-item-thumb is-static" aria-hidden="true">' + imgTag + '</span>'
              : '<button type="button" class="tx-item-thumb" title="Xem ảnh món đồ" aria-label="Xem ảnh món đồ" data-action="view-receipt" data-receipt-id="' + esc(t.receiptId) + '" data-note="' + esc(t.note) + '">' + imgTag + '</button>';
          }

          html += (
            (selectMode
              ? '<div class="clean-row selectable ' + (isSel ? 'is-selected' : '') + '" data-action="tx-toggle-item" data-id="' + esc(t.id) + '" role="checkbox" aria-checked="' + (isSel ? 'true' : 'false') + '" tabindex="0">' +
                '<span class="tx-select-box ' + (isSel ? 'checked' : '') + '" aria-hidden="true">' + (isSel ? ICONS.check : '') + '</span>'
              : '<div class="clean-row">') +
            thumbHtml +
            '<div class="row-main">' +
            '<div class="row-title">' + esc(t.note) + '</div>' +
            '<div class="row-meta">' +
            (t.time ? '<span class="tx-time-tag tnum">' + esc(t.time) + '</span>' : '') +
            '<span class="badge ' + tInfo.badgeClass + '" style="padding:1px 6px;font-size:0.65rem">' + esc(tInfo.label) + '</span>' +
            catBadge +
            '<span>' + esc(srcName) + '</span>' +
            (t.kind === 'expense' && t.bucket && t.bucket !== 'living' ? '<span>·</span><span>' + esc(bucketDisplayName(t.bucket, funds, state)) + '</span>' : '') +
            '</div>' +
            '</div>' +
            '<div class="row-right" style="gap:6px">' +
            '<span class="row-amount tnum ' + tInfo.amountClass + '">' + tInfo.sign + esc(fmtMoney(t.amount)) + '</span>' +
            (!selectMode
              ? ('<span class="row-actions-inline">' +
                (canEdit ? '<button type="button" class="icon-circle-btn icon-btn-sm" title="Sửa giao dịch" aria-label="Sửa giao dịch" data-action="open-edit-tx" data-id="' + esc(t.id) + '">' + ICONS.edit + '</button>' : '') +
                '<button type="button" class="icon-circle-btn icon-btn-sm icon-btn-danger" title="Xóa &amp; hoàn tác ví/nợ" aria-label="Xóa giao dịch" data-action="delete-tx" data-id="' + esc(t.id) + '">' + ICONS.trash + '</button>' +
                '</span>')
              : '') +
            '</div>' +
            '</div>'
          );
        });

        html += '</div></div></div></section>';
      });
      html += '</div>';

      if (hiddenDaysCount > 0) {
        html += '<button type="button" class="btn-soft" style="width:100%;margin-top:10px" data-action="tx-show-more-days">Xem thêm ' + hiddenDaysCount + ' ngày cũ hơn</button>';
      }
    }

    html += '</article>';
    container.innerHTML = html;
  }

  global.TempoLedgerUI = {
    renderLedgerTab: renderLedgerTab,
    getAllCategories: getAllCategories,
    txTypeInfo: txTypeInfo,
  };
})(typeof window !== 'undefined' ? window : globalThis);
