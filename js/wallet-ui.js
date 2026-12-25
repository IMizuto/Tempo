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
    const val = Math.round(Number(n) || 0);
    return val.toLocaleString('vi-VN') + 'đ';
  }

  function fmtMoneyNativeHtml(n) {
    const val = Math.round(Number(n) || 0);
    return esc(val.toLocaleString('vi-VN')) + '<span class="hero-unit">đ</span>';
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
    if (!ymd || typeof ymd !== 'string') return '—';
    const parts = ymd.split('-');
    if (parts.length !== 3) return ymd;
    return parts[2] + '/' + parts[1] + '/' + parts[0];
  }

  function fmtDateShort(ymd) {
    if (!ymd || typeof ymd !== 'string') return '—';
    const parts = ymd.split('-');
    if (parts.length !== 3) return ymd;
    return parts[2] + '/' + parts[1];
  }

  const ICONS = {
    wallet: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2Z"/><path d="M16 7V5a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v2"/><circle cx="17" cy="13.5" r="1"/></svg>',
    lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>',
    swap: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>',
    edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>',
    shieldOk: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><polyline points="9 12 11 14 15 10"/></svg>',
    alert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>',
    upload: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>',
    chevronDown: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>',
    undo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/></svg>',
    bank: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/></svg>',
    cash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01M18 12h.01"/></svg>',
    clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/></svg>',
    chart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 17 9 11 13 15 21 7"/><polyline points="15 7 21 7 21 13"/></svg>',
    list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg>',
  };

  function balanceTone(balance, safetyFloor) {
    return balance < 0 ? 'text-red' : balance < safetyFloor ? 'text-amber' : 'text-emerald';
  }

  function diffDaysYmd(targetYmd, baseYmd) {
    const t = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(targetYmd || ''));
    const b = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(baseYmd || ''));
    if (!t || !b) return null;
    const tMs = Date.UTC(Number(t[1]), Number(t[2]) - 1, Number(t[3]));
    const bMs = Date.UTC(Number(b[1]), Number(b[2]) - 1, Number(b[3]));
    if (!Number.isFinite(tMs) || !Number.isFinite(bMs)) return null;
    return Math.round((tMs - bMs) / 86400000);
  }

  function buildDueBadge(dueDate, today, paid, isPlanned) {
    if (paid) {
      return { cls: 'badge-muted', label: fmtDateShort(dueDate), urgency: 'paid' };
    }
    if (isPlanned) {
      return { cls: 'badge-muted', label: fmtDateShort(dueDate), urgency: 'planned' };
    }
    const diff = diffDaysYmd(dueDate, today);
    if (diff == null) {
      return { cls: 'badge-muted', label: fmtDateShort(dueDate), urgency: 'normal' };
    }
    if (diff < 0) {
      return { cls: 'badge-red', label: 'Quá hạn ' + fmtDateShort(dueDate), urgency: 'overdue' };
    }
    if (diff === 0) {
      return { cls: 'badge-red', label: 'Hạn hôm nay', urgency: 'today' };
    }
    if (diff <= 5) {
      return { cls: 'badge-amber', label: fmtDateShort(dueDate) + ' · Còn ' + diff + 'n', urgency: 'soon' };
    }
    return { cls: 'badge-muted', label: fmtDateShort(dueDate), urgency: 'normal' };
  }

  function miniProgress(label, pct, color) {
    return '<div class="wallet-mini-progress ' + color + '" role="progressbar" aria-label="' + esc(label) +
      '" aria-valuenow="' + pct + '"><span style="width:' + pct + '%"></span></div>';
  }

  function buildCashflowChart(checkpoints, safetyFloor, troughDate, schedTroughDate) {
    if (!Array.isArray(checkpoints) || checkpoints.length < 2) {
      return '<p class="card-sub">Chưa đủ mốc dữ liệu để vẽ biểu đồ dòng tiền.</p>';
    }

    const hasSchedDiff = checkpoints.some(function (c) {
      return c.scheduledBalance != null &&
        Math.round(Number(c.scheduledBalance) || 0) !== Math.round(Number(c.balance) || 0);
    });
    const hasFundDiff = checkpoints.some(function (c) {
      const actualDiff = Math.round(Number(c.balance) || 0) !== Math.round(Number(c.balanceBeforeSpecial) || 0);
      const schedDiff = c.scheduledBalance != null && c.scheduledBalanceBeforeSpecial != null &&
        Math.round(Number(c.scheduledBalance) || 0) !== Math.round(Number(c.scheduledBalanceBeforeSpecial) || 0);
      return actualDiff || schedDiff;
    });

    const w = 360;
    const h = 156;
    const padL = 12;
    const padR = 12;
    const padT = 14;
    const padB = 26;

    const vals = [];
    checkpoints.forEach(function (c) {
      vals.push(Number(c.balance) || 0, Number(c.balanceBeforeSpecial) || 0);
      if (hasSchedDiff) {
        vals.push(Number(c.scheduledBalance) || 0);
        if (c.scheduledBalanceBeforeSpecial != null) {
          vals.push(Number(c.scheduledBalanceBeforeSpecial) || 0);
        }
      }
    });
    vals.push(safetyFloor, 0);

    let minV = Math.min.apply(null, vals);
    let maxV = Math.max.apply(null, vals);
    if (maxV - minV < 100000) {
      maxV = minV + 1000000;
    }
    const span = maxV - minV;

    function xAt(i) {
      return padL + (i / (checkpoints.length - 1)) * (w - padL - padR);
    }

    function yAt(v) {
      return padT + (1 - (v - minV) / span) * (h - padT - padB);
    }

    const ptsActual = checkpoints.map(function (c, i) {
      return xAt(i).toFixed(1) + ',' + yAt(Number(c.balance) || 0).toFixed(1);
    }).join(' ');

    const ptsSched = hasSchedDiff
      ? checkpoints.map(function (c, i) {
        const sv = c.scheduledBalance != null ? Number(c.scheduledBalance) : Number(c.balance);
        return xAt(i).toFixed(1) + ',' + yAt(sv || 0).toFixed(1);
      }).join(' ')
      : '';

    const ptsBefore = hasFundDiff
      ? checkpoints.map(function (c, i) {
        const bv = hasSchedDiff && c.scheduledBalanceBeforeSpecial != null
          ? Number(c.scheduledBalanceBeforeSpecial)
          : Number(c.balanceBeforeSpecial);
        return xAt(i).toFixed(1) + ',' + yAt(bv || 0).toFixed(1);
      }).join(' ')
      : '';

    const yFloor = yAt(safetyFloor).toFixed(1);
    const yZero = minV < 0 && maxV > 0 ? yAt(0).toFixed(1) : null;
    const grid = [1, 2].map(function (step) {
      const y = yAt(minV + span * step / 3).toFixed(1);
      return '<line x1="' + padL + '" y1="' + y + '" x2="' + (w - padR) + '" y2="' + y + '" stroke="var(--surface-divider)" stroke-width="0.75"/>';
    }).join('');

    const activeTroughDate = hasSchedDiff && schedTroughDate ? schedTroughDate : troughDate;
    const troughIdx = checkpoints.findIndex(function (c) { return c.date === activeTroughDate; });
    const tIdx = troughIdx >= 0 ? troughIdx : 0;
    const txNum = xAt(tIdx);
    const tx = txNum.toFixed(1);
    const activeTroughVal = hasSchedDiff && checkpoints[tIdx].scheduledBalance != null
      ? Number(checkpoints[tIdx].scheduledBalance)
      : Number(checkpoints[tIdx].balance);
    const ty = yAt(activeTroughVal || 0).toFixed(1);
    const troughColor = activeTroughVal < 0 ? 'var(--semantic-danger)' : 'var(--tint-amber)';

    const todayX = xAt(0).toFixed(1);
    const todayY = yAt(Number(checkpoints[0].balance) || 0).toFixed(1);
    const last = checkpoints[checkpoints.length - 1];
    const lastVal = hasSchedDiff && last.scheduledBalance != null ? Number(last.scheduledBalance) : Number(last.balance);
    const lastDate = fmtDateShort(last.date);
    const actualColor = hasSchedDiff ? 'var(--ink-secondary)' : 'var(--tint-amber)';
    const actualGradColor = hasSchedDiff ? 'var(--ink-secondary)' : 'var(--tint-amber)';
    const actualGradOpacity = hasSchedDiff ? '0.12' : '0.20';

    const scrubPts = JSON.stringify(checkpoints.map(function (c, i) {
      const val = hasSchedDiff && c.scheduledBalance != null ? Number(c.scheduledBalance) : Number(c.balance);
      return {
        x: Number(xAt(i).toFixed(1)),
        y: Number(yAt(val || 0).toFixed(1)),
        d: fmtDateShort(c.date),
        v: Math.round(val || 0),
      };
    }));

    return (
      '<div class="chart-wrap" data-u096-points=\'' + esc(scrubPts) + '\'>' +
      '<svg class="chart-svg" viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="Biểu đồ dự báo dòng tiền Native">' +
      '<defs>' +
      '<linearGradient id="cf-actual-grad" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0%" stop-color="' + actualGradColor + '" stop-opacity="' + actualGradOpacity + '"/>' +
      '<stop offset="100%" stop-color="' + actualGradColor + '" stop-opacity="0"/>' +
      '</linearGradient>' +
      (hasSchedDiff
        ? '<linearGradient id="cf-sched-grad" x1="0" y1="0" x2="0" y2="1">' +
          '<stop offset="0%" stop-color="var(--tint-glow)" stop-opacity="0.22"/>' +
          '<stop offset="100%" stop-color="var(--tint-glow)" stop-opacity="0"/>' +
          '</linearGradient>'
        : '') +
      '</defs>' +
      grid +
      (yZero ? '<line x1="' + padL + '" y1="' + yZero + '" x2="' + (w - padR) + '" y2="' + yZero + '" stroke="var(--semantic-danger)" stroke-width="1" stroke-dasharray="3 3" opacity="0.58"/>' : '') +
      '<polygon fill="url(#cf-actual-grad)" points="' + ptsActual + ' ' + (w - padR) + ',' + (h - padB) + ' ' + padL + ',' + (h - padB) + '"/>' +
      (hasSchedDiff ? '<polygon fill="url(#cf-sched-grad)" points="' + ptsSched + ' ' + (w - padR) + ',' + (h - padB) + ' ' + padL + ',' + (h - padB) + '"/>' : '') +
      '<line x1="' + padL + '" y1="' + yFloor + '" x2="' + (w - padR) + '" y2="' + yFloor + '" stroke="var(--tint-amber)" stroke-width="0.95" stroke-dasharray="6 4" opacity="0.58"/>' +
      (hasFundDiff ? '<polyline fill="none" stroke="var(--ink-muted)" stroke-width="1.15" stroke-dasharray="2 3" opacity="0.45" points="' + ptsBefore + '"/>' : '') +
      '<polyline fill="none" stroke="' + actualColor + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" points="' + ptsActual + '"/>' +
      (hasSchedDiff ? '<polyline class="chart-sched-line" fill="none" stroke="var(--tint-amber)" stroke-width="2.2" stroke-dasharray="5 4" stroke-linecap="round" stroke-linejoin="round" points="' + ptsSched + '"/>' : '') +
      '<circle cx="' + (w - padR) + '" cy="' + yAt(lastVal || 0).toFixed(1) + '" r="3.2" fill="' + (hasSchedDiff ? 'var(--tint-amber)' : actualColor) + '"/>' +
      (tIdx > 0
        ? '<circle cx="' + tx + '" cy="' + ty + '" r="7.5" fill="' + troughColor + '" opacity="0.18"/>' +
          '<circle cx="' + tx + '" cy="' + ty + '" r="4" fill="' + troughColor + '" stroke="var(--bg-canvas)" stroke-width="1.8"/>'
        : '') +
      '<circle class="chart-today-glow" cx="' + todayX + '" cy="' + todayY + '" r="11" fill="var(--tint-glow)" opacity="0.38"/>' +
      '<circle class="chart-today-dot" cx="' + todayX + '" cy="' + todayY + '" r="4.5" fill="var(--tint-amber)" stroke="var(--bg-canvas)" stroke-width="2"/>' +
      (txNum > 88 ? '<text x="' + padL + '" y="' + (h - 5) + '" fill="var(--ink-secondary)">Hôm nay</text>' : '') +
      '<text x="' + Math.max(40, Math.min(w - 40, txNum)).toFixed(1) + '" y="' + (h - 5) + '" text-anchor="middle" fill="' + troughColor + '" font-weight="600">Đáy ' + esc(fmtDateShort(activeTroughDate)) + '</text>' +
      (txNum < w - 82 ? '<text x="' + (w - padR) + '" y="' + (h - 5) + '" text-anchor="end" fill="var(--ink-secondary)">' + esc(lastDate) + '</text>' : '') +
      '</svg>' +
      '<div class="chart-legend">' +
      (hasSchedDiff
        ? '<span class="legend-item"><span class="legend-swatch" style="border-top:2px dashed var(--tint-amber);height:0"></span>Kèm ca đã xếp</span>' +
          '<span class="legend-item"><span class="legend-swatch" style="background:var(--ink-secondary)"></span>Thực tế (&le; hôm nay)</span>'
        : '<span class="legend-item"><span class="legend-swatch" style="background:var(--tint-amber)"></span>' + (hasFundDiff ? 'Sau Quỹ mục tiêu' : 'Hũ Nợ dự báo') + '</span>') +
      (hasFundDiff ? '<span class="legend-item"><span class="legend-swatch" style="border-top:2px dashed var(--ink-muted);height:0"></span>Hũ Nợ thuần</span>' : '') +
      '<span class="legend-item"><span class="legend-swatch" style="border-top:2px dashed var(--tint-amber);height:0"></span>Sàn ' + esc(fmtShortMoney(safetyFloor)) + '</span>' +
      '</div>' +
      '</div>'
    );
  }

  function formatShortMonthTitle(ym) {
    const parts = String(ym || '').split('-');
    return parts.length === 2 ? ('T' + parts[1]) : String(ym || '—');
  }

  function resolveScheduledMonthState(m, safetyFloor, hasAnyDebt) {
    const actualVal = m && m.afterDebtBalance != null
      ? Number(m.afterDebtBalance)
      : (Number(m && m.endingVaultBalance) || 0);
    const schedVal = m && m.schedAfterDebtBalance != null
      ? Number(m.schedAfterDebtBalance)
      : actualVal;
    const schedBefore = m && m.schedAfterDebtBeforeSpecial != null
      ? Number(m.schedAfterDebtBeforeSpecial)
      : (m && m.afterDebtBeforeSpecial != null ? Number(m.afterDebtBeforeSpecial) : schedVal);
    const inMonthMin = m && m.schedInMonthMinBalance != null
      ? Number(m.schedInMonthMinBalance)
      : schedVal;
    const dipDate = (m && m.schedInMonthDipDate) ? m.schedInMonthDipDate : null;
    const extraEarn = m && m.schedExtraEarnNeeded != null
      ? Number(m.schedExtraEarnNeeded)
      : (Number(m && m.extraEarnNeeded) || 0);
    const shiftsNeeded = m && m.schedShiftsNeeded != null
      ? Number(m.schedShiftsNeeded)
      : (Number(m && m.shiftsNeeded) || 0);
    const openDays = m && m.schedOpenWorkableDays != null
      ? Number(m.schedOpenWorkableDays)
      : null;
    const weeklyTarget = m && m.schedWeeklyEarnTarget !== undefined
      ? (m.schedWeeklyEarnTarget != null ? Number(m.schedWeeklyEarnTarget) : null)
      : (m && m.weeklyEarnTarget != null ? Number(m.weeklyEarnTarget) : null);
    const feasible = m && m.schedFeasible != null
      ? Boolean(m.schedFeasible)
      : (openDays == null ? true : shiftsNeeded <= openDays);
    const fundOnlyShortfall = schedVal < 0 && schedBefore >= 0;

    if (schedVal < 0) {
      const targetStr = weeklyTarget != null ? (fmtShortMoney(weeklyTarget) + '/tuần') : 'Bù ngay';
      const shiftsLabel = shiftsNeeded > 0
        ? ('Cần thêm ~' + shiftsNeeded + ' ca')
        : ('Cần bù ' + fmtShortMoney(Math.abs(schedVal)));
      const tluLabel = openDays != null
        ? (feasible
          ? ('Còn ' + openDays + ' ngày trống TLU')
          : ('Không đủ ngày trống (' + openDays + ' ngày TLU)'))
        : '';
      const fundNote = fundOnlyShortfall ? 'Đủ nợ thuần · Thiếu Quỹ mục tiêu' : '';
      const shortText = 'Cần ~' + shiftsNeeded + ' ca (' + fmtShortMoney(extraEarn) + ')' +
        (openDays != null
          ? (feasible ? (' · ' + openDays + 'n TLU') : (' · Thiếu ngày (' + openDays + 'n)'))
          : '');
      const fullText = 'Cần cày ' + fmtMoney(extraEarn) + ' (~' + shiftsNeeded + ' ca · ' + targetStr + ')' +
        (tluLabel ? (' · ' + tluLabel) : '') +
        (fundNote ? (' · ' + fundNote) : '');
      return {
        status: 'danger',
        badgeCls: 'badge-red',
        badgeLabel: 'Còn thiếu',
        tone: 'text-red',
        actualVal: actualVal,
        schedVal: schedVal,
        schedBefore: schedBefore,
        inMonthMin: inMonthMin,
        dipDate: dipDate,
        extraEarn: extraEarn,
        shiftsNeeded: shiftsNeeded,
        openDays: openDays,
        weeklyTarget: weeklyTarget,
        feasible: feasible,
        fundOnlyShortfall: fundOnlyShortfall,
        shiftsLabel: shiftsLabel,
        tluLabel: tluLabel,
        dipNote: '',
        fundNote: fundNote,
        shortText: shortText,
        fullText: fullText,
      };
    }

    if (inMonthMin < 0 && dipDate) {
      const dipNote = 'Hụt tạm ' + fmtShortMoney(Math.abs(inMonthMin)) + ' ngày ' + fmtDateShort(dipDate);
      return {
        status: 'dip',
        badgeCls: 'badge-amber',
        badgeLabel: 'Hụt tạm',
        tone: 'text-amber',
        actualVal: actualVal,
        schedVal: schedVal,
        schedBefore: schedBefore,
        inMonthMin: inMonthMin,
        dipDate: dipDate,
        extraEarn: 0,
        shiftsNeeded: 0,
        openDays: openDays,
        weeklyTarget: null,
        feasible: true,
        fundOnlyShortfall: false,
        shiftsLabel: 'Hụt tạm ' + fmtShortMoney(Math.abs(inMonthMin)),
        tluLabel: '',
        dipNote: dipNote,
        fundNote: '',
        shortText: dipNote,
        fullText: dipNote + ' (trước khi lương về)',
      };
    }

    if (schedVal < safetyFloor) {
      const shortText = (hasAnyDebt ? 'Đủ trả · ' : '') + 'Thiếu sàn ' + fmtShortMoney(safetyFloor - schedVal);
      return {
        status: 'warn',
        badgeCls: 'badge-amber',
        badgeLabel: 'Dưới sàn',
        tone: 'text-amber',
        actualVal: actualVal,
        schedVal: schedVal,
        schedBefore: schedBefore,
        inMonthMin: inMonthMin,
        dipDate: null,
        extraEarn: 0,
        shiftsNeeded: 0,
        openDays: openDays,
        weeklyTarget: null,
        feasible: true,
        fundOnlyShortfall: false,
        shiftsLabel: hasAnyDebt ? 'Đủ trả · Dưới sàn' : 'Dưới sàn',
        tluLabel: '',
        dipNote: '',
        fundNote: '',
        shortText: shortText,
        fullText: shortText,
      };
    }

    return {
      status: 'safe',
      badgeCls: 'badge-emerald',
      badgeLabel: 'Đủ an toàn',
      tone: 'text-emerald',
      actualVal: actualVal,
      schedVal: schedVal,
      schedBefore: schedBefore,
      inMonthMin: inMonthMin,
      dipDate: null,
      extraEarn: 0,
      shiftsNeeded: 0,
      openDays: openDays,
      weeklyTarget: null,
      feasible: true,
      fundOnlyShortfall: false,
      shiftsLabel: 'Đủ an toàn',
      tluLabel: '',
      dipNote: '',
      fundNote: '',
      shortText: 'Đủ an toàn',
      fullText: 'Đủ an toàn',
    };
  }

  function weeklyLivingBudgetOn(state, ymd) {
    const bc = (state && state.budgetConfig) || {};
    const until = bc.peakCutUntil;
    const peak = bc.peakWeeklyLivingBudget;
    if (until && peak != null && ymd && String(ymd) <= String(until)) {
      return Math.max(0, Number(peak) || 0);
    }
    return Math.max(0, Number(bc.weeklyLivingBudget) || 0);
  }

  function calcSuggestedSplit(wage, state, evalRes) {
    const w = Math.max(0, Math.round(Number(wage) || 0));
    const paydayYmd = evalRes && evalRes.walletSummary && evalRes.walletSummary.nextPayday
      ? evalRes.walletSummary.nextPayday.date
      : state.today;
    const mode = (state && state.paySchedule && state.paySchedule.mode) || 'weekly';
    const mult = mode === 'biweekly' ? 2 : (mode === 'monthly' ? 4 : (mode === 'none' ? 0 : 1));
    const livingCap = weeklyLivingBudgetOn(state, paydayYmd || state.today) * mult;
    const keepBase = Math.min(w, livingCap);
    const debtTarget = evalRes.walletSummary.totalDebtIncludingPlanned != null
      ? evalRes.walletSummary.totalDebtIncludingPlanned
      : evalRes.walletSummary.totalRemainingDebt;
    const funds = (evalRes && evalRes.walletSummary && evalRes.walletSummary.specialBudgets && Array.isArray(evalRes.walletSummary.specialBudgets.funds))
      ? evalRes.walletSummary.specialBudgets.funds
      : [];
    const totalRemainingFunds = funds.reduce(function (sum, f) {
      return sum + Math.max(0, Number(f && f.remaining) || 0);
    }, 0);
    const vaultShortfall = Math.max(0, debtTarget + totalRemainingFunds - state.wallets.debtVaultBalance);
    const suggestedSave = Math.min(Math.max(0, w - keepBase), vaultShortfall);
    const suggestedKeep = w - suggestedSave;
    return {
      wage: w,
      suggestedSave: suggestedSave,
      suggestedKeep: suggestedKeep,
    };
  }

  function payCycleLabel(paySchedule) {
    const mode = (paySchedule && paySchedule.mode) || 'weekly';
    if (mode === 'monthly') return 'Lương tháng';
    if (mode === 'biweekly') return 'Lương 2 tuần';
    if (mode === 'none') return 'Thu nhập tự do';
    const wdNames = ['', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'CN'];
    const wd = Math.min(7, Math.max(1, Number((paySchedule && paySchedule.paydayWeekday) || 4)));
    return 'Lương ' + wdNames[wd];
  }

  function renderWalletTab(container, state, evalRes, uiState) {
    const ws = evalRes.walletSummary;
    const cf = evalRes.cashflowForecast;
    const living = ws.thisWeekLiving;
    const np = ws.nextPayday;
    const sp = ws.specialBudgets;
    const funds = Array.isArray(sp.funds) ? sp.funds : [];
    const wLabels = global.TempoStore && global.TempoStore.getWalletLabels ? global.TempoStore.getWalletLabels(state) : { spendable: 'Ví Tiêu Xài', vault: 'Hũ Nợ' };
    const debtTrackingOn = state.enableDebtTracking !== false;
    const cycleTitle = payCycleLabel(state.paySchedule);
    const hasPaydayDate = Boolean(np && np.date);
    const recList = Array.isArray(state.recurringIncomes) ? state.recurringIncomes.filter(function (x) { return x && x.enabled && x.amount > 0; }) : [];

    const livingPct = living.budget > 0 ? Math.min(100, Math.round((living.spent / living.budget) * 100)) : 0;
    const livingBarClass = living.remaining <= 0 ? 'danger' : livingPct >= 80 ? 'warn' : '';
    const remainingPct = living.budget > 0
      ? Math.max(0, Math.min(100, Math.round(living.remaining / living.budget * 100))) : 0;
    const vaultPct = ws.totalRemainingDebt > 0
      ? Math.max(0, Math.min(100, Math.round(ws.debtVaultBalance / ws.totalRemainingDebt * 100))) : 100;
    const safetyFloor = state.budgetConfig.safetyFloor;
    const livingTone = living.remaining <= 0 ? 'text-red' : remainingPct <= 20 ? 'text-amber' : 'text-emerald';

    const plannedExtra = funds.reduce(function (s, f) { return s + f.budget; }, 0);
    const extraPct = sp.maxSafeExtraBudget > 0 ? Math.min(100, Math.round((plannedExtra / sp.maxSafeExtraBudget) * 100)) : (plannedExtra > 0 ? 100 : 0);
    const extraBarClass = plannedExtra > sp.maxSafeExtraBudget ? 'danger' : extraPct >= 88 ? 'warn' : 'cobalt';

    const showSeedPrompt = ws.totalCash === 0 && state.debts.length === 0;
    const defaultWage = np.expectedWage > 0 ? np.expectedWage : 0;
    const split = calcSuggestedSplit(defaultWage, state, evalRes);
    const markPayday = !uiState || uiState.markPaydayOnReceive !== false;
    const salaryMethod = (uiState && uiState.salaryMethod === 'cash') ? 'cash' : 'bank';
    const salaryOpen = !!(uiState && uiState.salaryFormOpen);
    const todaySalaryPaydays = {};
    (state.transactions || []).forEach(function (tx) {
      if (tx && tx.date === state.today && tx.kind === 'income' && tx.bucket === 'wage' && tx.walletTarget === 'split') {
        let pd = tx.paydayDate;
        if (!pd && tx.note) {
          const m = String(tx.note).match(/(\d{4}-\d{2}-\d{2})/);
          if (m) pd = m[1];
        }
        if (pd) todaySalaryPaydays[pd] = true;
      }
    });
    const closedCandidates = (state.paydayOverrides || []).filter(function (p) {
      if (!p || !p.received) return false;
      return (p.payday >= state.today && p.payday < np.date) || !!todaySalaryPaydays[p.payday];
    });
    closedCandidates.sort(function (a, b) {
      return String(b.payday).localeCompare(String(a.payday));
    });
    const closedRecentPayday = closedCandidates[0] || null;
    const closedSalaryTx = closedRecentPayday && global.TempoStore && typeof global.TempoStore.findPaydaySalaryTx === 'function'
      ? global.TempoStore.findPaydaySalaryTx(state, closedRecentPayday.payday)
      : null;

    const cashBalance = Math.max(0, Number(state.wallets && state.wallets.cashBalance) || 0);
    const bankBalance = Math.max(0, Number(state.wallets && state.wallets.bankBalance) || 0);
    const totalChannels = cashBalance + bankBalance;
    const channelDiff = totalChannels - ws.totalCash;

    const upcomingMonths = Array.isArray(cf.upcomingDebtMonths) ? cf.upcomingDebtMonths : [];
    const overdueDebtTotal = cf.overdueDebt && Number(cf.overdueDebt.total) > 0
      ? Number(cf.overdueDebt.total)
      : 0;
    const upcomingScheduledCount = Number(cf.upcomingScheduledShiftCount) || 0;
    const upcomingScheduledPay = Number(cf.upcomingScheduledPay) || 0;

    const forecastRows = upcomingMonths.slice(0, 3).map(function (m, idx) {
      const mTotal = Number(m && m.total) || 0;
      const hasOverdueOnFirst = idx === 0 && overdueDebtTotal > 0;
      const hasAnyDebt = mTotal > 0 || hasOverdueOnFirst;
      const monthShort = formatShortMonthTitle(m && m.month);
      const afterDate = (m && m.afterDebtDate) ? fmtDateShort(m.afterDebtDate) : '';
      const info = resolveScheduledMonthState(m, safetyFloor, hasAnyDebt);
      const titlePrefix = hasAnyDebt ? ('Sau nợ ' + monthShort) : ('Cuối ' + monthShort);
      const subParts = [mTotal > 0 ? ('Nợ tháng ' + fmtShortMoney(mTotal)) : 'Không có nợ tháng này'];
      if (info.schedVal !== info.actualVal) {
        subParts.push('Thực tế ' + fmtShortMoney(info.actualVal));
      }
      if (info.fundOnlyShortfall) {
        subParts.push('Đủ nợ thuần, thiếu Quỹ');
      }
      return {
        monthShort: monthShort,
        mTotal: mTotal,
        hasAnyDebt: hasAnyDebt,
        titlePrefix: titlePrefix,
        afterDate: afterDate,
        overdueLabel: hasOverdueOnFirst ? ('Quá hạn ' + fmtShortMoney(overdueDebtTotal)) : '',
        val: info.schedVal,
        actualVal: info.actualVal,
        sub: subParts.join(' · '),
        info: info,
      };
    });

    const nearestRow = forecastRows.find(function (r) { return r.hasAnyDebt; }) || forecastRows[0] || null;
    const schedTroughVal = cf.schedTroughBalance != null ? Number(cf.schedTroughBalance) : Number(cf.troughBalance);
    let heroStatusCls = 'is-safe';
    let heroBadgeHtml = '<span class="badge badge-emerald">' + ICONS.shieldOk + '<span>Đủ an toàn</span></span>';
    let heroLabelHtml = 'Không có kỳ nợ sắp tới';
    let heroValClass = 'text-emerald';
    let heroValHtml = fmtMoneyNativeHtml(ws.debtVaultBalance);
    let heroActionHtml = '<span class="text-emerald">Hũ Nợ hiện có</span>';
    let heroReconcileHtml = 'Thực tế (&le; hôm nay) · Nợ thực tế <strong>' + esc(fmtMoney(ws.totalRemainingDebt)) + '</strong>' +
      (ws.plannedDebt > 0 ? ' · Dự kiến +' + esc(fmtShortMoney(ws.plannedDebt)) : '');

    if (nearestRow) {
      const ni = nearestRow.info;
      heroStatusCls = 'is-' + ni.status;
      heroBadgeHtml = '<span class="badge ' + ni.badgeCls + '">' +
        (ni.status === 'safe' ? ICONS.shieldOk : ICONS.alert) +
        '<span>' + esc(ni.badgeLabel) + '</span></span>';
      heroLabelHtml = 'Kỳ gần nhất · ' + esc(nearestRow.monthShort) +
        (nearestRow.afterDate ? ' (' + esc(nearestRow.afterDate) + ')' : '') +
        (nearestRow.overdueLabel ? ' <span class="fm-overdue-tag tnum">' + esc(nearestRow.overdueLabel) + '</span>' : '');
      heroValClass = ni.tone;
      heroValHtml = ni.schedVal < 0
        ? ('Thiếu ' + fmtMoneyNativeHtml(Math.abs(ni.schedVal)))
        : ('Dư ' + fmtMoneyNativeHtml(ni.schedVal));

      if (ni.status === 'danger') {
        const mainText = ni.shiftsNeeded > 0
          ? ('Cần thêm ~' + ni.shiftsNeeded + ' ca (' + fmtShortMoney(ni.extraEarn) + ')')
          : ('Cần bù ' + fmtShortMoney(Math.abs(ni.schedVal)));
        heroActionHtml = '<span class="text-red">' + esc(mainText) + '</span>' +
          (ni.tluLabel
            ? ' <span class="wnh-tlu-tag ' + (ni.feasible ? '' : 'is-infeasible') + '">' + esc(ni.tluLabel) + '</span>'
            : '') +
          (ni.fundNote ? '<div class="wnh-fund-note">' + esc(ni.fundNote) + '</div>' : '');
      } else if (ni.status === 'dip') {
        heroActionHtml = '<span class="text-amber">' + esc(ni.dipNote) + ' (trước khi lương về)</span>';
      } else if (ni.status === 'warn') {
        heroActionHtml = '<span class="text-amber">' + esc(ni.shortText) + '</span>';
      } else {
        heroActionHtml = '<span class="text-emerald">Đủ an toàn</span>' +
          (schedTroughVal < 0 ? ' <span class="wnh-tlu-tag">· Kỳ sau còn thiếu</span>' : '');
      }

      const actualSummary = ni.actualVal < 0
        ? ('Thiếu ' + fmtShortMoney(Math.abs(ni.actualVal)))
        : ('Dư ' + fmtShortMoney(ni.actualVal));
      heroReconcileHtml = upcomingScheduledCount > 0
        ? ('Đã gồm <strong>' + esc(upcomingScheduledCount) + ' ca</strong> sắp tới (+' + esc(fmtShortMoney(upcomingScheduledPay)) + ') · Thực tế (&le; hôm nay): <strong>' + esc(actualSummary) + '</strong>')
        : ('Thực tế (&le; hôm nay) · Chưa xếp ca sắp tới · Nợ thực tế <strong>' + esc(fmtMoney(ws.totalRemainingDebt)) + '</strong>' +
          (ws.plannedDebt > 0 ? ' · Dự kiến +' + esc(fmtShortMoney(ws.plannedDebt)) : ''));
    }

    const livingNeed = Math.max(0, living.remaining);
    const spendableSurplus = ws.spendableBalance - livingNeed;
    const combinedPayPower = ws.debtVaultBalance + Math.max(0, spendableSurplus);
    let reconcileText = '';
    let reconcileToneClass = '';
    if (spendableSurplus > 0) {
      reconcileToneClass = 'is-surplus';
      reconcileText = 'Ví Tiêu Xài dư <strong class="text-emerald">+' + esc(fmtShortMoney(spendableSurplus)) + '</strong> · Gộp trả <strong class="text-cobalt">' + esc(fmtShortMoney(combinedPayPower)) + '</strong>';
    } else if (spendableSurplus < 0) {
      reconcileToneClass = 'is-deficit';
      reconcileText = 'Ví Tiêu Xài thiếu <strong class="text-amber">' + esc(fmtShortMoney(Math.abs(spendableSurplus))) + '</strong> cho sinh hoạt tuần';
    } else {
      reconcileToneClass = 'is-even';
      reconcileText = 'Ví Tiêu Xài vừa khớp sinh hoạt tuần';
    }
    if (living.remaining < 0) {
      reconcileText += ' · <strong class="text-red">Vượt tuần ' + esc(fmtShortMoney(Math.abs(living.remaining))) + '</strong>';
    }
    const reconcileIcon = spendableSurplus < 0 || living.remaining < 0 ? ICONS.alert : ICONS.wallet;
    const monthsOpen = Boolean(uiState && uiState.forecastMonthsOpen);
    const chartOpen = Boolean(uiState && uiState.cashflowChartOpen);

    let html = '';

    if (showSeedPrompt) {
      html += (
        '<article class="glass-card import-banner">' +
        '<div class="card-head"><h2 class="card-title">Chưa có dữ liệu cá nhân</h2></div>' +
        '<p>Chọn tệp sao lưu JSON của bạn để khôi phục dữ liệu.</p>' +
        '<button type="button" class="btn-primary" data-action="trigger-import">' + ICONS.upload + '<span>Nhập tệp JSON</span></button>' +
        '</article>'
      );
    }

    // Khối 1: Hero Dự báo trực tiếp trên nền khí quyển (Native)
    html += (
      '<section class="wallet-native-hero ' + heroStatusCls + '" aria-label="Tổng quan dự báo trả nợ">' +
      '<div class="wnh-top">' +
      '<div class="wnh-label">' + heroLabelHtml + '</div>' +
      heroBadgeHtml +
      '</div>' +
      '<div class="wnh-figure tnum ' + heroValClass + '">' + heroValHtml + '</div>' +
      '<div class="wnh-action tnum">' + heroActionHtml + '</div>' +
      '<div class="wnh-reconcile tnum">' + heroReconcileHtml + '</div>' +
      '</section>'
    );

    // Khối 2: 2 Stat Tiles (icon trần không ô nền màu; giữ nguyên số thực tế "Sau hết nợ")
    html += (
      '<div class="bento-wallets">' +
      '<article class="wallet-tile">' +
      '<div class="wallet-icon-row"><span class="wallet-icon-bare text-emerald" aria-hidden="true">' + ICONS.wallet + '</span>' +
      '<span class="metric-label">' + esc(wLabels.spendable) + '</span></div>' +
      '<div class="wallet-amount tnum">' + esc(fmtMoney(ws.spendableBalance)) + '</div>' +
      '<div class="wallet-desc">Tuần còn: <strong class="tnum ' + livingTone + '">' + esc(fmtShortMoney(living.remaining)) + '</strong></div>' +
      miniProgress('Định mức sinh hoạt tuần còn lại', remainingPct, livingTone) +
      '</article>' +
      (debtTrackingOn
        ? '<article class="wallet-tile">' +
          '<div class="wallet-icon-row"><span class="wallet-icon-bare text-cobalt" aria-hidden="true">' + ICONS.lock + '</span>' +
          '<span class="metric-label">' + esc(wLabels.vault) + '</span></div>' +
          '<div class="wallet-amount tnum">' + esc(fmtMoney(ws.debtVaultBalance)) + '</div>' +
          '<div class="wallet-desc">Sau hết nợ: <strong class="tnum ' + balanceTone(cf.endBalance, safetyFloor) + '">' + esc(fmtShortMoney(cf.endBalance)) + '</strong></div>' +
          miniProgress('Tỷ lệ ' + wLabels.vault + ' so với tổng nợ thực tế', vaultPct, 'text-cobalt') +
          '</article>'
        : '<article class="wallet-tile">' +
          '<div class="wallet-icon-row"><span class="wallet-icon-bare text-cobalt" aria-hidden="true">' + ICONS.lock + '</span>' +
          '<span class="metric-label">' + esc(wLabels.vault) + '</span></div>' +
          '<div class="wallet-amount tnum">' + esc(fmtMoney(ws.debtVaultBalance)) + '</div>' +
          '<div class="wallet-desc">Tổng 2 ví: <strong class="tnum">' + esc(fmtShortMoney(ws.totalCash)) + '</strong></div>' +
          '</article>') +
      '</div>'
    );

    // Khối 3: Panel Dự báo chi tiết (3 tháng & Biểu đồ Native)
    html += (
      '<article class="glass-card forecast-card">' +
      '<div class="card-head">' +
      '<div><h2 class="card-title">Chi tiết Dự báo Hũ Nợ</h2>' +
      '<p class="card-sub tnum">Nợ thực tế: <strong>' + esc(fmtMoney(ws.totalRemainingDebt)) + '</strong>' +
      (ws.plannedDebt > 0 ? ' · Dự kiến +' + esc(fmtShortMoney(ws.plannedDebt)) : '') +
      '</p></div>' +
      '</div>' +
      '<div class="forecast-meta-stack">' +
      '<div class="forecast-meta-chip ' + reconcileToneClass + ' tnum">' +
      '<span class="forecast-meta-icon" aria-hidden="true">' + reconcileIcon + '</span>' +
      '<span>' + reconcileText + '</span>' +
      '</div>' +
      '</div>' +
      (forecastRows.length > 0
        ? '<div class="forecast-fold-section forecast-months-section ' + (monthsOpen ? 'is-open' : '') + '">' +
          '<button type="button" class="forecast-fold-toggle" data-action="toggle-forecast-months" aria-expanded="' + (monthsOpen ? 'true' : 'false') + '" data-open-label="Ẩn chi tiết các kỳ nợ" data-closed-label="Chi tiết các kỳ nợ (' + forecastRows.length + ' tháng)">' +
          '<span class="forecast-fold-toggle-left">' + ICONS.list + '<span class="forecast-fold-label">' + (monthsOpen ? 'Ẩn chi tiết các kỳ nợ' : ('Chi tiết các kỳ nợ (' + forecastRows.length + ' tháng)')) + '</span></span>' +
          '<span class="forecast-fold-chev" aria-hidden="true">' + ICONS.chevronDown + '</span>' +
          '</button>' +
          '<div class="collapsible-panel ' + (monthsOpen ? 'is-open' : '') + '" data-collapsible="forecast-months" aria-hidden="' + (monthsOpen ? 'false' : 'true') + '"' + (monthsOpen ? '' : ' inert') + '>' +
          '<div class="collapsible-inner">' +
          '<div class="forecast-month-list">' +
          forecastRows.map(function (row) {
            const ri = row.info;
            const planCls = ri.status === 'danger' && !ri.feasible ? ' is-infeasible' : '';
            return (
              '<div class="forecast-month-row">' +
              '<div class="fm-left">' +
              '<div class="fm-title-row">' +
              '<span class="fm-title">' + esc(row.titlePrefix) + '</span>' +
              (row.afterDate ? '<span class="fm-date-tag tnum">' + esc(row.afterDate) + '</span>' : '') +
              (row.overdueLabel ? '<span class="fm-overdue-tag tnum">' + esc(row.overdueLabel) + '</span>' : '') +
              '</div>' +
              '<div class="fm-sub tnum">' + esc(row.sub) + '</div>' +
              '</div>' +
              '<div class="fm-right">' +
              '<div class="fm-val tnum ' + ri.tone + '">' + esc(fmtMoney(row.val)) + '</div>' +
              '<div class="fm-plan tnum ' + ri.tone + planCls + '" title="' + esc(ri.fullText) + '">' + esc(ri.shortText) + '</div>' +
              '</div>' +
              '</div>'
            );
          }).join('') +
          '</div>' +
          '</div>' +
          '</div>' +
          '</div>'
        : '<p class="card-sub" style="margin-top:10px">Không có mốc nợ sắp tới.</p>') +
      '<div class="forecast-fold-section forecast-chart-section ' + (chartOpen ? 'is-open' : '') + '">' +
      '<button type="button" class="forecast-fold-toggle" data-action="toggle-cashflow-chart" aria-expanded="' + (chartOpen ? 'true' : 'false') + '" data-open-label="Ẩn biểu đồ dòng tiền" data-closed-label="Xem biểu đồ dòng tiền">' +
      '<span class="forecast-fold-toggle-left">' + ICONS.chart + '<span class="forecast-fold-label">' + (chartOpen ? 'Ẩn biểu đồ dòng tiền' : 'Xem biểu đồ dòng tiền') + '</span></span>' +
      '<span class="forecast-fold-chev" aria-hidden="true">' + ICONS.chevronDown + '</span>' +
      '</button>' +
      '<div class="collapsible-panel ' + (chartOpen ? 'is-open' : '') + '" data-collapsible="cashflow-chart" aria-hidden="' + (chartOpen ? 'false' : 'true') + '"' + (chartOpen ? '' : ' inert') + '>' +
      '<div class="collapsible-inner">' +
      buildCashflowChart(cf.checkpoints, safetyFloor, cf.troughDate, cf.schedTroughDate) +
      '<p class="forecast-footnote">Đường chấm nét gồm ca đã xếp (không cộng lương ảo cho tuần chưa xếp ca).</p>' +
      '</div>' +
      '</div>' +
      '</div>' +
      '</article>'
    );

    // Khối 4: Số dư kênh Ngân hàng / Tiền mặt (icon trần, không lồng hộp con)
    html += (
      '<article class="glass-card channel-card">' +
      '<div class="card-head" style="margin-bottom:10px">' +
      '<div>' +
      '<h2 class="card-title">Số dư khả dụng thực tế</h2>' +
      '<p class="card-sub tnum">Tổng hiện có: <strong class="text-cobalt">' + esc(fmtMoney(totalChannels)) + '</strong>' +
      (channelDiff !== 0
        ? ' · <button type="button" class="inline-link-btn text-amber" data-action="open-edit-wallets">Lệch ' + esc(fmtShortMoney(Math.abs(channelDiff))) + ' so với 2 ngăn</button>'
        : '') +
      '</p>' +
      '</div>' +
      '<button type="button" class="chip-pill chip-xs" data-action="open-edit-wallets">' + ICONS.edit + '<span>Chỉnh</span></button>' +
      '</div>' +
      '<div class="channel-split-grid">' +
      '<div class="channel-split-col">' +
      '<div class="channel-head"><span class="channel-icon-bare text-cobalt" aria-hidden="true">' + ICONS.bank + '</span><span class="metric-label" style="margin:0">Ngân hàng (Bank)</span></div>' +
      '<div class="channel-amount tnum">' + esc(fmtMoney(bankBalance)) + '</div>' +
      '</div>' +
      '<div class="channel-split-col">' +
      '<div class="channel-head"><span class="channel-icon-bare text-emerald" aria-hidden="true">' + ICONS.cash + '</span><span class="metric-label" style="margin:0">Tiền mặt</span></div>' +
      '<div class="channel-amount tnum">' + esc(fmtMoney(cashBalance)) + '</div>' +
      '</div>' +
      '</div>' +
      '</article>' +
      '<div class="btn-row-2">' +
      '<button type="button" class="btn-soft" data-action="open-transfer">' + ICONS.swap + '<span>Chuyển / Rút-Nạp</span></button>' +
      '<button type="button" class="btn-soft" data-action="open-edit-wallets">' + ICONS.edit + '<span>Chỉnh số dư</span></button>' +
      '</div>'
    );

    // Khối 5: Chi tiêu tuần & Chu kỳ lương linh hoạt
    html += (
      '<article class="glass-card hero-card">' +
      '<div class="card-head">' +
      '<div><h2 class="card-title">Chi tiêu tuần &amp; ' + esc(cycleTitle) + '</h2>' +
      (recList.length > 0 ? '<p class="card-sub tnum">' + recList.length + ' khoản thu định kỳ đang bật</p>' : '') +
      '</div>' +
      '<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">' +
      '<button type="button" class="chip-pill chip-xs" data-action="open-finance-settings">Cài đặt</button>' +
      (cf.isSafe
        ? '<span class="badge badge-emerald">' + ICONS.shieldOk + '<span>An toàn</span></span>'
        : cf.troughBalance < 0
          ? '<span class="badge badge-red">' + ICONS.alert + '<span>Đáy âm</span></span>'
          : '<span class="badge badge-amber">' + ICONS.alert + '<span>Dưới sàn</span></span>') +
      '</div>' +
      '</div>' +
      '<div class="hero-metrics">' +
      '<div class="metric-block">' +
      '<div class="metric-label">Còn được tiêu tuần này</div>' +
      '<div class="metric-value tnum ' + (living.remaining < 0 ? 'text-red' : 'text-emerald') + '">' + esc(fmtMoney(living.remaining)) + '</div>' +
      '<div class="metric-foot tnum">Định mức ' + esc(fmtShortMoney(living.budget)) + ' · Đã chi ' + esc(fmtShortMoney(living.spent)) + '</div>' +
      '<div class="progress-track"><div class="progress-fill ' + livingBarClass + '" style="width:' + livingPct + '%"></div></div>' +
      '</div>' +
      '<div class="metric-block">' +
      (hasPaydayDate
        ? '<div class="metric-label">' + esc(cycleTitle) + ' (' + esc(fmtDateShort(np.date)) + ') đề xuất cất</div>' +
          '<div class="metric-value tnum text-cobalt">' + esc(fmtMoney(np.mustSaveToVault)) + '</div>' +
          '<div class="metric-foot tnum">' +
          (np.isHolidayOff
            ? 'Kỳ nghỉ (lương 0đ)'
            : 'Trong lương ' + esc(fmtShortMoney(np.expectedWage)) + ' · Giữ tiêu ' + esc(fmtShortMoney(np.keepForLiving))) +
          '</div>'
        : '<div class="metric-label">Thu nhập tự do</div>' +
          '<div class="metric-value tnum text-cobalt">' + esc(fmtMoney(ws.totalCash)) + '</div>' +
          '<div class="metric-foot tnum">Chưa đặt chu kỳ lương cố định</div>') +
      '</div>' +
      '</div>' +
      '<button type="button" class="btn-soft ' + (salaryOpen ? '' : 'active') + '" style="width:100%" data-action="toggle-salary-form" aria-expanded="' + (salaryOpen ? 'true' : 'false') + '" data-open-label="Thu gọn nhập ' + esc(cycleTitle.toLowerCase()) + '" data-closed-label="' + (hasPaydayDate ? ('Nhập ' + esc(cycleTitle) + ' (' + esc(fmtDateShort(np.date)) + ')') : 'Ghi nhận thu nhập mới') + '">' +
      '<span>' + (salaryOpen ? ('Thu gọn nhập ' + esc(cycleTitle.toLowerCase())) : (hasPaydayDate ? ('Nhập ' + esc(cycleTitle) + ' (' + esc(fmtDateShort(np.date)) + ')') : 'Ghi nhận thu nhập mới')) + '</span>' +
      '</button>' +
      (closedRecentPayday
        ? '<div class="clean-row" style="padding:8px 0 0;border-bottom:0">' +
          '<span class="card-sub tnum">' +
          (closedSalaryTx
            ? 'Kỳ ' + esc(fmtDateShort(closedRecentPayday.payday)) + ' đã nhận <strong>' + esc(fmtMoney(closedSalaryTx.amount)) + '</strong>'
            : 'Kỳ ' + esc(fmtDateShort(closedRecentPayday.payday)) + ' đang đánh dấu đã nhận') +
          '</span>' +
          '<button type="button" class="chip-pill chip-xs active" data-action="undo-payday-salary" data-payday="' + esc(closedRecentPayday.payday) + '">Hoàn tác kỳ ' + esc(fmtDateShort(closedRecentPayday.payday)) + '</button>' +
          '</div>'
        : '') +
      '<div class="collapsible-panel ' + (salaryOpen ? 'is-open' : '') + '" data-collapsible="salary-form" aria-hidden="' + (salaryOpen ? 'false' : 'true') + '"' + (salaryOpen ? '' : ' inert') + '>' +
      '<div class="collapsible-inner">' +
      '<div class="salary-inline-box" style="margin-top:10px">' +
      '<div class="field-group" style="margin-bottom:8px">' +
      '<label class="field-label" for="inline-wage-input">Tiền lương thực nhận (đ)</label>' +
      '<input id="inline-wage-input" class="field-input tnum" type="number" min="0" step="1000" placeholder="Nhập số tiền lương..." value="' + (defaultWage > 0 ? esc(defaultWage) : '') + '" />' +
      '</div>' +
      '<div id="inline-wage-suggestion" class="suggestion-strip tnum">' +
      'Đề xuất cất ' + esc(wLabels.vault) + ': <strong class="text-cobalt">' + esc(fmtMoney(split.suggestedSave)) + '</strong> · Giữ ' + esc(wLabels.spendable) + ': <strong class="text-emerald">' + esc(fmtMoney(split.suggestedKeep)) + '</strong>' +
      '</div>' +
      '<div class="field-group" style="margin-bottom:8px">' +
      '<label class="field-label" for="inline-save-vault-input">Số tiền cất vào ' + esc(wLabels.vault) + ' (đ)</label>' +
      '<div class="inline-input-row" style="margin-top:0">' +
      '<input id="inline-save-vault-input" class="field-input tnum" type="number" min="0" step="1000" value="' + esc(split.suggestedSave) + '" />' +
      '<button type="button" class="btn-soft" data-action="snap-suggested-save">Theo đề xuất</button>' +
      '</div>' +
      '</div>' +
      '<div class="clean-row" style="padding:4px 0 8px;border-bottom:0">' +
      '<span class="card-sub">Nhận lương vào kênh</span>' +
      '<div class="pill-row">' +
      '<button type="button" class="chip-pill chip-xs ' + (salaryMethod === 'bank' ? 'active' : '') + '" data-action="salary-method" data-method="bank">Ngân hàng</button>' +
      '<button type="button" class="chip-pill chip-xs ' + (salaryMethod === 'cash' ? 'active' : '') + '" data-action="salary-method" data-method="cash">Tiền mặt</button>' +
      '</div>' +
      '</div>' +
      '<div class="clean-row" style="padding:6px 0 10px;border-bottom:0">' +
      '<span class="card-sub">Đánh dấu đã nhận kỳ Thứ 5 (' + esc(fmtDateShort(np.date)) + ')</span>' +
      '<button type="button" class="switch-pill ' + (markPayday ? 'on' : '') + '" role="switch" aria-checked="' + (markPayday ? 'true' : 'false') + '" data-action="toggle-mark-payday" aria-label="Đánh dấu đã nhận lương kỳ này"></button>' +
      '</div>' +
      '<button type="button" class="btn-primary" data-action="submit-inline-salary" data-payday="' + esc(np.date) + '">' + ICONS.check + '<span>Xác nhận nhận lương</span></button>' +
      '</div>' +
      '</div>' +
      '</div>' +
      '</article>'
    );

    // Khối 6: Các Quỹ mục tiêu
    html += (
      '<article class="glass-card">' +
      '<div class="card-head">' +
      '<div><h2 class="card-title">Các Quỹ mục tiêu</h2><p class="card-sub">Mức an toàn: <strong class="tnum">' + esc(fmtMoney(sp.maxSafeExtraBudget)) + '</strong></p></div>' +
      '<div class="pill-row">' +
      '<button type="button" class="btn-soft active" data-action="open-add-fund">' + ICONS.plus + '<span>Thêm quỹ</span></button>' +
      '<button type="button" class="btn-soft" data-action="open-budget">' + ICONS.edit + '<span>Định mức</span></button>' +
      '</div>' +
      '</div>' +
      (funds.length === 0
        ? '<p class="card-sub">Chưa có quỹ riêng nào. Bấm "+ Thêm quỹ" để đặt mục tiêu Noel, Tết, gửi mẹ hoặc dự phòng.</p>'
        : '<div class="clean-list">' +
          funds.map(function (f) {
            return (
              '<div class="clean-row">' +
              '<div class="row-main">' +
              '<div class="row-title">' + esc(f.name) + '</div>' +
              '<div class="row-meta tnum">Ngày ' + esc(fmtDateVi(f.targetDate)) + ' · Đã chi ' + esc(fmtShortMoney(f.spent)) + ' / ' + esc(fmtMoney(f.budget)) + '</div>' +
              '</div>' +
              '<div class="row-right">' +
              '<span class="row-amount tnum">' + esc(fmtMoney(f.remaining)) + '</span>' +
              '<button type="button" class="icon-circle-btn icon-btn-sm" title="Sửa quỹ" aria-label="Sửa quỹ" data-action="open-edit-fund" data-id="' + esc(f.id) + '">' + ICONS.edit + '</button>' +
              '<button type="button" class="icon-circle-btn icon-btn-sm icon-btn-danger" title="Xóa quỹ" aria-label="Xóa quỹ" data-action="delete-fund" data-id="' + esc(f.id) + '">' + ICONS.trash + '</button>' +
              '</div>' +
              '</div>'
            );
          }).join('') +
          '</div>') +
      '<div class="progress-track"><div class="progress-fill ' + extraBarClass + '" style="width:' + extraPct + '%"></div></div>' +
      '<div class="card-sub tnum">Tổng các quỹ: <strong>' + esc(fmtMoney(plannedExtra)) + '</strong></div>' +
      '</article>'
    );

    container.innerHTML = html;
  }

  function sourceLabel(src, state) {
    if (global.TempoStore && global.TempoStore.getDebtSourceLabel) {
      return global.TempoStore.getDebtSourceLabel(src, state);
    }
    if (src === 'momo_vts') return 'MoMo VTS';
    if (src === 'spaylater') return 'SPayLater';
    if (src === 'momo_loan') return 'Gói vay trả góp';
    return 'Khác / Trả sau';
  }

  function renderDebtsTab(container, state, evalRes, uiState) {
    const ws = evalRes.walletSummary;
    const ds = ws.debtBySource;
    const pds = ws.plannedDebtBySource || { momoVts: 0, spaylater: 0, other: 0, momoLoan: 0 };
    const total = ws.totalRemainingDebt;
    const plannedTotal = ws.plannedDebt || 0;
    const totalWithPlanned = ws.totalDebtIncludingPlanned != null ? ws.totalDebtIncludingPlanned : (total + plannedTotal);
    const filter = uiState.debtFilter || 'unpaid';
    const expandedMap = uiState.expandedDebtIds || {};
    const expandedVtsGroups = uiState.expandedVtsGroups || {};
    const monthOpenMap = uiState.debtMonthOpen || {};
    const summaryOpen = Boolean(uiState.debtSummaryTableOpen);
    const loan = state.momoLoan;

    const pct = function (v) { return total > 0 ? ((v / total) * 100).toFixed(1) : '0'; };

    // Gom toàn bộ khoản nợ (thực tế + dự kiến) vào danh sách theo tháng
    const entries = [];
    (state.debts || []).forEach(function (d) {
      const m = global.TempoStore.getDebtMetrics(d);
      entries.push({
        type: 'debt',
        id: d.id,
        source: d.source,
        dueDate: d.dueDate,
        ym: String(d.dueDate || '').slice(0, 7),
        paid: d.paid || m.remaining === 0,
        isPlanned: Boolean(d.isPlanned),
        total: m.total,
        paidAmount: m.paidAmount,
        remaining: m.remaining,
        raw: d,
        metrics: m,
      });
    });

    if (loan.enabled && loan.months > 0 && loan.monthlyPayment > 0) {
      for (let k = 1; k <= loan.months; k += 1) {
        const isPaid = loan.paidInstallments.indexOf(k) !== -1;
        const due = global.TempoStore.addMonthsSameDayYmd(loan.disburseDate, k);
        entries.push({
          type: 'momo_loan_inst',
          id: 'loan-inst-' + k,
          k: k,
          months: loan.months,
          source: 'momo_loan',
          dueDate: due,
          ym: due.slice(0, 7),
          paid: isPaid,
          isPlanned: !loan.disbursed,
          total: loan.monthlyPayment,
          paidAmount: isPaid ? loan.monthlyPayment : 0,
          remaining: isPaid ? 0 : loan.monthlyPayment,
        });
      }
    }

    const filteredEntries = entries.filter(function (e) {
      if (filter === 'unpaid') return !e.paid && e.remaining > 0;
      if (filter === 'all') return true;
      if (filter === 'planned') return e.isPlanned;
      return e.source === filter;
    });

    const monthGroupsMap = {};
    filteredEntries.forEach(function (e) {
      const ym = e.ym || 'Khac';
      if (!monthGroupsMap[ym]) {
        monthGroupsMap[ym] = {
          ym: ym,
          items: [],
          totalAll: 0,
          paidAll: 0,
          remainingActual: 0,
          remainingPlanned: 0,
        };
      }
      const grp = monthGroupsMap[ym];
      grp.items.push(e);
      grp.totalAll += e.total;
      grp.paidAll += e.paidAmount;
      if (e.isPlanned) {
        grp.remainingPlanned += e.remaining;
      } else {
        grp.remainingActual += e.remaining;
      }
    });

    const monthGroups = Object.keys(monthGroupsMap)
      .sort()
      .map(function (ym) {
        const g = monthGroupsMap[ym];
        g.items.sort(function (a, b) {
          if (a.paid !== b.paid) return a.paid ? 1 : -1;
          return String(a.dueDate).localeCompare(String(b.dueDate));
        });
        return g;
      });

    const allDebtSources = global.TempoStore && global.TempoStore.getDebtSources
      ? global.TempoStore.getDebtSources(state)
      : [
          { id: 'momo_vts', label: 'MoMo VTS', color: '#a50064', hidden: false },
          { id: 'spaylater', label: 'SPayLater', color: '#ea580c', hidden: false },
          { id: 'momo_loan', label: 'Gói vay trả góp', color: '#6366f1', hidden: false },
          { id: 'other', label: 'Khác / Trả sau', color: '#64748b', hidden: false },
        ];
    const wLabels = global.TempoStore && global.TempoStore.getWalletLabels ? global.TempoStore.getWalletLabels(state) : { spendable: 'Ví Tiêu Xài', vault: 'Hũ Nợ' };
    const loanPkgName = global.TempoStore && global.TempoStore.getLoanPackageName ? global.TempoStore.getLoanPackageName(state) : 'Gói vay trả góp';
    const bySrcActual = (ds && ds.bySource) || {
      momo_vts: ds.momoVts || 0,
      spaylater: ds.spaylater || 0,
      other: ds.other || 0,
      momo_loan: ds.momoLoan || 0,
    };
    const bySrcPlanned = (pds && pds.bySource) || {
      momo_vts: pds.momoVts || 0,
      spaylater: pds.spaylater || 0,
      other: pds.other || 0,
      momo_loan: pds.momoLoan || 0,
    };
    const sources = allDebtSources.map(function (sc) {
      return {
        id: sc.id,
        label: sc.label,
        color: sc.color || '#64748b',
        val: Number(bySrcActual[sc.id]) || 0,
        planned: Number(bySrcPlanned[sc.id]) || 0,
      };
    });
    const activeSources = sources.filter(function (s) { return s.val > 0; });

    let html = '';

    html += (
      '<div class="debts-native-hero">' +
      '<div class="dnh-top">' +
      '<span class="dnh-eyebrow">Tổng dư nợ thực tế</span>' +
      '<button type="button" class="chip-pill active" data-action="open-add-debt">' + ICONS.plus + '<span>Ghi dư nợ</span></button>' +
      '</div>' +
      '<div class="dnh-figure tnum">' + fmtMoneyNativeHtml(total) + '</div>' +
      '<div class="dnh-meta tnum">' + esc(wLabels.vault) + ' hiện có: <strong>' + esc(fmtMoney(ws.debtVaultBalance)) + '</strong></div>' +
      (plannedTotal > 0
        ? '<div class="planned-strip tnum">Dự kiến chưa giải ngân: <strong>+' + esc(fmtMoney(plannedTotal)) + '</strong> · Tổng nếu giải ngân: <strong>' + esc(fmtMoney(totalWithPlanned)) + '</strong></div>'
        : '') +
      (total > 0 && activeSources.length > 0
        ? '<div class="dnh-dist">' +
          '<div class="source-bar">' +
          activeSources.map(function (s) {
            return '<div style="width:' + pct(s.val) + '%;background:' + esc(s.color) + '"></div>';
          }).join('') +
          '</div>' +
          '<div class="debt-source-chips">' +
          activeSources.map(function (s) {
            return '<span class="debt-src-chip tnum"><span class="debt-src-dot" style="background:' + esc(s.color) + '" aria-hidden="true"></span><span>' + esc(s.label) + '</span><strong>' + esc(fmtShortMoney(s.val)) + '</strong></span>';
          }).join('') +
          '</div>' +
          '</div>'
        : (plannedTotal <= 0 ? '<p class="dnh-meta" style="margin-top:2px">Hiện không có dư nợ thực tế.</p>' : '')) +
      '</div>'
    );

    const paidMomoCount = Array.isArray(loan.paidInstallments) ? loan.paidInstallments.length : 0;
    const momoWalletLabel = loan.disburseTarget === 'spendable' ? wLabels.spendable : wLabels.vault;
    const momoSubText = loan.enabled
      ? (fmtShortMoney(loan.principal) + ' · ' + loan.months + ' kỳ · ' + fmtShortMoney(loan.monthlyPayment) + '/T · ' +
        (loan.disbursed ? momoWalletLabel : 'Dự kiến ' + fmtDateShort(loan.disburseDate)) +
        (paidMomoCount > 0 ? ' · Đã trả ' + paidMomoCount + '/' + loan.months : ''))
      : 'Đang tắt · Chưa kích hoạt gói vay';

    html += (
      '<article class="glass-card momo-compact-card">' +
      '<div class="momo-compact-row">' +
      '<div class="momo-compact-info">' +
      '<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">' +
      '<h2 class="card-title">' + esc(loanPkgName) + '</h2>' +
      (loan.enabled
        ? (loan.disbursed
          ? '<span class="badge badge-emerald">Đã giải ngân</span>'
          : '<span class="badge badge-amber">Mô phỏng</span>')
        : '') +
      '</div>' +
      '<p class="card-sub tnum">' + esc(momoSubText) + '</p>' +
      '</div>' +
      '<div class="momo-compact-actions">' +
      (loan.enabled
        ? (loan.disbursed
          ? '<button type="button" class="chip-pill chip-xs" data-action="undo-momo-disbursed">Hoàn tác</button>'
          : '<button type="button" class="btn-soft emerald chip-xs" data-action="open-disburse-momo">Giải ngân</button>')
        : '') +
      '<button type="button" class="btn-soft active chip-xs" data-action="open-momo-loan-modal">Chỉnh gói</button>' +
      '</div>' +
      '</div>' +
      '</article>'
    );

    const filters = [
      { id: 'unpaid', label: 'Chưa trả' },
      { id: 'all', label: 'Tất cả' },
    ].concat(allDebtSources.filter(function (sc) { return !sc.hidden; }).map(function (sc) {
      return { id: sc.id, label: sc.label };
    })).concat([{ id: 'planned', label: 'Dự kiến' }]);

    html += (
      '<article class="glass-card">' +
      '<div class="card-head">' +
      '<div><h2 class="card-title">Lịch nợ theo tháng</h2></div>' +
      '<span class="card-sub tnum">' + filteredEntries.length + ' khoản</span>' +
      '</div>' +
      '<div class="pill-row ux u039-tabs" style="margin-bottom:12px">' +
      filters.map(function (f) {
        return '<button type="button" class="chip-pill ' + (filter === f.id ? 'active' : '') + '" data-action="debt-filter" data-filter="' + f.id + '">' + esc(f.label) + '</button>';
      }).join('') +
      '</div>'
    );

    if (monthGroups.length === 0) {
      html += '<p class="card-sub">Không có khoản nợ nào trong mục lọc này.</p>';
    } else {
      html += '<div class="month-groups-stack">';
      monthGroups.forEach(function (grp, grpIdx) {
        const ymParts = grp.ym.split('-');
        const monthTitle = ymParts.length === 2 ? ('Tháng ' + ymParts[1] + '/' + ymParts[0]) : grp.ym;
        const pctPaid = grp.totalAll > 0 ? Math.min(100, Math.round((grp.paidAll / grp.totalAll) * 100)) : 0;
        const remMonth = grp.remainingActual + grp.remainingPlanned;
        const isMonthOpen = Object.prototype.hasOwnProperty.call(monthOpenMap, grp.ym)
          ? !!monthOpenMap[grp.ym]
          : grpIdx < 2;

        html += (
          '<section class="month-debt-group ' + (isMonthOpen ? 'is-open' : '') + '">' +
          '<div class="month-debt-head">' +
          '<button type="button" class="month-debt-toggle" data-action="toggle-debt-month" data-ym="' + esc(grp.ym) + '" aria-expanded="' + (isMonthOpen ? 'true' : 'false') + '">' +
          '<div class="month-debt-toggle-main">' +
          '<div class="month-debt-title">' + esc(monthTitle) + ' <span class="month-debt-count tnum">' + grp.items.length + ' khoản</span></div>' +
          '<div class="card-sub tnum">Còn <strong class="' + (remMonth > 0 ? 'text-cobalt' : 'text-emerald') + '">' + esc(fmtMoney(remMonth)) + '</strong>' + (grp.paidAll > 0 ? ' · Trả ' + esc(fmtShortMoney(grp.paidAll)) : '') + (grp.remainingPlanned > 0 ? ' · Dự kiến ' + esc(fmtShortMoney(grp.remainingPlanned)) : '') + '</div>' +
          '</div>' +
          '<span class="month-debt-chev" aria-hidden="true">' + ICONS.chevronDown + '</span>' +
          '</button>' +
          (remMonth > 0
            ? '<button type="button" class="btn-soft active chip-xs month-pay-btn" data-action="open-pay-month" data-ym="' + esc(grp.ym) + '">Trả tháng</button>'
            : '<span class="badge badge-emerald">' + ICONS.check + '<span>Xong</span></span>') +
          '</div>' +
          '<div class="progress-track" style="height:5px;margin:6px 0 0"><div class="progress-fill ' + (pctPaid >= 100 ? '' : 'cobalt') + '" style="width:' + pctPaid + '%"></div></div>' +
          '<div class="collapsible-panel ' + (isMonthOpen ? 'is-open' : '') + '" data-collapsible="debt-month" aria-hidden="' + (isMonthOpen ? 'false' : 'true') + '"' + (isMonthOpen ? '' : ' inert') + '>' +
          '<div class="collapsible-inner">' +
          '<div class="month-debt-items">'
        );

        grp.items.forEach(function (entry) {
          const dueInfo = buildDueBadge(entry.dueDate, state.today, entry.paid, entry.isPlanned);
          const urgencyClass = dueInfo.urgency === 'overdue' || dueInfo.urgency === 'today'
            ? ' is-overdue'
            : (dueInfo.urgency === 'soon' ? ' is-due-soon' : '');

          if (entry.type === 'momo_loan_inst') {
            html += (
              '<div class="debt-item-card' + urgencyClass + (entry.paid ? ' is-paid' : '') + '">' +
              '<div class="debt-item-main">' +
              '<div class="row-main">' +
              '<div class="row-title ' + (entry.paid ? 'paid' : '') + '">' + esc(loanPkgName) + ' · Kỳ ' + entry.k + '/' + entry.months + '</div>' +
              '<div class="row-meta tnum">' +
              '<span class="badge ' + dueInfo.cls + ' debt-due-badge">' + esc(dueInfo.label) + '</span>' +
              (entry.isPlanned ? '<span class="badge badge-amber debt-due-badge">Dự kiến giải ngân</span>' : '') +
              '</div>' +
              '</div>' +
              '<div class="row-right">' +
              '<span class="row-amount tnum">' + esc(fmtMoney(entry.remaining > 0 ? entry.remaining : entry.total)) + '</span>' +
              (entry.isPlanned && !entry.paid
                ? '<button type="button" class="btn-soft emerald chip-xs debt-primary-btn" data-action="open-disburse-momo">Giải ngân</button>'
                : '<button type="button" class="check-pill-btn chip-xs debt-primary-btn ' + (entry.paid ? 'paid' : '') + '" data-action="toggle-momo-inst" data-k="' + entry.k + '">' +
                  (entry.paid ? ICONS.check + '<span>Đã trả</span>' : '<span>Trả</span>') +
                  '</button>') +
              '</div>' +
              '</div>' +
              '</div>'
            );
            return;
          }

          const d = entry.raw;
          const m = entry.metrics;
          const expanded = !!expandedMap[d.id];
          const subs = Array.isArray(d.subItems) ? d.subItems : [];
          const pays = Array.isArray(d.payments) ? d.payments : [];
          const payPct = m.total > 0 ? Math.min(100, Math.round((m.paidAmount / m.total) * 100)) : 0;

          const subType = d.debtSubtype || d.vtsKind || '';
          const vtsSecOrder = [
            { key: 'installment', label: 'Trả góp', badgeClass: 'badge-cobalt' },
            { key: 'postpaid', label: 'Trả sau', badgeClass: 'badge-amber' },
            { key: 'fee', label: 'Phí dịch vụ', badgeClass: 'badge-red' },
          ];
          const vtsActiveSections = d.source === 'momo_vts'
            ? vtsSecOrder.map(function (cfg) {
              const matched = subs.filter(function (s) {
                const k = s.subKind || (s.isFee ? 'fee' : (s.installmentIndex > 0 ? 'installment' : 'postpaid'));
                return k === cfg.key;
              });
              const secTotal = matched.reduce(function (sum, s) { return sum + s.amount; }, 0);
              return {
                key: cfg.key,
                label: cfg.label,
                badgeClass: cfg.badgeClass,
                items: matched,
                total: secTotal,
              };
            }).filter(function (sec) { return sec.items.length > 0; })
            : [];

          let vtsSummaryBadges = '';
          if (d.source === 'momo_vts') {
            if (vtsActiveSections.length > 0) {
              vtsSummaryBadges = vtsActiveSections.map(function (sec) {
                return '<span class="badge ' + sec.badgeClass + ' debt-due-badge">' + esc(sec.label) + ' ' + esc(fmtShortMoney(sec.total)) + '</span>';
              }).join('');
            } else if (subType) {
              vtsSummaryBadges = subType === 'fee'
                ? '<span class="badge badge-red debt-due-badge">Phí dịch vụ</span>'
                : (subType === 'postpaid'
                  ? '<span class="badge badge-amber debt-due-badge">Trả sau</span>'
                  : (subType === 'installment' ? '<span class="badge badge-cobalt debt-due-badge">Trả góp</span>' : ''));
            }
          }

          const primaryActionHtml = (d.isPlanned && !d.paid)
            ? '<button type="button" class="btn-soft emerald chip-xs debt-primary-btn" data-action="open-disburse-debt" data-id="' + esc(d.id) + '">Giải ngân</button>'
            : '<button type="button" class="check-pill-btn chip-xs debt-primary-btn ' + (d.paid ? 'paid' : '') + '" data-action="toggle-debt" data-id="' + esc(d.id) + '">' +
              (d.paid ? ICONS.check + '<span>Đã trả</span>' : '<span>Trả</span>') +
              '</button>';

          const extraStatusBadge = d.isPlanned
            ? '<span class="badge badge-amber debt-due-badge">Dự kiến</span>'
            : (m.isPartiallyPaid
              ? '<span class="badge badge-amber debt-due-badge">Đã trả ' + esc(fmtShortMoney(m.paidAmount)) + '</span>'
              : '');

          html += (
            '<div class="debt-item-card' + urgencyClass + (expanded ? ' is-expanded' : '') + (d.paid ? ' is-paid' : '') + '">' +
            '<div class="debt-item-top">' +
            '<div class="debt-item-head" data-action="toggle-debt-expand" data-id="' + esc(d.id) + '" role="button" tabindex="0" aria-expanded="' + (expanded ? 'true' : 'false') + '">' +
            '<div class="row-main">' +
            '<div class="row-title ' + (d.paid ? 'paid' : '') + '">' + esc(d.title) + '</div>' +
            '<div class="row-meta tnum">' +
            '<span class="badge ' + dueInfo.cls + ' debt-due-badge">' + esc(dueInfo.label) + '</span>' +
            '<span>' + esc(sourceLabel(d.source, state)) + (subs.length > 0 ? ' · ' + subs.length + ' mục' : '') + '</span>' +
            extraStatusBadge +
            '</div>' +
            '</div>' +
            '<div class="row-right">' +
            '<div style="text-align:right">' +
            '<div class="row-amount tnum ' + (d.paid ? 'text-emerald' : '') + '">' + esc(fmtMoney(d.paid ? m.total : m.remaining)) + '</div>' +
            (m.isPartiallyPaid ? '<div class="card-sub tnum" style="font-size:0.68rem">/ ' + esc(fmtShortMoney(m.total)) + '</div>' : '') +
            '</div>' +
            '<span class="chevron-icon" aria-hidden="true">' + ICONS.chevronDown + '</span>' +
            '</div>' +
            '</div>' +
            primaryActionHtml +
            '</div>'
          );

          if (m.isPartiallyPaid) {
            html += '<div class="progress-track" style="height:4px;margin:6px 0 2px"><div class="progress-fill" style="width:' + payPct + '%"></div></div>';
          }

          html += '<div class="collapsible-panel ' + (expanded ? 'is-open' : '') + '" data-collapsible="debt-detail" aria-hidden="' + (expanded ? 'false' : 'true') + '"' + (expanded ? '' : ' inert') + '><div class="collapsible-inner">';
          html += '<div class="debt-detail-drawer">';
          if (vtsSummaryBadges || d.interestRate > 0) {
            html += (
              '<div class="debt-drawer-meta-bar tnum">' +
              vtsSummaryBadges +
              (d.interestRate > 0 ? '<span class="badge badge-muted debt-due-badge">Lãi ' + esc(d.interestRate) + '%</span>' : '') +
              '</div>'
            );
          }
          html += (
            '<div class="debt-drawer-actions">' +
            (!d.paid ? '<button type="button" class="chip-pill chip-xs active" data-action="open-pay-partial" data-id="' + esc(d.id) + '">Trả 1 phần</button>' : '') +
            '<button type="button" class="chip-pill chip-xs" data-action="open-add-sub-item" data-id="' + esc(d.id) + '">' + ICONS.plus + ' Thêm món</button>' +
            '<button type="button" class="chip-pill chip-xs" data-action="open-edit-debt" data-id="' + esc(d.id) + '">' + ICONS.edit + ' Sửa</button>' +
            '<button type="button" class="chip-pill chip-xs danger-chip" data-action="delete-debt" data-id="' + esc(d.id) + '">' + ICONS.trash + ' Xóa</button>' +
            '</div>'
          );
          if (d.note) {
            html += '<div class="card-sub" style="margin-bottom:8px">Ghi chú: ' + esc(d.note) + '</div>';
          }

          html += (
            '<div class="drawer-head">' +
            '<span class="field-label">Các món mua sắm / chi tiết bên trong</span>' +
            '</div>'
          );

          if (subs.length === 0) {
            html += '<p class="card-sub" style="margin:4px 0 8px">Chưa tách món con. Bấm "+ Thêm món" để liệt kê đơn mua sắm bên trong hoặc giữ nguyên hóa đơn gộp.</p>';
          } else if (d.source === 'momo_vts') {
            html += '<div class="vts-sec-stack">';
            vtsActiveSections.forEach(function (sec) {
              const secKey = d.id + ':' + sec.key;
              const secOpen = !!expandedVtsGroups[secKey];
              html += (
                '<div class="vts-sec-card ' + (secOpen ? 'is-open' : '') + '">' +
                '<button type="button" class="vts-sec-head" data-action="toggle-vts-section" data-key="' + esc(secKey) + '" aria-expanded="' + (secOpen ? 'true' : 'false') + '">' +
                '<div class="vts-sec-left">' +
                '<span class="badge ' + sec.badgeClass + '" style="padding:2px 8px;font-size:0.7rem">' + esc(sec.label) + '</span>' +
                '<span class="card-sub tnum">' + sec.items.length + ' mục</span>' +
                '</div>' +
                '<div class="vts-sec-right">' +
                '<strong class="tnum" style="font-size:0.84rem">' + esc(fmtMoney(sec.total)) + '</strong>' +
                '<span class="chevron-icon" aria-hidden="true">' + ICONS.chevronDown + '</span>' +
                '</div>' +
                '</button>' +
                '<div class="collapsible-panel ' + (secOpen ? 'is-open' : '') + '" data-collapsible="vts-section" aria-hidden="' + (secOpen ? 'false' : 'true') + '"' + (secOpen ? '' : ' inert') + '>' +
                '<div class="collapsible-inner">' +
                '<div class="vts-sec-body"><div class="sub-items-list">'
              );
              sec.items.forEach(function (sub) {
                const subTag = sub.installmentIndex > 0
                  ? '<span class="badge badge-cobalt" style="padding:1px 6px;font-size:0.66rem">Kỳ ' + sub.installmentIndex + '/' + (sub.totalInstallments || '?') + '</span>'
                  : '';
                html += (
                  '<div class="sub-item-row">' +
                  '<div class="row-main">' +
                  '<div class="row-title" style="font-size:0.8rem">' + esc(sub.title) + '</div>' +
                  '<div class="row-meta" style="font-size:0.7rem">' + subTag + (sub.note ? '<span>' + esc(sub.note) + '</span>' : '') + '</div>' +
                  '</div>' +
                  '<div class="row-right" style="gap:4px">' +
                  '<span class="row-amount tnum" style="font-size:0.8rem">' + esc(fmtMoney(sub.amount)) + '</span>' +
                  '<button type="button" class="icon-circle-btn icon-btn-sm" title="Sửa món" aria-label="Sửa món mua sắm" data-action="open-edit-sub-item" data-debt-id="' + esc(d.id) + '" data-sub-id="' + esc(sub.id) + '">' + ICONS.edit + '</button>' +
                  '<button type="button" class="icon-circle-btn icon-btn-sm icon-btn-danger" title="Xóa món" aria-label="Xóa món mua sắm" data-action="delete-sub-item" data-debt-id="' + esc(d.id) + '" data-sub-id="' + esc(sub.id) + '">' + ICONS.trash + '</button>' +
                  '</div>' +
                  '</div>'
                );
              });
              html += '</div></div></div></div></div>';
            });
            if (m.unallocated > 0) {
              html += (
                '<div class="sub-item-row muted-unalloc">' +
                '<div class="row-main">' +
                '<div class="row-title" style="font-size:0.79rem">Phần còn lại chưa tách chi tiết</div>' +
                '<div class="row-meta" style="font-size:0.69rem">Tự khớp để bằng tổng hóa đơn</div>' +
                '</div>' +
                '<div class="row-right" style="gap:6px">' +
                '<span class="row-amount tnum" style="font-size:0.8rem">' + esc(fmtMoney(m.unallocated)) + '</span>' +
                '</div>' +
                '</div>'
              );
            }
            html += '</div>';
          } else {
            html += '<div class="sub-items-list">';
            subs.forEach(function (sub) {
              const subTag = sub.isFee
                ? '<span class="badge badge-amber" style="padding:1px 6px;font-size:0.66rem">Phí 33k</span>'
                : (sub.installmentIndex > 0 ? '<span class="badge badge-cobalt" style="padding:1px 6px;font-size:0.66rem">Kỳ ' + sub.installmentIndex + '/' + (sub.totalInstallments || '?') + '</span>' : '');
              html += (
                '<div class="sub-item-row">' +
                '<button type="button" class="check-pill-btn chip-xs ' + (sub.paid ? 'paid' : '') + '" data-action="toggle-sub-item" data-debt-id="' + esc(d.id) + '" data-sub-id="' + esc(sub.id) + '" title="Đánh dấu trả món này" aria-label="Đánh dấu trả món ' + esc(sub.title) + '">' +
                (sub.paid ? ICONS.check : '<span class="sub-circle"></span>') +
                '</button>' +
                '<div class="row-main">' +
                '<div class="row-title ' + (sub.paid ? 'paid' : '') + '" style="font-size:0.8rem">' + esc(sub.title) + '</div>' +
                '<div class="row-meta" style="font-size:0.7rem">' + subTag + (sub.note ? '<span>' + esc(sub.note) + '</span>' : '') + '</div>' +
                '</div>' +
                '<div class="row-right" style="gap:4px">' +
                '<span class="row-amount tnum" style="font-size:0.8rem">' + esc(fmtMoney(sub.amount)) + '</span>' +
                '<button type="button" class="icon-circle-btn icon-btn-sm" title="Sửa món" aria-label="Sửa món mua sắm" data-action="open-edit-sub-item" data-debt-id="' + esc(d.id) + '" data-sub-id="' + esc(sub.id) + '">' + ICONS.edit + '</button>' +
                '<button type="button" class="icon-circle-btn icon-btn-sm icon-btn-danger" title="Xóa món" aria-label="Xóa món mua sắm" data-action="delete-sub-item" data-debt-id="' + esc(d.id) + '" data-sub-id="' + esc(sub.id) + '">' + ICONS.trash + '</button>' +
                '</div>' +
                '</div>'
              );
            });
            if (m.unallocated > 0) {
              html += (
                '<div class="sub-item-row muted-unalloc">' +
                '<div class="row-main">' +
                '<div class="row-title" style="font-size:0.79rem">Phần còn lại chưa tách chi tiết</div>' +
                '<div class="row-meta" style="font-size:0.69rem">Tự khớp để bằng tổng hóa đơn</div>' +
                '</div>' +
                '<div class="row-right" style="gap:6px">' +
                '<span class="row-amount tnum" style="font-size:0.8rem">' + esc(fmtMoney(m.unallocated)) + '</span>' +
                (!d.paid ? '<button type="button" class="chip-pill chip-xs" data-action="open-pay-partial" data-id="' + esc(d.id) + '">Trả 1 phần</button>' : '') +
                '</div>' +
                '</div>'
              );
            }
            html += '</div>';
          }

          if (pays.length > 0) {
            html += (
              '<div class="drawer-head" style="margin-top:10px"><span class="field-label">Lịch sử đã trả (' + pays.length + ')</span></div>' +
              '<div class="sub-items-list">' +
              pays.map(function (p) {
                return (
                  '<div class="payment-hist-row">' +
                  '<div class="row-main">' +
                  '<div class="row-title" style="font-size:0.78rem">' + esc(p.note || 'Trả nợ') + '</div>' +
                  '<div class="row-meta tnum" style="font-size:0.69rem">' + esc(fmtDateVi(p.date)) + ' · ' + (p.walletTarget === 'spendable' ? 'Ví Tiêu Xài' : 'Hũ Nợ') + '</div>' +
                  '</div>' +
                  '<div class="row-right" style="gap:6px">' +
                  '<span class="row-amount tnum text-emerald" style="font-size:0.8rem">-' + esc(fmtMoney(p.amount)) + '</span>' +
                  '<button type="button" class="chip-pill chip-xs" data-action="undo-debt-payment" data-debt-id="' + esc(d.id) + '" data-pay-id="' + esc(p.id) + '">' + ICONS.undo + ' Hoàn tác</button>' +
                  '</div>' +
                  '</div>'
                );
              }).join('') +
              '</div>'
            );
          }

          html += '</div></div></div>';

          html += '</div>';
        });

        html += '</div></div></div></section>';
      });
      html += '</div>';
    }

    html += '</article>';

    const summaryRows = evalRes.cashflowForecast.monthlyDebtSummary || [];
    if (summaryRows.length > 0) {
      html += (
        '<article class="glass-card debt-summary-card ' + (summaryOpen ? 'is-open' : '') + '">' +
        '<button type="button" class="debt-summary-toggle" data-action="toggle-debt-summary" aria-expanded="' + (summaryOpen ? 'true' : 'false') + '">' +
        '<div style="text-align:left">' +
        '<h2 class="card-title">Lịch trả nợ gộp theo tháng</h2>' +
        '<p class="card-sub tnum">' + summaryRows.length + ' tháng · Bao gồm cả khoản trả 1 phần &amp; dự kiến</p>' +
        '</div>' +
        '<span class="debt-summary-chev" aria-hidden="true">' + ICONS.chevronDown + '</span>' +
        '</button>' +
        '<div class="collapsible-panel ' + (summaryOpen ? 'is-open' : '') + '" data-collapsible="debt-summary" aria-hidden="' + (summaryOpen ? 'false' : 'true') + '"' + (summaryOpen ? '' : ' inert') + '>' +
        '<div class="collapsible-inner">' +
        '<table class="mini-table" style="margin-top:8px">' +
        '<thead><tr><th>Tháng</th><th>VTS</th><th>SPay</th><th>Vay</th><th>Khác</th><th>Tổng</th></tr></thead>' +
        '<tbody>' +
        summaryRows.map(function (m) {
          return (
            '<tr>' +
            '<td>' + esc(m.month) + '</td>' +
            '<td class="tnum">' + esc(fmtShortMoney(m.momoVts)) + '</td>' +
            '<td class="tnum">' + esc(fmtShortMoney(m.spaylater)) + '</td>' +
            '<td class="tnum">' + esc(fmtShortMoney(m.momoLoan)) + '</td>' +
            '<td class="tnum">' + esc(fmtShortMoney(m.other || 0)) + '</td>' +
            '<td class="tnum"><strong>' + esc(fmtShortMoney(m.total)) + '</strong></td>' +
            '</tr>'
          );
        }).join('') +
        '</tbody></table>' +
        '</div></div>' +
        '</article>'
      );
    }

    container.innerHTML = html;
  }

  global.TempoWalletUI = {
    renderWalletTab: renderWalletTab,
    renderDebtsTab: renderDebtsTab,
    calcSuggestedSplit: calcSuggestedSplit,
    fmtMoney: fmtMoney,
    fmtDateVi: fmtDateVi,
  };
})(typeof window !== 'undefined' ? window : globalThis);
