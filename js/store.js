(function (global) {
  'use strict';

  const STORAGE_KEY = 'tempo_state_v1';
  let memoryFallback = null;
  let currentState = null;
  const listeners = new Set();

  function buildBellSlots(morningStart, afternoonStart, durationMin, breakMin) {
    const bells = [];
    const step = durationMin + breakMin;
    for (let p = 1; p <= 6; p += 1) {
      const start = morningStart + (p - 1) * step;
      bells.push({ period: p, startMin: start, endMin: start + durationMin });
    }
    for (let p = 7; p <= 15; p += 1) {
      const start = afternoonStart + (p - 7) * step;
      bells.push({ period: p, startMin: start, endMin: start + durationMin });
    }
    return bells;
  }

  const BELL_PRESETS = [
    {
      id: 'vn-uni-50-0700',
      name: 'ĐH 50p (Tiết 1: 07:00)',
      description: '50 phút học / 5 phút nghỉ · Chiều 12:55',
      bells: function () { return buildBellSlots(7 * 60, 12 * 60 + 55, 50, 5); },
    },
    {
      id: 'vn-uni-50-0645',
      name: 'ĐH 50p (Tiết 1: 06:45)',
      description: '50 phút học / 5 phút nghỉ · Chiều 12:45',
      bells: function () { return buildBellSlots(6 * 60 + 45, 12 * 60 + 45, 50, 5); },
    },
    {
      id: 'vn-uni-50-0730',
      name: 'ĐH 50p (Tiết 1: 07:30)',
      description: '50 phút học / 5 phút nghỉ · Chiều 13:00',
      bells: function () { return buildBellSlots(7 * 60 + 30, 13 * 60, 50, 5); },
    },
    {
      id: 'vn-45-0700',
      name: 'THPT / CĐ 45p (Tiết 1: 07:00)',
      description: '45 phút học / 5 phút nghỉ · Chiều 13:00',
      bells: function () { return buildBellSlots(7 * 60, 13 * 60, 45, 5); },
    },
  ];

  const EVENT_CATEGORIES = [
    { id: 'exam', name: 'Lịch thi', color: '#dc2626', defaultBlocksShift: true },
    { id: 'study', name: 'Học thêm', color: '#2563eb', defaultBlocksShift: true },
    { id: 'meeting', name: 'Họp / CLB', color: '#7c3aed', defaultBlocksShift: true },
    { id: 'personal', name: 'Cá nhân', color: '#059669', defaultBlocksShift: false },
    { id: 'health', name: 'Sức khỏe', color: '#0891b2', defaultBlocksShift: false },
    { id: 'deadline', name: 'Hẹn / Deadline', color: '#d97706', defaultBlocksShift: false },
  ];

  function defaultBellSchedule() {
    return BELL_PRESETS[0].bells();
  }

  function getBellPresets() {
    return BELL_PRESETS.map(function (p) {
      return { id: p.id, name: p.name, description: p.description, bells: p.bells() };
    });
  }

  function getEventCategories() {
    return EVENT_CATEGORIES.map(function (c) { return Object.assign({}, c); });
  }

  function defaultExpenseCategories() {
    return [
      { id: 'food', name: 'Ăn uống', color: '#f97316' },
      { id: 'drink', name: 'Cafe / Nước', color: '#06b6d4' },
      { id: 'transport', name: 'Đi lại / Xăng', color: '#3b82f6' },
      { id: 'study', name: 'Học tập', color: '#8b5cf6' },
      { id: 'shopping', name: 'Mua sắm', color: '#ec4899' },
      { id: 'health', name: 'Sức khỏe', color: '#10b981' },
      { id: 'bill', name: 'Hóa đơn / Dịch vụ', color: '#eab308' },
      { id: 'other', name: 'Khác', color: '#64748b' },
    ];
  }

  function fmtHmSimple(min) {
    const m = ((Number(min) % 1440) + 1440) % 1440;
    return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  }

  function calcShiftPay(r) {
    if (!r) return 0;
    const payMode = r.payMode === 'hourly' ? 'hourly' : 'fixed';
    const hourlyRate = Math.max(0, Math.round(Number(r.hourlyRate) || 0));
    if (payMode === 'hourly' && hourlyRate > 0) {
      const sMin = Number(r.startMin) || 0;
      const eMin = Number(r.endMin) || 0;
      const mins = Math.max(0, eMin - sMin);
      return Math.floor((mins * hourlyRate + 30) / 60);
    }
    return Math.max(0, Math.round(Number(r.pay) || 0));
  }

  function normalizeShiftRate(r) {
    const startMin = Number(r && r.startMin);
    const endMin = Number(r && r.endMin);
    const safeStart = Number.isFinite(startMin) ? Math.max(0, Math.min(1439, Math.round(startMin))) : 480;
    const safeEnd = Number.isFinite(endMin) ? Math.max(safeStart, Math.min(2880, Math.round(endMin))) : safeStart + 240;
    const payMode = r && r.payMode === 'hourly' ? 'hourly' : 'fixed';
    const hourlyRate = Math.max(0, Math.round(Number(r && r.hourlyRate) || 0));
    const basePay = Math.max(0, Math.round(Number(r && r.pay) || 0));
    const code = String((r && r.code) || 'CA').trim().toUpperCase().slice(0, 12);
    const rawLabel = r && r.label ? String(r.label).trim() : '';
    const label = rawLabel || (fmtHmSimple(safeStart) + '–' + fmtHmSimple(safeEnd));
    const norm = {
      code: code,
      label: label,
      startMin: safeStart,
      endMin: safeEnd,
      payMode: payMode,
      hourlyRate: hourlyRate,
      pay: basePay,
    };
    norm.pay = calcShiftPay(norm);
    return norm;
  }

  function normalizeDateList(arr) {
    if (!Array.isArray(arr)) return [];
    const seen = new Set();
    arr.forEach(function (v) {
      const s = String(v || '').trim();
      if (isValidYmd(s)) seen.add(s);
    });
    return Array.from(seen).sort();
  }

  function normalizeSessionNotes(obj) {
    const out = {};
    if (!obj || typeof obj !== 'object') return out;
    Object.keys(obj).forEach(function (k) {
      const key = String(k || '').trim();
      if (!isValidYmd(key)) return;
      const val = String(obj[k] == null ? '' : obj[k]).trim().slice(0, 240);
      if (val) out[key] = val;
    });
    return out;
  }

  function normalizeCourse(c, fallbackDate, idx) {
    const raw = c && typeof c === 'object' ? c : {};
    const fb = isValidYmd(fallbackDate) ? fallbackDate : todayYmd();
    const startP = Math.min(15, Math.max(1, Math.round(Number(raw.startPeriod) || 1)));
    const endP = Math.min(15, Math.max(startP, Math.round(Number(raw.endPeriod) || startP)));
    const rawStart = String(raw.startDate || '').trim();
    const startDate = isValidYmd(rawStart) ? rawStart : fb;
    const rawEnd = String(raw.endDate || '').trim();
    const endDate = isValidYmd(rawEnd) ? (rawEnd < startDate ? startDate : rawEnd) : startDate;
    return {
      id: String(raw.id || makeId('crs-' + (idx || 0))),
      name: String(raw.name || 'Môn học').trim() || 'Môn học',
      code: String(raw.code || '').trim(),
      weekday: Math.min(7, Math.max(1, Math.round(Number(raw.weekday) || 1))),
      startPeriod: startP,
      endPeriod: endP,
      room: String(raw.room || '').trim(),
      startDate: startDate,
      endDate: endDate,
      excludedDates: normalizeDateList(raw.excludedDates),
      sessionNotes: normalizeSessionNotes(raw.sessionNotes),
      hideFromFamily: Boolean(raw.hideFromFamily),
    };
  }

  function normalizeCustomEvent(ev, fallbackDate) {
    const catIds = EVENT_CATEGORIES.map(function (c) { return c.id; });
    const rawCat = String((ev && ev.category) || 'personal').trim();
    const cat = catIds.indexOf(rawCat) >= 0 ? rawCat : 'personal';
    const catMeta = EVENT_CATEGORIES.find(function (c) { return c.id === cat; });
    const repRaw = String((ev && ev.repeat) || 'none').trim();
    const repeat = (repRaw === 'weekly' || repRaw === 'monthly') ? repRaw : 'none';
    const dateStr = ev && typeof ev.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(ev.date)
      ? ev.date
      : (fallbackDate || todayYmd());
    const endDateStr = ev && typeof ev.endDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(ev.endDate)
      ? ev.endDate
      : null;
    const rawWds = Array.isArray(ev && ev.weekdays) ? ev.weekdays : [];
    const wdSet = new Set();
    rawWds.forEach(function (w) {
      const n = Math.round(Number(w));
      if (n >= 1 && n <= 7) wdSet.add(n);
    });
    const weekdays = Array.from(wdSet).sort(function (a, b) { return a - b; });
    const allDay = !!(ev && ev.allDay);
    const startMin = Math.max(0, Math.min(1439, Math.round(Number(ev && ev.startMin) || 0)));
    const endMinRaw = Math.round(Number(ev && ev.endMin) || startMin + 60);
    const endMin = Math.max(startMin, Math.min(1440, endMinRaw));
    const blocksShift = ev && typeof ev.blocksShift === 'boolean'
      ? ev.blocksShift
      : (catMeta ? catMeta.defaultBlocksShift : false);
    return {
      id: String((ev && ev.id) || makeId('ev')),
      title: String((ev && ev.title) || 'Sự kiện').trim(),
      category: cat,
      date: dateStr,
      endDate: endDateStr,
      repeat: repeat,
      weekdays: weekdays,
      allDay: allDay,
      startMin: allDay ? 0 : startMin,
      endMin: allDay ? 0 : endMin,
      location: String((ev && ev.location) || '').trim(),
      note: String((ev && ev.note) || '').trim(),
      blocksShift: blocksShift,
      excludedDates: normalizeDateList(ev && ev.excludedDates),
      sessionNotes: normalizeSessionNotes(ev && ev.sessionNotes),
      hideFromFamily: Boolean(ev && ev.hideFromFamily),
    };
  }

  function defaultShiftRates() {
    return [
      { code: 'S06', label: '06:00–15:00', startMin: 360, endMin: 900, pay: 260000, payMode: 'fixed', hourlyRate: 0 },
      { code: 'S10', label: '10:00–19:00', startMin: 600, endMin: 1140, pay: 260000, payMode: 'fixed', hourlyRate: 0 },
      { code: 'S11', label: '11:00–20:00', startMin: 660, endMin: 1200, pay: 260000, payMode: 'fixed', hourlyRate: 0 },
      { code: 'S13', label: '13:00–22:00', startMin: 780, endMin: 1320, pay: 260000, payMode: 'fixed', hourlyRate: 0 },
      { code: 'S15', label: '15:00–00:00', startMin: 900, endMin: 1440, pay: 275000, payMode: 'fixed', hourlyRate: 0 },
      { code: 'S17', label: '17:00–24:00', startMin: 1020, endMin: 1440, pay: 220000, payMode: 'fixed', hourlyRate: 0 },
      { code: 'S22', label: '22:00–06:00', startMin: 1320, endMin: 1800, pay: 320000, payMode: 'fixed', hourlyRate: 0 },
    ];
  }

  function isValidYmd(s) {
    return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s.trim());
  }

  function todayYmd() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + d;
  }

  function nowTimeHm() {
    const now = new Date();
    const h = String(now.getHours()).padStart(2, '0');
    const m = String(now.getMinutes()).padStart(2, '0');
    return h + ':' + m;
  }

  function normalizeTimeHm(val, fallback) {
    const s = String(val || '').trim();
    if (/^\d{2}:\d{2}$/.test(s)) return s;
    return fallback != null ? fallback : '';
  }

  function sortTransactionsDesc(list) {
    if (!Array.isArray(list)) return [];
    list.sort(function (a, b) {
      const dateCmp = String(b && b.date || '').localeCompare(String(a && a.date || ''));
      if (dateCmp !== 0) return dateCmp;
      const timeCmp = String(b && b.time || '').localeCompare(String(a && a.time || ''));
      if (timeCmp !== 0) return timeCmp;
      return (Number(b && b.createdAt) || 0) - (Number(a && a.createdAt) || 0);
    });
    return list;
  }

  function addDaysYmd(ymd, delta) {
    const p = String(ymd || todayYmd()).split('-').map(Number);
    const d = new Date(p[0], p[1] - 1, p[2] + delta);
    return (
      d.getFullYear() +
      '-' +
      String(d.getMonth() + 1).padStart(2, '0') +
      '-' +
      String(d.getDate()).padStart(2, '0')
    );
  }

  function addMonthsSameDayYmd(ymd, months) {
    const p = String(ymd || todayYmd()).split('-').map(Number);
    const baseYear = p[0];
    const baseMonth = p[1] - 1 + months;
    const targetYear = baseYear + Math.floor(baseMonth / 12);
    const targetMonthIdx = ((baseMonth % 12) + 12) % 12;
    const maxDay = new Date(targetYear, targetMonthIdx + 1, 0).getDate();
    const targetDay = Math.min(p[2], maxDay);
    return (
      targetYear +
      '-' +
      String(targetMonthIdx + 1).padStart(2, '0') +
      '-' +
      String(targetDay).padStart(2, '0')
    );
  }

  function addCycleDateYmd(ymd, cycle, stepIndex) {
    if (stepIndex <= 0 || cycle === 'once') return ymd;
    if (cycle === 'weekly') return addDaysYmd(ymd, stepIndex * 7);
    if (cycle === 'biweekly') return addDaysYmd(ymd, stepIndex * 14);
    return addMonthsSameDayYmd(ymd, stepIndex);
  }

  function normalizeSubItem(raw, idx, fallbackSubKind) {
    const s = raw && typeof raw === 'object' ? raw : {};
    let subKind = String(s.subKind || '').trim();
    if (subKind !== 'installment' && subKind !== 'postpaid' && subKind !== 'fee') {
      if (s.isFee || /phí dịch vụ/i.test(String(s.title || ''))) {
        subKind = 'fee';
      } else if (fallbackSubKind === 'installment' || fallbackSubKind === 'postpaid' || fallbackSubKind === 'fee') {
        subKind = fallbackSubKind;
      } else if ((Number(s.installmentIndex) || 0) > 0 || (Number(s.totalInstallments) || 0) > 1) {
        subKind = 'installment';
      } else {
        subKind = 'postpaid';
      }
    }
    return {
      id: String(s.id || makeId('sub-' + (idx || 0))),
      title: String(s.title || 'Khoản mua sắm').trim() || 'Khoản mua sắm',
      amount: Math.max(0, Math.round(Number(s.amount) || 0)),
      paid: Boolean(s.paid),
      subKind: subKind,
      principal: Math.max(0, Math.round(Number(s.principal) || 0)),
      interestRate: Math.max(0, Number(s.interestRate) || 0),
      interestType: String(s.interestType || 'none'),
      installmentIndex: Math.max(0, Math.round(Number(s.installmentIndex) || 0)),
      totalInstallments: Math.max(0, Math.round(Number(s.totalInstallments) || 0)),
      groupId: String(s.groupId || ''),
      note: String(s.note || ''),
      isFee: subKind === 'fee' || Boolean(s.isFee),
    };
  }

  function normalizePayment(raw, idx) {
    const p = raw && typeof raw === 'object' ? raw : {};
    return {
      id: String(p.id || makeId('pay-' + (idx || 0))),
      date: String(p.date || todayYmd()),
      time: normalizeTimeHm(p.time, ''),
      amount: Math.max(0, Math.round(Number(p.amount) || 0)),
      walletTarget: p.walletTarget === 'spendable' ? 'spendable' : 'vault',
      method: p.method === 'cash' ? 'cash' : 'bank',
      fromVault: Math.max(0, Math.round(Number(p.fromVault) || 0)),
      fromSpendable: Math.max(0, Math.round(Number(p.fromSpendable) || 0)),
      subItemId: p.subItemId ? String(p.subItemId) : null,
      note: String(p.note || ''),
    };
  }

  function normalizeDebt(raw, idx) {
    const d = raw && typeof raw === 'object' ? raw : {};
    const source = String(d.source || 'other');
    let debtSubtype = String(d.debtSubtype || d.vtsKind || '');
    if (source === 'momo_vts' && !debtSubtype) {
      if (String(d.id || '').indexOf('fee') !== -1 || /phí dịch vụ/i.test(String(d.title || ''))) {
        debtSubtype = 'fee';
      } else if (String(d.id || '').indexOf('postpaid') !== -1 || /trả sau/i.test(String(d.title || ''))) {
        debtSubtype = 'postpaid';
      } else {
        debtSubtype = 'installment';
      }
    }
    const fallbackSubKind = (source === 'momo_vts' && debtSubtype !== 'unified') ? debtSubtype : '';
    const subItems = Array.isArray(d.subItems)
      ? d.subItems.map(function (s, sIdx) { return normalizeSubItem(s, sIdx, fallbackSubKind); })
      : [];
    const payments = Array.isArray(d.payments) ? d.payments.map(normalizePayment) : [];
    const subSum = subItems.reduce(function (sum, s) { return sum + s.amount; }, 0);
    const amount = Math.max(0, Math.round(Number(d.amount) || 0), subSum);
    const paid = Boolean(d.paid);
    let paidAmount = Math.max(0, Math.round(Number(d.paidAmount) || 0));
    if (paid && paidAmount === 0) {
      paidAmount = amount;
    }
    if (paidAmount > amount) {
      paidAmount = amount;
    }
    return {
      id: String(d.id || makeId('debt-' + (idx || 0))),
      source: source,
      debtSubtype: debtSubtype,
      vtsKind: debtSubtype,
      title: String(d.title || 'Khoản nợ').trim() || 'Khoản nợ',
      dueDate: String(d.dueDate || todayYmd()),
      amount: amount,
      paid: paid || (amount > 0 && paidAmount >= amount),
      paidAmount: paid ? amount : paidAmount,
      isPlanned: Boolean(d.isPlanned),
      principal: Math.max(0, Math.round(Number(d.principal) || 0)),
      interestRate: Math.max(0, Number(d.interestRate) || 0),
      interestType: String(d.interestType || 'none'),
      feePerPeriod: Math.max(0, Math.round(Number(d.feePerPeriod) || 0)),
      cycle: String(d.cycle || 'once'),
      installmentIndex: Math.max(0, Math.round(Number(d.installmentIndex) || 0)),
      totalInstallments: Math.max(0, Math.round(Number(d.totalInstallments) || 0)),
      groupId: String(d.groupId || ''),
      note: String(d.note || ''),
      disburseTxId: d.disburseTxId ? String(d.disburseTxId) : null,
      subItems: subItems,
      payments: payments,
    };
  }

  function makeId(prefix) {
    return prefix + '-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6);
  }

  function defaultDebtSources() {
    return [
      { id: 'momo_vts', label: 'MoMo VTS', color: '#a50064', hidden: false },
      { id: 'spaylater', label: 'SPayLater', color: '#ea580c', hidden: false },
      { id: 'momo_loan', label: 'Gói vay trả góp', color: '#6366f1', hidden: false },
      { id: 'other', label: 'Khác / Trả sau', color: '#64748b', hidden: false },
    ];
  }

  function defaultPaySchedule() {
    return {
      mode: 'weekly',
      paydayWeekday: 4,
      settleOffsetDays: 10,
      biweeklyAnchor: '',
      monthlyDay: 5,
      salaryMode: 'shifts',
      fixedAmount: 0,
    };
  }

  function defaultWalletLabels() {
    return {
      spendable: 'Ví Tiêu Xài',
      vault: 'Hũ Nợ',
    };
  }

  function normalizePaySchedule(raw) {
    const base = defaultPaySchedule();
    if (!raw || typeof raw !== 'object') return base;
    const mode = ['weekly', 'biweekly', 'monthly', 'none'].indexOf(raw.mode) !== -1 ? raw.mode : 'weekly';
    const paydayWeekday = Math.min(7, Math.max(1, Math.round(Number(raw.paydayWeekday) || 4)));
    const rawOffset = Math.round(raw.settleOffsetDays != null ? Number(raw.settleOffsetDays) : (mode === 'biweekly' ? 14 : 10));
    const minOffset = mode === 'biweekly' ? 14 : 0;
    const settleOffsetDays = Math.min(60, Math.max(minOffset, rawOffset));
    const biweeklyAnchor = typeof raw.biweeklyAnchor === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.biweeklyAnchor)
      ? raw.biweeklyAnchor : '';
    const monthlyDay = Math.min(31, Math.max(1, Math.round(Number(raw.monthlyDay) || 5)));
    const salaryMode = raw.salaryMode === 'fixed' ? 'fixed' : 'shifts';
    const fixedAmount = Math.max(0, Math.round(Number(raw.fixedAmount) || 0));
    return {
      mode: mode,
      paydayWeekday: paydayWeekday,
      settleOffsetDays: settleOffsetDays,
      biweeklyAnchor: biweeklyAnchor,
      monthlyDay: monthlyDay,
      salaryMode: salaryMode,
      fixedAmount: fixedAmount,
    };
  }

  function normalizeRecurringIncome(raw) {
    const r = raw && typeof raw === 'object' ? raw : {};
    const cycle = r.cycle === 'weekly' ? 'weekly' : 'monthly';
    const maxDay = cycle === 'weekly' ? 7 : 31;
    const day = Math.min(maxDay, Math.max(1, Math.round(Number(r.day) || 1)));
    return {
      id: String(r.id || makeId('rec')),
      name: String(r.name || 'Thu nhập định kỳ').trim(),
      amount: Math.max(0, Math.round(Number(r.amount) || 0)),
      cycle: cycle,
      day: day,
      targetWallet: r.targetWallet === 'vault' ? 'vault' : 'spendable',
      enabled: r.enabled !== false,
    };
  }

  function normalizeDebtSource(raw) {
    const r = raw && typeof raw === 'object' ? raw : {};
    const id = String(r.id || makeId('src')).trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_');
    const color = /^#[0-9a-fA-F]{6}$/.test(String(r.color || '')) ? String(r.color) : '#64748b';
    return {
      id: id || makeId('src'),
      label: String(r.label || id || 'Nguồn khác').trim(),
      color: color,
      hidden: Boolean(r.hidden),
    };
  }

  function normalizeWalletLabels(raw) {
    const base = defaultWalletLabels();
    if (!raw || typeof raw !== 'object') return base;
    return {
      spendable: String(raw.spendable || base.spendable).trim() || base.spendable,
      vault: String(raw.vault || base.vault).trim() || base.vault,
    };
  }

  function createEmptyState() {
    return {
      useRealTime: true,
      today: todayYmd(),
      wallets: {
        spendableBalance: 0,
        debtVaultBalance: 0,
        cashBalance: 0,
        bankBalance: 0,
      },
      walletLabels: defaultWalletLabels(),
      enableDebtTracking: true,
      paySchedule: defaultPaySchedule(),
      recurringIncomes: [],
      debtSources: defaultDebtSources(),
      budgetConfig: {
        weeklyExpectedWage: null,
        weeklyLivingBudget: 350000,
        peakCutUntil: null,
        peakWeeklyLivingBudget: null,
        safetyFloor: 300000,
        noelBudget: 0,
        noelDate: '',
        tetMomBudget: 0,
        tetMomDate: '',
        customFunds: [],
      },
      momoLoan: {
        enabled: false,
        packageName: 'Gói vay trả góp',
        principal: 5000000,
        months: 5,
        monthlyPayment: 1240000,
        disburseDate: todayYmd(),
        disbursed: false,
        disburseTarget: 'vault',
        disburseMethod: 'bank',
        disburseTxId: null,
        paidInstallments: [],
      },
      debts: [],
      shiftRates: defaultShiftRates(),
      bellSchedule: defaultBellSchedule(),
      bellPresetId: 'vn-uni-50-0700',
      schoolPortalUrl: '',
      courses: [],
      customEvents: [],
      enableShiftWork: true,
      weeklyShiftTemplate: [null, null, null, null, null, null, null],
      shiftOverrides: {},
      paydayOverrides: [],
      transactions: [],
      appliedWidgetActionIds: [],
      customCategories: [],
      viewWeekMonday: null,
    };
  }

  function normalizeBudgetConfig(rawBc, baseBc) {
    const bc = Object.assign({}, baseBc, rawBc || {});
    const wage = bc.weeklyExpectedWage;
    bc.weeklyExpectedWage = wage == null || wage === '' || !Number.isFinite(Number(wage))
      ? null
      : Math.max(0, Math.round(Number(wage)));
    if (Array.isArray(rawBc && rawBc.customFunds)) {
      bc.customFunds = rawBc.customFunds.map(function (f) {
        return {
          id: String(f.id || makeId('fund')),
          name: String(f.name || 'Quỹ mới'),
          targetAmount: Math.max(0, Math.round(Number(f.targetAmount) || 0)),
          targetDate: String(f.targetDate || todayYmd()),
        };
      });
    } else {
      const migrated = [];
      if (Number(bc.noelBudget) > 0) {
        migrated.push({
          id: 'noel',
          name: 'Quỹ Noel',
          targetAmount: Math.round(Number(bc.noelBudget)),
          targetDate: bc.noelDate || '2026-12-24',
        });
      }
      if (Number(bc.tetMomBudget) > 0) {
        migrated.push({
          id: 'tet_mom',
          name: 'Quỹ Tết & Gửi mẹ',
          targetAmount: Math.round(Number(bc.tetMomBudget)),
          targetDate: bc.tetMomDate || '2027-02-03',
        });
      }
      bc.customFunds = migrated;
    }
    return bc;
  }

  function mergeMomoVtsMonthlyDebts(debts) {
    const list = Array.isArray(debts) ? debts : [];
    const groupsByYm = {};
    list.forEach(function (d, idx) {
      if (!d.isPlanned && d.source === 'momo_vts' && d.dueDate && /^\d{4}-\d{2}/.test(d.dueDate)) {
        const ym = d.dueDate.slice(0, 7);
        if (!groupsByYm[ym]) groupsByYm[ym] = [];
        groupsByYm[ym].push({ item: d, idx: idx });
      }
    });

    const out = [];
    const emittedYms = {};
    list.forEach(function (d) {
      if (d.isPlanned || d.source !== 'momo_vts' || !d.dueDate || !/^\d{4}-\d{2}/.test(d.dueDate)) {
        out.push(d);
        return;
      }
      const ym = d.dueDate.slice(0, 7);
      if (emittedYms[ym]) return;
      emittedYms[ym] = true;

      const entries = groupsByYm[ym] || [];
      if (entries.length === 0) return;

      let primary = entries.find(function (e) { return /^vts-\d{4}-\d{2}$/.test(e.item.id); });
      if (!primary) primary = entries.find(function (e) { return e.item.debtSubtype === 'installment' || e.item.debtSubtype === 'unified'; });
      if (!primary) primary = entries[0];
      const base = Object.assign({}, primary.item);

      const mergedSubs = [];
      let hasFeeItem = false;
      let droppedDuplicateFeeAmount = 0;
      const mergedPayments = [];
      const seenPayIds = {};
      let sumTotals = 0;
      let sumPaid = 0;

      entries.forEach(function (e) {
        const cur = e.item;
        const curTotal = Math.max(0, Math.round(Number(cur.amount) || 0));
        const curPaid = cur.paid ? curTotal : Math.min(curTotal, Math.max(0, Math.round(Number(cur.paidAmount) || 0)));
        sumTotals += curTotal;
        sumPaid += curPaid;

        if (Array.isArray(cur.payments)) {
          cur.payments.forEach(function (p) {
            if (!p || !p.id || seenPayIds[p.id]) return;
            seenPayIds[p.id] = true;
            mergedPayments.push(p);
          });
        }

        const curFallbackKind = (cur.debtSubtype && cur.debtSubtype !== 'unified') ? cur.debtSubtype : 'postpaid';
        if (Array.isArray(cur.subItems) && cur.subItems.length > 0) {
          cur.subItems.forEach(function (s, sIdx) {
            const norm = normalizeSubItem(s, sIdx, curFallbackKind);
            if (norm.subKind === 'fee') {
              if (hasFeeItem && norm.amount === 33000) {
                droppedDuplicateFeeAmount += 33000;
                return;
              }
              hasFeeItem = true;
            }
            mergedSubs.push(norm);
          });
        } else if (curTotal > 0) {
          if (curFallbackKind === 'fee') {
            if (hasFeeItem && curTotal === 33000) {
              droppedDuplicateFeeAmount += 33000;
              return;
            }
            hasFeeItem = true;
          }
          mergedSubs.push(normalizeSubItem({
            id: makeId('sub-migrated-' + curFallbackKind),
            title: cur.title,
            amount: curTotal,
            paid: cur.paid,
            subKind: curFallbackKind,
            isFee: curFallbackKind === 'fee',
            note: cur.note || '',
          }, 0, curFallbackKind));
        }
      });

      const subSum = mergedSubs.reduce(function (s, x) { return s + x.amount; }, 0);
      const adjustedSumTotals = Math.max(0, sumTotals - droppedDuplicateFeeAmount);
      const finalAmount = Math.max(adjustedSumTotals, subSum);
      const finalPaidAmt = Math.min(finalAmount, sumPaid);
      const mmYyyy = ym.slice(5, 7) + '/' + ym.slice(0, 4);
      const defaultTitle = 'MoMo VTS · ' + mmYyyy;
      const existingTitle = String(base.title || '').trim();
      const keepCustomTitle =
        entries.length === 1
          ? Boolean(existingTitle)
          : (primary.item.debtSubtype === 'unified' && Boolean(existingTitle));

      base.title = keepCustomTitle ? existingTitle : defaultTitle;
      base.debtSubtype = 'unified';
      base.vtsKind = 'unified';
      base.subItems = mergedSubs;
      base.payments = mergedPayments;
      base.amount = finalAmount;
      base.paidAmount = finalPaidAmt;
      base.paid = finalAmount > 0 && finalPaidAmt >= finalAmount;
      out.push(base);
    });
    return out;
  }

  function normalizeState(raw) {
    const base = createEmptyState();
    if (!raw || typeof raw !== 'object') return base;
    const useRealTime = raw.useRealTime !== false;
    const effectiveToday = useRealTime
      ? todayYmd()
      : (typeof raw.today === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.today) ? raw.today : base.today);
    const rw = raw.wallets && typeof raw.wallets === 'object' ? raw.wallets : {};
    const spendableBal = Math.max(0, Math.round(Number(rw.spendableBalance) || 0));
    const vaultBal = Math.max(0, Math.round(Number(rw.debtVaultBalance) || 0));
    const hasChannelFields = rw.cashBalance != null || rw.bankBalance != null;
    const cashBal = hasChannelFields ? Math.max(0, Math.round(Number(rw.cashBalance) || 0)) : 0;
    const bankBal = hasChannelFields ? Math.max(0, Math.round(Number(rw.bankBalance) || 0)) : (spendableBal + vaultBal);
    return {
      useRealTime: useRealTime,
      today: effectiveToday,
      wallets: {
        spendableBalance: spendableBal,
        debtVaultBalance: vaultBal,
        cashBalance: cashBal,
        bankBalance: bankBal,
      },
      walletLabels: normalizeWalletLabels(raw.walletLabels),
      enableDebtTracking: raw.enableDebtTracking !== false,
      paySchedule: normalizePaySchedule(raw.paySchedule),
      recurringIncomes: Array.isArray(raw.recurringIncomes)
        ? raw.recurringIncomes.map(normalizeRecurringIncome)
        : [],
      debtSources: Array.isArray(raw.debtSources) && raw.debtSources.length
        ? raw.debtSources.map(normalizeDebtSource)
        : defaultDebtSources(),
      budgetConfig: normalizeBudgetConfig(raw.budgetConfig, base.budgetConfig),
      momoLoan: Object.assign({}, base.momoLoan, raw.momoLoan || {}, {
        packageName: (raw.momoLoan && typeof raw.momoLoan.packageName === 'string' && raw.momoLoan.packageName.trim())
          ? raw.momoLoan.packageName.trim()
          : 'Gói vay trả góp',
        disburseTarget: raw.momoLoan && raw.momoLoan.disburseTarget === 'spendable' ? 'spendable' : 'vault',
        disburseMethod: raw.momoLoan && raw.momoLoan.disburseMethod === 'cash' ? 'cash' : 'bank',
        disburseTxId: raw.momoLoan && raw.momoLoan.disburseTxId ? String(raw.momoLoan.disburseTxId) : null,
        paidInstallments: Array.isArray(raw.momoLoan && raw.momoLoan.paidInstallments)
          ? raw.momoLoan.paidInstallments.map(Number)
          : [],
      }),
      debts: mergeMomoVtsMonthlyDebts(Array.isArray(raw.debts) ? raw.debts.map(normalizeDebt) : []),
      shiftRates: (Array.isArray(raw.shiftRates) && raw.shiftRates.length
        ? raw.shiftRates
        : base.shiftRates).map(normalizeShiftRate),
      bellSchedule: Array.isArray(raw.bellSchedule) && raw.bellSchedule.length ? raw.bellSchedule : base.bellSchedule,
      bellPresetId: typeof raw.bellPresetId === 'string' && raw.bellPresetId ? raw.bellPresetId : base.bellPresetId,
      schoolPortalUrl: typeof raw.schoolPortalUrl === 'string' ? raw.schoolPortalUrl.trim() : '',
      courses: Array.isArray(raw.courses)
        ? raw.courses.map(function (c, idx) { return normalizeCourse(c, effectiveToday, idx); })
        : [],
      customEvents: Array.isArray(raw.customEvents)
        ? raw.customEvents.map(function (ev) { return normalizeCustomEvent(ev, effectiveToday); })
        : [],
      enableShiftWork: raw.enableShiftWork !== false,
      weeklyShiftTemplate: Array.isArray(raw.weeklyShiftTemplate) && raw.weeklyShiftTemplate.length === 7
        ? raw.weeklyShiftTemplate
        : base.weeklyShiftTemplate,
      shiftOverrides: raw.shiftOverrides && typeof raw.shiftOverrides === 'object' ? raw.shiftOverrides : {},
      paydayOverrides: Array.isArray(raw.paydayOverrides)
        ? raw.paydayOverrides.filter(function (p) { return p && isValidYmd(p.payday); })
        : [],
      transactions: Array.isArray(raw.transactions) ? raw.transactions : [],
      appliedWidgetActionIds: Array.isArray(raw.appliedWidgetActionIds)
        ? raw.appliedWidgetActionIds.filter(function (id) { return typeof id === 'string' && id.length; }).slice(-500)
        : [],
      customCategories: Array.isArray(raw.customCategories)
        ? raw.customCategories.map(function (c) {
          return {
            id: String(c.id || makeId('cat')),
            name: String(c.name || 'Mục mới').trim(),
            color: String(c.color || '#6366f1'),
          };
        })
        : [],
      viewWeekMonday: typeof raw.viewWeekMonday === 'string' ? raw.viewWeekMonday : null,
    };
  }

  function readStorage() {
    try {
      if (typeof localStorage !== 'undefined') {
        return localStorage.getItem(STORAGE_KEY);
      }
    } catch (_) {}
    return memoryFallback;
  }

  function writeStorage(str, requirePersistent) {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_KEY, str);
      } else if (requirePersistent) {
        throw new Error('Bộ nhớ cục bộ chưa sẵn sàng.');
      }
    } catch (err) {
      if (requirePersistent) throw err;
    }
    memoryFallback = str;
  }

  function notify() {
    const snap = getState();
    listeners.forEach(function (fn) {
      try { fn(snap); } catch (err) { console.error(err); }
    });
  }

  function load() {
    const raw = readStorage();
    if (!raw) {
      currentState = createEmptyState();
      return currentState;
    }
    try {
      const parsed = JSON.parse(raw);
      const normalized = normalizeState(parsed);
      if (normalized.useRealTime && parsed && parsed.today && parsed.today !== normalized.today) {
        normalized.viewWeekMonday = null;
        writeStorage(JSON.stringify(normalized));
      }
      currentState = normalized;
    } catch (_) {
      currentState = createEmptyState();
    }
    return currentState;
  }

  function save(nextState, requirePersistent = !!global.TempoNative || typeof localStorage !== 'undefined') {
    const normalized = normalizeState(nextState);
    writeStorage(JSON.stringify(normalized), requirePersistent === true);
    currentState = normalized;
    notify();
    return currentState;
  }

  function getState() {
    if (!currentState) load();
    return JSON.parse(JSON.stringify(currentState));
  }

  function subscribe(fn) {
    listeners.add(fn);
    return function () { listeners.delete(fn); };
  }

  function importJsonText(text) {
    const parsed = JSON.parse(String(text || ''));
    if (!parsed || typeof parsed !== 'object' || !parsed.wallets || !Array.isArray(parsed.debts) || !parsed.budgetConfig) {
      throw new Error('Tệp JSON không đúng định dạng dữ liệu Tempo (thiếu wallets, debts hoặc budgetConfig).');
    }
    parsed.useRealTime = true;
    parsed.today = todayYmd();
    parsed.viewWeekMonday = null;
    return save(parsed);
  }

  function syncRealTimeClock() {
    if (!currentState) load();
    if (!currentState.useRealTime) {
      return { changed: false, today: currentState.today };
    }
    const realToday = todayYmd();
    if (currentState.today !== realToday) {
      const oldToday = currentState.today;
      currentState.today = realToday;
      currentState.viewWeekMonday = null;
      writeStorage(JSON.stringify(currentState));
      notify();
      return { changed: true, oldToday: oldToday, today: realToday };
    }
    return { changed: false, today: currentState.today };
  }

  function exportJsonText() {
    return JSON.stringify(getState(), null, 2);
  }

  function cleanupReceiptIds(ids) {
    if (global.TempoReceiptStore && typeof global.TempoReceiptStore.deleteReceipts === 'function') {
      global.TempoReceiptStore.deleteReceipts(ids).catch(function () {});
    }
  }

  function resetToEmpty() {
    const saved = save(createEmptyState());
    if (global.TempoReceiptStore && typeof global.TempoReceiptStore.clearAll === 'function') {
      global.TempoReceiptStore.clearAll().catch(function () {});
    }
    return saved;
  }

  function syncLegacyFundFields(bc) {
    bc.noelBudget = 0;
    bc.tetMomBudget = 0;
  }

  function addCustomFund(opts) {
    const state = getState();
    const name = String(opts.name || '').trim();
    if (!name) throw new Error('Vui lòng nhập tên quỹ.');
    const targetAmount = Math.max(0, Math.round(Number(opts.targetAmount) || 0));
    const targetDate = /^\d{4}-\d{2}-\d{2}$/.test(String(opts.targetDate || ''))
      ? opts.targetDate
      : state.today;
    state.budgetConfig.customFunds.push({
      id: makeId('fund'),
      name: name,
      targetAmount: targetAmount,
      targetDate: targetDate,
    });
    syncLegacyFundFields(state.budgetConfig);
    return save(state);
  }

  function updateCustomFund(id, opts) {
    const state = getState();
    const fund = state.budgetConfig.customFunds.find(function (f) { return f.id === id; });
    if (!fund) return state;
    if (opts.name != null) {
      const n = String(opts.name).trim();
      if (!n) throw new Error('Tên quỹ không được để trống.');
      fund.name = n;
    }
    if (opts.targetAmount != null) {
      fund.targetAmount = Math.max(0, Math.round(Number(opts.targetAmount) || 0));
    }
    if (opts.targetDate && /^\d{4}-\d{2}-\d{2}$/.test(String(opts.targetDate))) {
      fund.targetDate = opts.targetDate;
    }
    syncLegacyFundFields(state.budgetConfig);
    return save(state);
  }

  function deleteCustomFund(id) {
    const state = getState();
    state.budgetConfig.customFunds = state.budgetConfig.customFunds.filter(function (f) { return f.id !== id; });
    syncLegacyFundFields(state.budgetConfig);
    return save(state);
  }

  function receiveSalaryCustom(opts) {
    const state = getState();
    const wage = Math.max(0, Math.round(Number(opts.wage) || 0));
    if (wage <= 0) throw new Error('Số tiền lương nhận được phải lớn hơn 0.');
    const saveToVault = Math.min(wage, Math.max(0, Math.round(Number(opts.saveToVault) || 0)));
    const keepLiving = wage - saveToVault;
    const paydayDate = opts.paydayDate ? String(opts.paydayDate) : state.today;

    if (opts.markPaydayReceived !== false && isValidYmd(paydayDate)) {
      const existing = state.paydayOverrides.find(function (p) { return p.payday === paydayDate; });
      if (existing) {
        existing.fixedAmount = wage;
        existing.isHolidayOff = false;
        existing.received = true;
      } else {
        state.paydayOverrides.push({
          payday: paydayDate,
          fixedAmount: wage,
          adjustment: 0,
          isHolidayOff: false,
          received: true,
        });
      }
    }

    const salaryMethod = opts.method === 'cash' ? 'cash' : 'bank';
    state.wallets.debtVaultBalance += saveToVault;
    state.wallets.spendableBalance += keepLiving;
    applyChannelDelta(state.wallets, salaryMethod, wage);
    state.transactions.unshift({
      id: makeId('tx'),
      date: state.today,
      time: normalizeTimeHm(opts.time, nowTimeHm()),
      createdAt: Date.now(),
      kind: 'income',
      bucket: 'wage',
      method: salaryMethod,
      walletTarget: 'split',
      paydayDate: opts.markPaydayReceived !== false && paydayDate ? paydayDate : null,
      savedToVault: saveToVault,
      amount: wage,
      note: opts.note || ('Nhận lương (' + paydayDate + '): cất Hũ Nợ ' + saveToVault.toLocaleString('vi-VN') + 'đ'),
    });
    sortTransactionsDesc(state.transactions);
    return save(state);
  }

  function findPaydaySalaryTx(stateOrPayday, maybePayday) {
    const state = maybePayday !== undefined && stateOrPayday && typeof stateOrPayday === 'object'
      ? stateOrPayday
      : getState();
    const paydayYmd = maybePayday !== undefined ? String(maybePayday || '') : String(stateOrPayday || '');
    if (!paydayYmd) return null;
    return (state.transactions || []).find(function (tx) {
      if (!tx || tx.kind !== 'income' || tx.bucket !== 'wage' || tx.walletTarget !== 'split') {
        return false;
      }
      if (tx.paydayDate === paydayYmd) return true;
      return !tx.paydayDate && tx.note && String(tx.note).indexOf(paydayYmd) !== -1;
    }) || null;
  }

  function resetPaydayOverrideReceived(state, paydayYmd) {
    if (!paydayYmd || !Array.isArray(state.paydayOverrides)) return;
    const idx = state.paydayOverrides.findIndex(function (p) { return p.payday === paydayYmd; });
    if (idx === -1) return;
    const ov = state.paydayOverrides[idx];
    ov.received = false;
    ov.fixedAmount = null;
    if ((Number(ov.adjustment) || 0) === 0 && !ov.isHolidayOff) {
      state.paydayOverrides.splice(idx, 1);
    }
  }

  function undoPaydaySalary(paydayYmd) {
    const state = getState();
    const tx = findPaydaySalaryTx(state, paydayYmd);
    if (tx) {
      revertTransactionEffect(state, tx);
      state.transactions = state.transactions.filter(function (t) { return t.id !== tx.id; });
    }
    resetPaydayOverrideReceived(state, paydayYmd);
    return save(state);
  }

  function transferWallets(opts) {
    const state = getState();
    const amount = Math.max(0, Math.round(Number(opts.amount) || 0));
    if (amount <= 0) throw new Error('Số tiền chuyển phải lớn hơn 0.');
    if (opts.from === 'spendable') {
      if (amount > state.wallets.spendableBalance) {
        throw new Error('Ví Tiêu Xài không đủ số dư để chuyển.');
      }
      state.wallets.spendableBalance -= amount;
      state.wallets.debtVaultBalance += amount;
    } else {
      if (amount > state.wallets.debtVaultBalance) {
        throw new Error('Hũ Khóa Trả Nợ không đủ số dư để rút.');
      }
      state.wallets.debtVaultBalance -= amount;
      state.wallets.spendableBalance += amount;
    }
    state.transactions.unshift({
      id: makeId('tx'),
      date: state.today,
      time: nowTimeHm(),
      createdAt: Date.now(),
      kind: 'vault_transfer',
      bucket: opts.from === 'spendable' ? 'to_vault' : 'to_spendable',
      walletTarget: opts.from,
      amount: amount,
      note: opts.from === 'spendable' ? 'Chuyển từ Ví Tiêu Xài sang Hũ Nợ' : 'Rút từ Hũ Nợ sang Ví Tiêu Xài',
    });
    sortTransactionsDesc(state.transactions);
    return save(state);
  }

  function applyChannelDelta(wallets, method, delta) {
    const amt = Math.round(Number(delta) || 0);
    if (!wallets || amt === 0) return;
    if (method === 'cash') {
      wallets.cashBalance = Math.max(0, (Number(wallets.cashBalance) || 0) + amt);
    } else {
      wallets.bankBalance = Math.max(0, (Number(wallets.bankBalance) || 0) + amt);
    }
  }

  function transferChannels(opts) {
    const state = getState();
    const amount = Math.max(0, Math.round(Number(opts.amount) || 0));
    if (amount <= 0) throw new Error('Số tiền chuyển phải lớn hơn 0.');
    if (opts.from === 'bank') {
      if (amount > state.wallets.bankBalance) {
        throw new Error('Số dư Ngân hàng không đủ để rút tiền mặt.');
      }
      state.wallets.bankBalance -= amount;
      state.wallets.cashBalance += amount;
    } else {
      if (amount > state.wallets.cashBalance) {
        throw new Error('Số dư Tiền mặt không đủ để nạp vào Ngân hàng.');
      }
      state.wallets.cashBalance -= amount;
      state.wallets.bankBalance += amount;
    }
    state.transactions.unshift({
      id: makeId('tx'),
      date: state.today,
      time: nowTimeHm(),
      createdAt: Date.now(),
      kind: 'vault_transfer',
      bucket: opts.from === 'bank' ? 'bank_to_cash' : 'cash_to_bank',
      walletTarget: opts.from === 'bank' ? 'bank' : 'cash',
      method: opts.from === 'bank' ? 'cash' : 'bank',
      amount: amount,
      note: opts.from === 'bank' ? 'Rút tiền mặt từ Ngân hàng' : 'Nạp Tiền mặt vào Ngân hàng',
    });
    sortTransactionsDesc(state.transactions);
    return save(state);
  }

  function setWalletBalances(opts) {
    const state = getState();
    const nextSpend = opts.spendableBalance != null
      ? Math.max(0, Math.round(Number(opts.spendableBalance) || 0))
      : state.wallets.spendableBalance;
    const nextVault = opts.debtVaultBalance != null
      ? Math.max(0, Math.round(Number(opts.debtVaultBalance) || 0))
      : state.wallets.debtVaultBalance;
    const nextCash = opts.cashBalance != null
      ? Math.max(0, Math.round(Number(opts.cashBalance) || 0))
      : state.wallets.cashBalance;
    const nextBank = opts.bankBalance != null
      ? Math.max(0, Math.round(Number(opts.bankBalance) || 0))
      : state.wallets.bankBalance;
    if (opts.requireBalanced) {
      const sumWallets = nextSpend + nextVault;
      const sumChannels = nextBank + nextCash;
      if (sumWallets !== sumChannels) {
        throw new Error(
          'Tổng 2 ngăn ví (' + sumWallets.toLocaleString('vi-VN') +
          'đ) phải khớp 100% với Tổng Ngân hàng + Tiền mặt (' + sumChannels.toLocaleString('vi-VN') + 'đ).'
        );
      }
    }
    state.wallets.spendableBalance = nextSpend;
    state.wallets.debtVaultBalance = nextVault;
    state.wallets.cashBalance = nextCash;
    state.wallets.bankBalance = nextBank;
    return save(state);
  }

  function checkWalletFunds(wallets, need, preferredWallet, method) {
    if (preferredWallet === 'spendable') {
      const avail = Math.max(0, Math.round(Number(wallets.spendableBalance) || 0));
      if (need > avail) {
        throw new Error('Ví Tiêu Xài không đủ tiền (còn ' + avail.toLocaleString('vi-VN') + 'đ, thiếu ' + (need - avail).toLocaleString('vi-VN') + 'đ).');
      }
    } else {
      const avail = Math.max(0, Math.round(Number(wallets.debtVaultBalance) || 0));
      if (need > avail) {
        throw new Error('Hũ Khóa Trả Nợ không đủ tiền (còn ' + avail.toLocaleString('vi-VN') + 'đ, thiếu ' + (need - avail).toLocaleString('vi-VN') + 'đ). Hãy chuyển tiền vào Hũ Nợ hoặc chọn Ví Tiêu Xài.');
      }
    }
    if (method === 'bank' || method === 'cash') {
      const bank = method === 'bank';
      const avail = bank ? wallets.bankBalance : wallets.cashBalance;
      if (need > avail) {
        throw new Error('Kênh ' + (bank ? 'Ngân hàng' : 'Tiền mặt') + ' không đủ tiền (còn ' +
          avail.toLocaleString('vi-VN') + 'đ, thiếu ' + (need - avail).toLocaleString('vi-VN') +
          'đ). Hãy chọn ' + (bank ? 'Tiền mặt' : 'Ngân hàng') + ' hoặc chuyển kênh.');
      }
    }
  }

  function deductWalletWithBreakdown(wallets, amount, preferredWallet, method) {
    const need = Math.max(0, Math.round(Number(amount) || 0));
    checkWalletFunds(wallets, need, preferredWallet, method);
    if (preferredWallet === 'spendable') {
      wallets.spendableBalance -= need;
      return { fromVault: 0, fromSpendable: need };
    }
    wallets.debtVaultBalance -= need;
    return { fromVault: need, fromSpendable: 0 };
  }

  function refundWalletBreakdown(wallets, payRecord, fallbackAmount) {
    if (payRecord && (payRecord.fromVault > 0 || payRecord.fromSpendable > 0)) {
      wallets.debtVaultBalance += Math.max(0, Math.round(Number(payRecord.fromVault) || 0));
      wallets.spendableBalance += Math.max(0, Math.round(Number(payRecord.fromSpendable) || 0));
    } else if (fallbackAmount > 0) {
      wallets.debtVaultBalance += Math.round(fallbackAmount);
    }
  }

  function getDebtMetrics(debt) {
    const d = debt || {};
    const subItems = Array.isArray(d.subItems) ? d.subItems : [];
    const subSum = subItems.reduce(function (s, item) {
      return s + Math.max(0, Math.round(Number(item.amount) || 0));
    }, 0);
    const baseAmt = Math.max(0, Math.round(Number(d.amount) || 0));
    const total = Math.max(baseAmt, subSum);
    const unallocated = Math.max(0, total - subSum);
    const paidAmount = d.paid ? total : Math.min(total, Math.max(0, Math.round(Number(d.paidAmount) || 0)));
    const remaining = Math.max(0, total - paidAmount);
    return {
      subSum: subSum,
      total: total,
      unallocated: unallocated,
      paidAmount: paidAmount,
      remaining: remaining,
      isPartiallyPaid: paidAmount > 0 && remaining > 0,
    };
  }

  function calcDebtSchedulePreview(opts) {
    const o = opts || {};
    const source = String(o.source || 'other');
    const principal = Math.max(0, Math.round(Number(o.principal) || 0));
    const cycle = ['once', 'monthly', 'weekly', 'biweekly'].indexOf(o.cycle) !== -1 ? o.cycle : 'monthly';
    const count = cycle === 'once' ? 1 : Math.min(60, Math.max(1, Math.round(Number(o.installmentsCount || o.months) || 1)));
    const interestType = ['none', 'flat_monthly', 'reducing_yearly', 'fixed_pmt'].indexOf(o.interestType) !== -1 ? o.interestType : 'none';
    const interestRate = Math.max(0, Number(o.interestRate) || 0);
    const feePerPeriod = Math.max(0, Math.round(Number(o.feePerPeriod) || 0));
    const fixedPayment = Math.max(0, Math.round(Number(o.fixedPayment) || 0));
    const firstDueDate = /^\d{4}-\d{2}-\d{2}$/.test(String(o.firstDueDate || '')) ? o.firstDueDate : todayYmd();
    const isPlanned = Boolean(o.isPlanned);
    const includeMomoVtsFee = source === 'momo_vts' && o.includeMomoVtsFee !== false && !isPlanned;
    const momoVtsNewMonthFee = includeMomoVtsFee
      ? Math.max(0, Math.round(Number(o.momoVtsFeeAmount != null ? o.momoVtsFeeAmount : 33000) || 0))
      : 0;

    const installments = [];
    if (interestType === 'fixed_pmt') {
      for (let i = 0; i < count; i += 1) {
        installments.push({
          index: i + 1,
          total: count,
          dueDate: addCycleDateYmd(firstDueDate, cycle, i),
          amount: fixedPayment + feePerPeriod,
        });
      }
    } else if (interestType === 'none' || interestRate === 0) {
      const base = Math.floor(principal / count);
      const rem = principal - base * count;
      for (let i = 0; i < count; i += 1) {
        const amt = base + (i === count - 1 ? rem : 0) + feePerPeriod;
        installments.push({
          index: i + 1,
          total: count,
          dueDate: addCycleDateYmd(firstDueDate, cycle, i),
          amount: amt,
        });
      }
    } else if (interestType === 'flat_monthly') {
      const totalWithInterest = Math.round(principal + principal * (interestRate / 100) * count);
      const base = Math.floor(totalWithInterest / count);
      const rem = totalWithInterest - base * count;
      for (let i = 0; i < count; i += 1) {
        const amt = base + (i === count - 1 ? rem : 0) + feePerPeriod;
        installments.push({
          index: i + 1,
          total: count,
          dueDate: addCycleDateYmd(firstDueDate, cycle, i),
          amount: amt,
        });
      }
    } else {
      const periodsPerYear = cycle === 'weekly' ? 52 : cycle === 'biweekly' ? 26 : 12;
      const r = (interestRate / 100) / periodsPerYear;
      const pmtRaw = r > 0 ? (principal * r) / (1 - Math.pow(1 + r, -count)) : principal / count;
      const pmt = Math.round(pmtRaw);
      for (let i = 0; i < count; i += 1) {
        installments.push({
          index: i + 1,
          total: count,
          dueDate: addCycleDateYmd(firstDueDate, cycle, i),
          amount: pmt + feePerPeriod,
        });
      }
    }

    const installmentsSum = installments.reduce(function (s, x) { return s + x.amount; }, 0);
    const grandTotal = installmentsSum + momoVtsNewMonthFee;
    const totalInterestAndFee = Math.max(0, grandTotal - principal);
    return {
      installments: installments,
      perPeriod: installments.length ? installments[0].amount : 0,
      momoVtsNewMonthFee: momoVtsNewMonthFee,
      totalInterestAndFee: totalInterestAndFee,
      grandTotal: grandTotal,
    };
  }

  function applyPaymentToDebtObj(state, item, opts) {
    const m = getDebtMetrics(item);
    if (m.remaining <= 0) return null;
    const reqAmt = opts.amount == null ? m.remaining : Math.round(Number(opts.amount) || 0);
    const payAmt = Math.min(m.remaining, Math.max(0, reqAmt));
    if (payAmt <= 0) return null;
    const walletTarget = opts.walletTarget === 'spendable' ? 'spendable' : 'vault';
    const method = opts.method === 'cash' ? 'cash' : 'bank';
    const split = deductWalletWithBreakdown(state.wallets, payAmt, walletTarget, method);
    applyChannelDelta(state.wallets, method, -payAmt);
    const payId = makeId('pay');
    const payTime = normalizeTimeHm(opts.time, nowTimeHm());
    const payRecord = {
      id: payId,
      date: state.today,
      time: payTime,
      amount: payAmt,
      walletTarget: walletTarget,
      method: method,
      fromVault: split.fromVault,
      fromSpendable: split.fromSpendable,
      subItemId: opts.subItemId || null,
      note: String(opts.note || '').trim() || ('Trả ' + (payAmt === m.remaining ? 'đủ' : '1 phần') + ': ' + item.title),
    };
    item.payments = Array.isArray(item.payments) ? item.payments : [];
    item.payments.unshift(payRecord);
    item.paidAmount = m.paidAmount + payAmt;
    item.paid = item.paidAmount >= m.total;

    if (opts.subItemId && Array.isArray(item.subItems)) {
      const sub = item.subItems.find(function (s) { return s.id === opts.subItemId; });
      if (sub) sub.paid = true;
    }

    state.transactions.unshift({
      id: makeId('tx'),
      date: state.today,
      time: payTime,
      createdAt: Date.now(),
      kind: 'debt_payment',
      bucket: item.source,
      walletTarget: walletTarget,
      method: method,
      debtId: item.id,
      paymentId: payId,
      amount: payAmt,
      note: payRecord.note,
    });
    sortTransactionsDesc(state.transactions);
    return payRecord;
  }

  function revertPaymentOnDebtObj(state, item, paymentId) {
    item.payments = Array.isArray(item.payments) ? item.payments : [];
    const pIdx = item.payments.findIndex(function (p) { return p.id === paymentId; });
    if (pIdx === -1) return false;
    const p = item.payments[pIdx];
    refundWalletBreakdown(state.wallets, p, p.amount);
    applyChannelDelta(state.wallets, p.method === 'cash' ? 'cash' : 'bank', p.amount);
    item.paidAmount = Math.max(0, (Number(item.paidAmount) || 0) - p.amount);
    item.paid = false;
    if (p.subItemId && Array.isArray(item.subItems)) {
      const sub = item.subItems.find(function (s) { return s.id === p.subItemId; });
      if (sub) sub.paid = false;
    }
    item.payments.splice(pIdx, 1);
    state.transactions = state.transactions.filter(function (t) { return t.paymentId !== paymentId; });
    return true;
  }

  function toggleDebtPaid(debtId) {
    const state = getState();
    const item = state.debts.find(function (d) { return d.id === debtId; });
    if (!item) return state;

    const m = getDebtMetrics(item);
    if (m.remaining > 0) {
      applyPaymentToDebtObj(state, item, {
        amount: m.remaining,
        walletTarget: 'vault',
        note: 'Trả nợ: ' + item.title,
      });
    } else if (Array.isArray(item.payments) && item.payments.length > 0) {
      const last = item.payments[0];
      revertPaymentOnDebtObj(state, item, last.id);
    } else {
      item.paid = false;
      item.paidAmount = 0;
      state.wallets.debtVaultBalance += m.total;
      applyChannelDelta(state.wallets, 'bank', m.total);
    }
    return save(state);
  }

  function payDebtPartial(debtId, opts) {
    const state = getState();
    const item = state.debts.find(function (d) { return d.id === debtId; });
    if (!item) throw new Error('Không tìm thấy khoản nợ.');
    const m = getDebtMetrics(item);
    const req = Math.round(Number(opts && opts.amount) || 0);
    if (req <= 0) throw new Error('Số tiền thanh toán phải lớn hơn 0.');
    if (req > m.remaining) throw new Error('Số tiền vượt quá phần còn lại của khoản nợ.');
    applyPaymentToDebtObj(state, item, {
      amount: req,
      walletTarget: opts && opts.walletTarget === 'spendable' ? 'spendable' : 'vault',
      method: opts && opts.method === 'cash' ? 'cash' : 'bank',
      subItemId: opts && opts.subItemId ? opts.subItemId : null,
      note: opts && opts.note ? opts.note : '',
    });
    return save(state);
  }

  function undoDebtPayment(debtId, paymentId) {
    const state = getState();
    const item = state.debts.find(function (d) { return d.id === debtId; });
    if (!item) return state;
    revertPaymentOnDebtObj(state, item, paymentId);
    return save(state);
  }

  function toggleSubItemPaid(debtId, subItemId, walletTarget) {
    const state = getState();
    const item = state.debts.find(function (d) { return d.id === debtId; });
    if (!item || !Array.isArray(item.subItems)) return state;
    const sub = item.subItems.find(function (s) { return s.id === subItemId; });
    if (!sub) return state;

    if (!sub.paid) {
      const m = getDebtMetrics(item);
      if (m.remaining <= 0) throw new Error('Khoản nợ này đã trả đủ.');
      const payAmt = Math.min(sub.amount, m.remaining);
      if (payAmt > 0) {
        applyPaymentToDebtObj(state, item, {
          amount: payAmt,
          walletTarget: walletTarget === 'spendable' ? 'spendable' : 'vault',
          subItemId: sub.id,
          note: 'Trả món: ' + sub.title + ' (' + item.title + ')',
        });
      }
    } else {
      const linked = (item.payments || []).find(function (p) { return p.subItemId === sub.id; });
      if (linked) {
        revertPaymentOnDebtObj(state, item, linked.id);
      } else {
        sub.paid = false;
        const revAmt = item.payments && item.payments.length ? 0 : Math.min(sub.amount, item.paidAmount);
        if (revAmt > 0) {
          item.paidAmount -= revAmt;
          item.paid = false;
          state.wallets.debtVaultBalance += revAmt;
          applyChannelDelta(state.wallets, 'bank', revAmt);
        }
      }
    }
    return save(state);
  }

  // Dùng chung cho số tiền hiển thị và lần kiểm tra trước khi trả cả tháng.
  function getMonthPaymentPlan(state, ym, includePlanned) {
    const items = [];
    const installments = [];
    let totalNeed = 0;
    state.debts.forEach(function (item) {
      if (!item.dueDate || item.dueDate.slice(0, 7) !== ym) return;
      if (item.isPlanned && !includePlanned) return;
      const remaining = getDebtMetrics(item).remaining;
      if (remaining > 0) {
        items.push(item);
        totalNeed += remaining;
      }
    });

    const loan = state.momoLoan;
    const payment = Math.max(0, Math.round(Number(loan.monthlyPayment) || 0));
    if (loan.enabled && payment > 0 && loan.disbursed) {
      for (let k = 1; k <= loan.months; k += 1) {
        if (loan.paidInstallments.includes(k)) continue;
        if (addMonthsSameDayYmd(loan.disburseDate, k).slice(0, 7) === ym) {
          installments.push(k);
          totalNeed += payment;
        }
      }
    }
    return { items, installments, totalNeed };
  }

  function payMonthDebts(ym, opts) {
    const state = getState();
    const walletTarget = opts && opts.walletTarget === 'spendable' ? 'spendable' : 'vault';
    const method = opts && opts.method === 'cash' ? 'cash' : 'bank';
    const { items, installments, totalNeed } = getMonthPaymentPlan(state, ym, Boolean(opts && opts.includePlanned));
    if (totalNeed === 0) {
      throw new Error('Không còn khoản nợ thực tế nào cần trả trong tháng này.');
    }
    checkWalletFunds(state.wallets, totalNeed, walletTarget, method);

    items.forEach(function (item) {
      applyPaymentToDebtObj(state, item, {
        walletTarget: walletTarget,
        method: method,
        note: 'Trả tháng ' + ym.slice(5, 7) + '/' + ym.slice(0, 4) + ': ' + item.title,
      });
    });
    installments.forEach(function (k) {
      payMomoInstallment(state, k, walletTarget, method);
    });
    sortTransactionsDesc(state.transactions);
    return save(state);
  }

  function findOrCreateUnifiedMomoVtsBill(state, dueYm, dueDate) {
    let bill = state.debts.find(function (d) {
      return !d.isPlanned && d.source === 'momo_vts' && d.dueDate && d.dueDate.slice(0, 7) === dueYm;
    });
    if (bill) {
      bill.debtSubtype = 'unified';
      bill.vtsKind = 'unified';
      return bill;
    }
    const mmYyyy = dueYm.slice(5, 7) + '/' + dueYm.slice(0, 4);
    bill = normalizeDebt({
      id: 'vts-' + dueYm,
      source: 'momo_vts',
      debtSubtype: 'unified',
      vtsKind: 'unified',
      title: 'MoMo VTS · ' + mmYyyy,
      dueDate: dueDate || (dueYm + '-05'),
      amount: 0,
      paid: false,
      subItems: [],
    });
    state.debts.push(bill);
    return bill;
  }

  function ensureMomoVtsFeeBill(state, dueYm, txMmYyyy) {
    const bill = findOrCreateUnifiedMomoVtsBill(state, dueYm, dueYm + '-05');
    bill.subItems = Array.isArray(bill.subItems) ? bill.subItems : [];
    const hasFee = bill.subItems.some(function (s) { return s.subKind === 'fee' || s.isFee; });
    if (hasFee) return bill;
    const mmYyyy = dueYm.slice(5, 7) + '/' + dueYm.slice(0, 4);
    const oldMetrics = getDebtMetrics(bill);
    bill.subItems.push(normalizeSubItem({
      id: makeId('sub-vts-fee'),
      title: 'Phí dịch vụ MoMo VTS ' + mmYyyy,
      amount: 33000,
      paid: false,
      subKind: 'fee',
      isFee: true,
      note: 'Phí dịch vụ phát sinh giao dịch MoMo VTS T' + (txMmYyyy || mmYyyy),
    }));
    bill.amount = oldMetrics.total + 33000;
    bill.paid = false;
    return bill;
  }

  function cleanupMomoVtsFeeBillIfUnused(state, dueYm, excludeTxId) {
    if (!dueYm) return;
    const stillHasVtsTx = state.transactions.some(function (t) {
      if (t.id === excludeTxId) return false;
      if (t.paymentSource !== 'momo_vts') return false;
      const tDueYm = t.feeDueYm || calcMomoVtsDueDate(t.date).slice(0, 7);
      return tDueYm === dueYm;
    });
    if (stillHasVtsTx) return;
    const nextDebts = [];
    state.debts.forEach(function (d) {
      const isTargetBill = !d.isPlanned && d.source === 'momo_vts' && d.dueDate && d.dueDate.slice(0, 7) === dueYm;
      if (!isTargetBill) {
        nextDebts.push(d);
        return;
      }
      if (Array.isArray(d.subItems) && d.subItems.length > 0) {
        const oldMetrics = getDebtMetrics(d);
        const wasExact = oldMetrics.subSum === oldMetrics.total;
        let removedFeeAmt = 0;
        const keptSubs = [];
        d.subItems.forEach(function (s) {
          if ((s.subKind === 'fee' || s.isFee) && !s.paid && !d.paid) {
            removedFeeAmt += s.amount;
          } else {
            keptSubs.push(s);
          }
        });
        d.subItems = keptSubs;
        const remSubSum = keptSubs.reduce(function (sum, x) { return sum + x.amount; }, 0);
        d.amount = Math.max(d.paidAmount || 0, remSubSum, (wasExact ? oldMetrics.total : d.amount) - removedFeeAmt);
        d.paid = d.amount > 0 && (d.paidAmount || 0) >= d.amount;
        if (d.amount > 0 || keptSubs.length > 0) {
          nextDebts.push(d);
        }
        return;
      }
      if ((d.debtSubtype === 'fee' || d.vtsKind === 'fee') && !d.paid && (Number(d.paidAmount) || 0) === 0) {
        return;
      }
      nextDebts.push(d);
    });
    state.debts = nextDebts;
  }

  function addDebtPlan(opts) {
    const state = getState();
    const title = String(opts.title || '').trim();
    if (!title) throw new Error('Vui lòng nhập tên khoản nợ hoặc món mua sắm.');
    const source = String(opts.source || 'other');
    const isPlanned = Boolean(opts.isPlanned);
    const txDate = /^\d{4}-\d{2}-\d{2}$/.test(String(opts.txDate || '')) ? opts.txDate : state.today;
    const vtsMode = opts.vtsMode === 'installment' || opts.vtsMode === 'postpaid'
      ? opts.vtsMode
      : ((opts.cycle && opts.cycle !== 'once' && Number(opts.installmentsCount || opts.months) > 1) ? 'installment' : 'postpaid');

    const normOpts = Object.assign({}, opts, {
      includeMomoVtsFee: false,
    });
    if (vtsMode === 'postpaid' && (source === 'momo_vts' || source === 'spaylater')) {
      normOpts.cycle = 'once';
      normOpts.installmentsCount = 1;
      normOpts.interestType = 'none';
      normOpts.interestRate = 0;
      normOpts.feePerPeriod = 0;
      if (!opts.firstDueDate) {
        normOpts.firstDueDate = source === 'momo_vts' ? calcMomoVtsDueDate(txDate) : calcSpayLaterDueDate(txDate);
      }
    }

    const preview = calcDebtSchedulePreview(normOpts);
    if (preview.installments.length === 0 || preview.grandTotal <= 0) {
      throw new Error('Số tiền khoản nợ phải lớn hơn 0.');
    }
    const groupId = makeId('grp');
    const cycle = ['once', 'monthly', 'weekly', 'biweekly'].indexOf(normOpts.cycle) !== -1 ? normOpts.cycle : 'monthly';
    const interestType = String(normOpts.interestType || 'none');
    const interestRate = Math.max(0, Number(normOpts.interestRate) || 0);
    const feePerPeriod = Math.max(0, Math.round(Number(normOpts.feePerPeriod) || 0));
    const principal = Math.max(0, Math.round(Number(normOpts.principal) || 0));
    const note = String(opts.note || '').trim();
    const category = String(opts.category || 'shopping');
    const mergeIntoMonthly = (source === 'spaylater' || source === 'momo_vts') && !isPlanned && opts.mergeIntoMonthly !== false;
    const targetSubtype = source === 'momo_vts' ? vtsMode : (preview.installments.length > 1 ? 'installment' : 'postpaid');

    if (mergeIntoMonthly) {
      preview.installments.forEach(function (inst, idx) {
        const ym = inst.dueDate.slice(0, 7);
        let bill;
        if (source === 'momo_vts') {
          bill = findOrCreateUnifiedMomoVtsBill(state, ym, inst.dueDate || (ym + '-05'));
        } else {
          bill = state.debts.find(function (d) {
            return !d.isPlanned && d.source === source && d.dueDate.slice(0, 7) === ym;
          });
          if (!bill) {
            const mmYyyy = ym.slice(5, 7) + '/' + ym.slice(0, 4);
            bill = normalizeDebt({
              id: makeId('spay'),
              source: source,
              debtSubtype: '',
              title: 'Shopee SPayLater ' + mmYyyy,
              dueDate: inst.dueDate || (ym + '-10'),
              amount: 0,
              paid: false,
              subItems: [],
            });
            state.debts.push(bill);
          }
        }

        const oldMetrics = getDebtMetrics(bill);
        const subTitle = preview.installments.length > 1
          ? (title + ' (Kỳ ' + inst.index + '/' + inst.total + ')')
          : title;

        bill.subItems.push(normalizeSubItem({
          id: makeId('sub'),
          title: subTitle,
          amount: inst.amount,
          paid: false,
          subKind: targetSubtype,
          principal: idx === 0 ? principal : 0,
          interestRate: interestRate,
          interestType: interestType,
          installmentIndex: inst.index,
          totalInstallments: inst.total,
          groupId: groupId,
          note: note || ('Phát sinh ngày ' + txDate),
          isFee: targetSubtype === 'fee',
        }, bill.subItems.length, targetSubtype));
        bill.amount = oldMetrics.total + inst.amount;
        bill.paid = false;
      });
    } else {
      preview.installments.forEach(function (inst, idx) {
        const itemTitle = preview.installments.length > 1
          ? (title + ' (Kỳ ' + inst.index + '/' + inst.total + ')')
          : title;
        state.debts.push(normalizeDebt({
          id: makeId('debt'),
          source: source,
          debtSubtype: source === 'momo_vts' ? targetSubtype : '',
          title: itemTitle,
          dueDate: inst.dueDate,
          amount: inst.amount,
          paid: false,
          paidAmount: 0,
          isPlanned: isPlanned,
          principal: idx === 0 ? principal : 0,
          interestRate: interestRate,
          interestType: interestType,
          feePerPeriod: feePerPeriod,
          cycle: cycle,
          installmentIndex: inst.index,
          totalInstallments: inst.total,
          groupId: groupId,
          note: note,
        }));
      });
    }

    let feeDueYm = null;
    if (!isPlanned && source === 'momo_vts' && opts.includeMomoVtsFee !== false) {
      feeDueYm = calcMomoVtsDueDate(txDate).slice(0, 7);
      ensureMomoVtsFeeBill(state, feeDueYm, txDate.slice(5, 7) + '/' + txDate.slice(0, 4));
    }

    if (!isPlanned) {
      state.transactions.unshift({
        id: makeId('tx'),
        date: txDate,
        time: normalizeTimeHm(opts.txTime || opts.time, nowTimeHm()),
        createdAt: Date.now(),
        kind: 'debt_record',
        debtSubtype: (source === 'momo_vts' || source === 'spaylater') ? targetSubtype : 'loan',
        category: category,
        bucket: source,
        paymentSource: source,
        walletTarget: source,
        groupId: groupId,
        feeDueYm: feeDueYm,
        receiptId: opts.receiptId ? String(opts.receiptId) : null,
        amount: preview.grandTotal,
        note: title + (preview.installments.length > 1 ? ' (' + preview.installments.length + ' kỳ)' : ''),
      });
      sortTransactionsDesc(state.transactions);
    }

    return save(state);
  }

  function updateDebtItem(debtId, patch) {
    const state = getState();
    const item = state.debts.find(function (d) { return d.id === debtId; });
    if (!item) return state;
    if (patch.title != null) {
      const t = String(patch.title).trim();
      if (!t) throw new Error('Tên khoản nợ không được để trống.');
      item.title = t;
    }
    if (patch.source != null) item.source = String(patch.source);
    if (patch.dueDate && /^\d{4}-\d{2}-\d{2}$/.test(String(patch.dueDate))) {
      item.dueDate = patch.dueDate;
    }
    if (patch.amount != null) {
      const m = getDebtMetrics(item);
      const nextAmt = Math.max(m.paidAmount, Math.round(Number(patch.amount) || 0));
      item.amount = Math.max(nextAmt, m.subSum);
      item.paid = item.amount > 0 && item.paidAmount >= item.amount;
    }
    if (patch.isPlanned != null) item.isPlanned = Boolean(patch.isPlanned);
    if (patch.interestRate != null) item.interestRate = Math.max(0, Number(patch.interestRate) || 0);
    if (patch.interestType != null) item.interestType = String(patch.interestType);
    if (patch.feePerPeriod != null) item.feePerPeriod = Math.max(0, Math.round(Number(patch.feePerPeriod) || 0));
    if (patch.note != null) item.note = String(patch.note);
    return save(state);
  }

  function deleteDebtItem(debtId) {
    const state = getState();
    const idx = state.debts.findIndex(function (d) { return d.id === debtId; });
    if (idx === -1) return state;
    const item = state.debts[idx];
    if (Array.isArray(item.payments) && item.payments.length > 0) {
      item.payments.slice().forEach(function (p) {
        revertPaymentOnDebtObj(state, item, p.id);
      });
    } else if (item.paidAmount > 0) {
      state.wallets.debtVaultBalance += item.paidAmount;
      applyChannelDelta(state.wallets, 'bank', item.paidAmount);
    }
    state.debts.splice(idx, 1);
    return save(state);
  }

  function deleteDebtGroup(groupId) {
    if (!groupId) return getState();
    const state = getState();
    removeDebtGroupOnState(state, groupId);
    state.transactions = state.transactions.filter(function (t) { return !(t.kind === 'debt_record' && t.groupId === groupId); });
    return save(state);
  }

  function addSubItemToDebt(debtId, opts) {
    const state = getState();
    const item = state.debts.find(function (d) { return d.id === debtId; });
    if (!item) throw new Error('Không tìm thấy khoản nợ.');
    const title = String(opts && opts.title || '').trim();
    if (!title) throw new Error('Vui lòng nhập tên món mua sắm.');
    const amount = Math.max(0, Math.round(Number(opts && opts.amount) || 0));
    if (amount <= 0) throw new Error('Số tiền món mua sắm phải lớn hơn 0.');

    const subKind = opts && (opts.subKind === 'installment' || opts.subKind === 'postpaid' || opts.subKind === 'fee')
      ? opts.subKind
      : (Boolean(opts && opts.isFee) ? 'fee' : 'postpaid');

    item.subItems = Array.isArray(item.subItems) ? item.subItems : [];
    const oldSubSum = item.subItems.reduce(function (s, x) { return s + x.amount; }, 0);
    item.subItems.push(normalizeSubItem({
      id: makeId('sub'),
      title: title,
      amount: amount,
      paid: false,
      subKind: subKind,
      note: String(opts && opts.note || '').trim(),
      isFee: subKind === 'fee' || Boolean(opts && opts.isFee),
    }, item.subItems.length, subKind));
    const newSubSum = oldSubSum + amount;
    if (newSubSum > item.amount) {
      item.amount = newSubSum;
      item.paid = item.paidAmount >= item.amount;
    }
    return save(state);
  }

  function updateSubItem(debtId, subItemId, opts) {
    const state = getState();
    const item = state.debts.find(function (d) { return d.id === debtId; });
    if (!item || !Array.isArray(item.subItems)) return state;
    const sub = item.subItems.find(function (s) { return s.id === subItemId; });
    if (!sub) return state;

    const oldSubSum = item.subItems.reduce(function (s, x) { return s + x.amount; }, 0);
    const wasExact = oldSubSum === item.amount;

    if (opts.title != null) {
      const t = String(opts.title).trim();
      if (!t) throw new Error('Tên món không được để trống.');
      sub.title = t;
    }
    if (opts.amount != null) {
      sub.amount = Math.max(0, Math.round(Number(opts.amount) || 0));
    }
    if (opts.note != null) {
      sub.note = String(opts.note).trim();
    }
    if (opts.subKind === 'installment' || opts.subKind === 'postpaid' || opts.subKind === 'fee') {
      sub.subKind = opts.subKind;
      sub.isFee = opts.subKind === 'fee';
    }

    const newSubSum = item.subItems.reduce(function (s, x) { return s + x.amount; }, 0);
    if (wasExact) {
      item.amount = Math.max(item.paidAmount, newSubSum);
    } else if (newSubSum > item.amount) {
      item.amount = newSubSum;
    }
    item.paid = item.amount > 0 && item.paidAmount >= item.amount;
    return save(state);
  }

  function deleteSubItem(debtId, subItemId) {
    const state = getState();
    const item = state.debts.find(function (d) { return d.id === debtId; });
    if (!item || !Array.isArray(item.subItems)) return state;
    const idx = item.subItems.findIndex(function (s) { return s.id === subItemId; });
    if (idx === -1) return state;

    const oldSubSum = item.subItems.reduce(function (s, x) { return s + x.amount; }, 0);
    const wasExact = oldSubSum === item.amount;
    const sub = item.subItems[idx];

    const linked = (item.payments || []).find(function (p) { return p.subItemId === sub.id; });
    if (linked) {
      revertPaymentOnDebtObj(state, item, linked.id);
    }
    item.subItems.splice(idx, 1);
    const newSubSum = item.subItems.reduce(function (s, x) { return s + x.amount; }, 0);
    if (wasExact) {
      item.amount = Math.max(item.paidAmount, newSubSum);
    }
    item.paid = item.amount > 0 && item.paidAmount >= item.amount;
    return save(state);
  }

  function activatePlannedDebt(debtId, opts) {
    const state = getState();
    const item = state.debts.find(function (d) { return d.id === debtId; });
    if (!item) return state;
    const targets = (item.groupId && !(opts && opts.singleOnly))
      ? state.debts.filter(function (d) { return d.groupId === item.groupId && d.isPlanned; })
      : [item];
    const activeTargets = targets.length > 0 ? targets : [item];
    const groupPrincipal = activeTargets.reduce(function (sum, d) { return sum + (Number(d.principal) || 0); }, 0);
    const shouldCredit = (opts && opts.addPrincipal != null)
      ? Boolean(opts.addPrincipal)
      : Boolean(opts && opts.addPrincipalToVault);
    const creditAmount = (opts && opts.amount != null)
      ? Math.max(0, Math.round(Number(opts.amount) || 0))
      : (groupPrincipal > 0 ? groupPrincipal : getDebtMetrics(item).remaining);
    const walletTarget = (opts && opts.walletTarget === 'spendable') ? 'spendable' : 'vault';
    const method = (opts && opts.method === 'cash') ? 'cash' : 'bank';
    const disburseDate = (opts && typeof opts.disburseDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(opts.disburseDate))
      ? opts.disburseDate
      : state.today;

    activeTargets.forEach(function (d) {
      d.isPlanned = false;
    });

    if (shouldCredit && creditAmount > 0) {
      if (walletTarget === 'spendable') {
        state.wallets.spendableBalance += creditAmount;
      } else {
        state.wallets.debtVaultBalance += creditAmount;
      }
      applyChannelDelta(state.wallets, method, creditAmount);
      const txId = makeId('tx');
      activeTargets.forEach(function (d) {
        d.disburseTxId = txId;
      });
      state.transactions.unshift({
        id: txId,
        date: disburseDate,
        time: nowTimeHm(),
        createdAt: Date.now(),
        kind: 'income',
        bucket: 'loan',
        method: method,
        walletTarget: walletTarget,
        amount: creditAmount,
        note: 'Giải ngân ' + item.title + ' vào ' + (walletTarget === 'spendable' ? 'Ví Tiêu Xài' : 'Hũ Nợ'),
      });
      sortTransactionsDesc(state.transactions);
    }
    return save(state);
  }

  function updateMomoLoan(patch) {
    const state = getState();
    state.momoLoan = Object.assign({}, state.momoLoan, patch);
    if (Array.isArray(patch && patch.paidInstallments)) {
      state.momoLoan.paidInstallments = patch.paidInstallments;
    }
    return save(state);
  }

  function toggleMomoDisbursed(opts) {
    const state = getState();
    if (!state.momoLoan.enabled) return state;
    if (!state.momoLoan.disbursed) {
      const walletTarget = (opts && opts.walletTarget) || state.momoLoan.disburseTarget || 'vault';
      const method = (opts && opts.method) || state.momoLoan.disburseMethod || 'bank';
      const disburseDate = (opts && typeof opts.disburseDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(opts.disburseDate))
        ? opts.disburseDate
        : (state.momoLoan.disburseDate || state.today);
      const amount = Math.max(0, Math.round(Number(state.momoLoan.principal) || 0));

      state.momoLoan.disbursed = true;
      state.momoLoan.disburseDate = disburseDate;
      state.momoLoan.disburseTarget = walletTarget;
      state.momoLoan.disburseMethod = method;

      if (amount > 0) {
        if (walletTarget === 'spendable') {
          state.wallets.spendableBalance += amount;
        } else {
          state.wallets.debtVaultBalance += amount;
        }
        applyChannelDelta(state.wallets, method, amount);
        const txId = makeId('tx');
        state.momoLoan.disburseTxId = txId;
        state.transactions.unshift({
          id: txId,
          date: disburseDate,
          time: nowTimeHm(),
          createdAt: Date.now(),
          kind: 'income',
          bucket: 'loan',
          method: method,
          walletTarget: walletTarget,
          amount: amount,
          note: 'Giải ngân ' + getLoanPackageName(state) + ' vào ' + (walletTarget === 'spendable' ? getWalletLabels(state).spendable : getWalletLabels(state).vault),
        });
        sortTransactionsDesc(state.transactions);
      } else {
        state.momoLoan.disburseTxId = null;
      }
    } else {
      const txId = state.momoLoan.disburseTxId;
      const txIdx = txId ? state.transactions.findIndex(function (t) { return t.id === txId; }) : -1;
      const tx = txIdx !== -1 ? state.transactions[txIdx] : null;
      const undoTarget = tx ? (tx.walletTarget === 'spendable' ? 'spendable' : 'vault') : (state.momoLoan.disburseTarget === 'spendable' ? 'spendable' : 'vault');
      const undoMethod = tx ? (tx.method === 'cash' ? 'cash' : 'bank') : (state.momoLoan.disburseMethod === 'cash' ? 'cash' : 'bank');
      const undoAmount = tx ? Math.max(0, Math.round(Number(tx.amount) || 0)) : Math.max(0, Math.round(Number(state.momoLoan.principal) || 0));
      checkWalletFunds(state.wallets, undoAmount, undoTarget, undoMethod);
      if (txIdx !== -1) {
        state.transactions.splice(txIdx, 1);
      }
      if (undoTarget === 'spendable') {
        state.wallets.spendableBalance -= undoAmount;
      } else {
        state.wallets.debtVaultBalance -= undoAmount;
      }
      applyChannelDelta(state.wallets, undoMethod, -undoAmount);
      state.momoLoan.disbursed = false;
      state.momoLoan.disburseTxId = null;
    }
    return save(state);
  }

  function payMomoInstallment(state, num, walletTarget, method) {
    const amount = Math.max(0, Math.round(Number(state.momoLoan.monthlyPayment) || 0));
    if (!amount) throw new Error('Số tiền trả góp phải lớn hơn 0.');
    const split = deductWalletWithBreakdown(state.wallets, amount, walletTarget, method);
    state.momoLoan.paidInstallments.push(num);
    state.momoLoan.paidInstallments.sort(function (a, b) { return a - b; });
    applyChannelDelta(state.wallets, method, -amount);
    state.transactions.unshift({
      id: makeId('tx'),
      date: state.today,
      time: nowTimeHm(),
      createdAt: Date.now(),
      kind: 'debt_payment',
      bucket: 'momo_loan',
      method: method,
      walletTarget: walletTarget,
      fromVault: split.fromVault,
      fromSpendable: split.fromSpendable,
      momoLoanK: num,
      amount: amount,
      note: 'Trả góp ' + getLoanPackageName(state) + ' kỳ ' + num,
    });
  }

  function toggleMomoInstallment(k) {
    const state = getState();
    if (!state.momoLoan.enabled || !state.momoLoan.disbursed) {
      throw new Error('Hãy giải ngân ' + getLoanPackageName(state) + ' trước khi thanh toán kỳ.');
    }
    const num = Number(k);
    if (!Number.isInteger(num) || num < 1 || num > state.momoLoan.months) {
      throw new Error('Kỳ trả góp không hợp lệ.');
    }
    const idx = state.momoLoan.paidInstallments.indexOf(num);
    if (idx === -1) {
      payMomoInstallment(state, num, 'vault', 'bank');
      sortTransactionsDesc(state.transactions);
    } else {
      const tx = state.transactions.find(function (t) {
        return t.kind === 'debt_payment' && t.bucket === 'momo_loan' && Number(t.momoLoanK) === num;
      });
      if (tx) return deleteTransaction(tx.id);
      // Kỳ đã trả từ dữ liệu cũ có thể không có giao dịch liên kết.
      state.momoLoan.paidInstallments.splice(idx, 1);
      state.wallets.debtVaultBalance += state.momoLoan.monthlyPayment;
      applyChannelDelta(state.wallets, 'bank', state.momoLoan.monthlyPayment);
    }
    return save(state);
  }

  function updateBudgetConfig(patch) {
    const state = getState();
    state.budgetConfig = Object.assign({}, state.budgetConfig, patch);
    return save(state);
  }

  function setToday(dateStr) {
    const state = getState();
    if (/^\d{4}-\d{2}-\d{2}$/.test(String(dateStr || ''))) {
      state.useRealTime = false;
      state.today = dateStr;
      state.viewWeekMonday = null;
      return save(state);
    }
    throw new Error('Ngày phải có dạng YYYY-MM-DD');
  }

  function enableRealTime() {
    const state = getState();
    state.useRealTime = true;
    state.today = todayYmd();
    state.viewWeekMonday = null;
    return save(state);
  }

  function setViewWeekMonday(mondayYmd) {
    const state = getState();
    state.viewWeekMonday = mondayYmd || null;
    return save(state);
  }

  function setShiftForDate(dateYmd, shiftCodeOrNull) {
    const state = getState();
    state.shiftOverrides[String(dateYmd)] = shiftCodeOrNull || null;
    return save(state);
  }

  function weeklyTemplatePay(state, template = state.weeklyShiftTemplate) {
    const rates = new Map(state.shiftRates.map(function (r) { return [r.code, calcShiftPay(r)]; }));
    return template.reduce(function (sum, code) { return sum + (rates.get(code) || 0); }, 0);
  }

  function setWeeklyShiftTemplate(arr7) {
    if (!Array.isArray(arr7) || arr7.length !== 7) {
      throw new Error('Lịch mẫu cần đủ 7 ngày từ Thứ 2 đến Chủ nhật.');
    }
    const state = getState();
    const codes = new Set(state.shiftRates.map(function (r) { return r.code; }));
    state.weeklyShiftTemplate = Array.from(arr7, function (value) {
      const code = typeof value === 'string' ? value.trim() : '';
      return code && codes.has(code) ? code : null;
    });
    return save(state);
  }

  function setWeeklyTemplateDay(weekdayIdx0to6, shiftCodeOrNull) {
    const template = getState().weeklyShiftTemplate;
    if (weekdayIdx0to6 >= 0 && weekdayIdx0to6 < 7) {
      template[weekdayIdx0to6] = shiftCodeOrNull;
    }
    return setWeeklyShiftTemplate(template);
  }

  function copyPreviousWeekShifts(mondayYmd) {
    const state = getState();
    const prevMon = addDaysYmd(mondayYmd, -7);
    let copied = 0;
    const picked = [];
    for (let i = 0; i < 7; i += 1) {
      const prevDate = addDaysYmd(prevMon, i);
      const code = state.shiftOverrides[prevDate] || null;
      picked.push({ idx: i, code: code });
      if (code) copied += 1;
    }
    if (copied === 0) {
      throw new Error('Tuần trước chưa có lịch làm để sao chép.');
    }
    picked.forEach(function (entry) {
      const targetDate = addDaysYmd(mondayYmd, entry.idx);
      if (entry.code) {
        state.shiftOverrides[targetDate] = entry.code;
      } else {
        delete state.shiftOverrides[targetDate];
      }
    });
    return save(state);
  }

  function clearWeekShifts(mondayYmd) {
    const state = getState();
    for (let i = 0; i < 7; i += 1) {
      delete state.shiftOverrides[addDaysYmd(mondayYmd, i)];
    }
    return save(state);
  }

  function togglePaydayHolidayOff(paydayYmd) {
    const pd = String(paydayYmd || '').trim();
    if (!isValidYmd(pd)) return getState();
    const state = getState();
    const existing = state.paydayOverrides.find(function (p) { return p.payday === pd; });
    if (existing) {
      existing.isHolidayOff = !existing.isHolidayOff;
    } else {
      state.paydayOverrides.push({
        payday: pd,
        fixedAmount: null,
        adjustment: 0,
        isHolidayOff: true,
        received: false,
      });
    }
    return save(state);
  }

  function setPaydayAdjustment(paydayYmd, adjustment) {
    const pd = String(paydayYmd || '').trim();
    if (!isValidYmd(pd)) return getState();
    const state = getState();
    const adj = Math.round(Number(adjustment) || 0);
    const existing = state.paydayOverrides.find(function (p) { return p.payday === pd; });
    if (existing) {
      existing.adjustment = adj;
    } else {
      state.paydayOverrides.push({
        payday: pd,
        fixedAmount: null,
        adjustment: adj,
        isHolidayOff: false,
        received: false,
      });
    }
    return save(state);
  }

  function calcMomoVtsDueDate(txDateYmd) {
    const p = String(txDateYmd || todayYmd()).split('-').map(Number);
    const y = p[0] || 2026;
    const m = (p[1] || 1) + 1;
    const targetY = m > 12 ? y + Math.floor((m - 1) / 12) : y;
    const targetM = ((m - 1) % 12) + 1;
    return targetY + '-' + String(targetM).padStart(2, '0') + '-05';
  }

  function calcSpayLaterDueDate(txDateYmd) {
    const p = String(txDateYmd || todayYmd()).split('-').map(Number);
    const y = p[0] || 2026;
    const m = p[1] || 1;
    const d = p[2] || 1;
    const addM = d > 24 ? 2 : 1;
    const rawM = m + addM;
    const targetY = y + Math.floor((rawM - 1) / 12);
    const targetM = ((rawM - 1) % 12) + 1;
    return targetY + '-' + String(targetM).padStart(2, '0') + '-10';
  }

  function calcTikTokPayLaterDueDate(txDateYmd) {
    const p = String(txDateYmd || todayYmd()).split('-').map(Number);
    const y = p[0] || 2026;
    const m = (p[1] || 1) + 1;
    const targetY = m > 12 ? y + Math.floor((m - 1) / 12) : y;
    const targetM = ((m - 1) % 12) + 1;
    return targetY + '-' + String(targetM).padStart(2, '0') + '-10';
  }

  function findCategoryName(state, catId) {
    const all = defaultExpenseCategories().concat(state.customCategories || []);
    const found = all.find(function (c) { return c.id === catId; });
    return found ? found.name : 'Chi tiêu';
  }

  function addExpenseCategory(name) {
    const state = getState();
    const clean = String(name || '').trim();
    if (!clean) throw new Error('Vui lòng nhập tên danh mục.');
    const all = defaultExpenseCategories().concat(state.customCategories || []);
    if (all.some(function (c) { return c.name.toLowerCase() === clean.toLowerCase(); })) {
      throw new Error('Danh mục này đã tồn tại.');
    }
    const palette = ['#6366f1', '#ec4899', '#14b8a6', '#f59e0b', '#0ea5e9', '#a855f7'];
    const color = palette[(state.customCategories || []).length % palette.length];
    state.customCategories.push({ id: makeId('cat'), name: clean, color: color });
    return save(state);
  }

  function deleteExpenseCategory(catId) {
    const state = getState();
    state.customCategories = (state.customCategories || []).filter(function (c) { return c.id !== catId; });
    return save(state);
  }

  function applyTransactionObj(state, tx) {
    const amount = tx.amount;
    if (tx.kind === 'expense' && (tx.paymentSource === 'momo_vts' || tx.paymentSource === 'spaylater' || tx.paymentSource === 'other')) {
      const source = tx.paymentSource;
      const dueDate = source === 'momo_vts'
        ? calcMomoVtsDueDate(tx.date)
        : (source === 'spaylater' ? calcSpayLaterDueDate(tx.date) : calcTikTokPayLaterDueDate(tx.date));
      const ym = dueDate.slice(0, 7);
      let bill;
      if (source === 'momo_vts') {
        bill = findOrCreateUnifiedMomoVtsBill(state, ym, dueDate);
      } else {
        bill = state.debts.find(function (d) {
          return !d.isPlanned && d.source === source && d.dueDate.slice(0, 7) === ym;
        });
        if (!bill) {
          const mmYyyy = ym.slice(5, 7) + '/' + ym.slice(0, 4);
          const billTitle = source === 'spaylater' ? ('Shopee SPayLater ' + mmYyyy) : ('TikTok PayLater ' + mmYyyy);
          bill = normalizeDebt({
            id: makeId(source === 'spaylater' ? 'spay' : 'tiktok'),
            source: source,
            title: billTitle,
            dueDate: dueDate,
            amount: 0,
            paid: false,
            subItems: [],
          });
          state.debts.push(bill);
        }
      }

      const oldMetrics = getDebtMetrics(bill);
      const subId = makeId('sub-tx');
      const catLabel = findCategoryName(state, tx.category);
      const subTitle = tx.note || catLabel;
      bill.subItems.push(normalizeSubItem({
        id: subId,
        title: subTitle,
        amount: amount,
        paid: false,
        subKind: 'postpaid',
        note: 'Chi tiêu ngày ' + tx.date + ' (' + catLabel + ')',
        isFee: false,
      }, bill.subItems.length, 'postpaid'));
      bill.amount = oldMetrics.total + amount;
      bill.paid = false;
      tx.linkedDebtId = bill.id;
      tx.linkedSubItemId = subId;
      tx.linkedFeeSubItemId = null;

      if (source === 'momo_vts') {
        ensureMomoVtsFeeBill(state, ym, tx.date.slice(5, 7) + '/' + tx.date.slice(0, 4));
        tx.feeDueYm = ym;
      }
      return;
    }

    if (tx.kind === 'expense') {
      const walletTarget = tx.walletTarget === 'vault' ? 'vault' : 'spendable';
      const method = tx.method === 'cash' ? 'cash' : 'bank';
      checkWalletFunds(state.wallets, amount, walletTarget, method);
      if (walletTarget === 'vault') {
        state.wallets.debtVaultBalance -= amount;
      } else {
        state.wallets.spendableBalance -= amount;
      }
      applyChannelDelta(state.wallets, method, -amount);
    } else if (tx.kind === 'income') {
      if (tx.walletTarget === 'vault') {
        state.wallets.debtVaultBalance += amount;
      } else {
        state.wallets.spendableBalance += amount;
      }
      applyChannelDelta(state.wallets, tx.method === 'cash' ? 'cash' : 'bank', amount);
    }
  }

  function removeDebtGroupOnState(state, groupId) {
    if (!groupId) return;
    const keptDebts = [];
    state.debts.forEach(function (item) {
      if (item.groupId === groupId) {
        if (Array.isArray(item.payments) && item.payments.length > 0) {
          item.payments.slice().forEach(function (p) {
            revertPaymentOnDebtObj(state, item, p.id);
          });
        } else if (item.paidAmount > 0) {
          state.wallets.debtVaultBalance += item.paidAmount;
          applyChannelDelta(state.wallets, 'bank', item.paidAmount);
        }
        return;
      }
      if (Array.isArray(item.subItems) && item.subItems.some(function (s) { return s.groupId === groupId; })) {
        const oldMetrics = getDebtMetrics(item);
        const wasExact = oldMetrics.subSum === oldMetrics.total;
        let removedAmt = 0;
        const nextSubs = [];
        item.subItems.forEach(function (sub) {
          if (sub.groupId === groupId) {
            const linked = (item.payments || []).find(function (p) { return p.subItemId === sub.id; });
            if (linked) revertPaymentOnDebtObj(state, item, linked.id);
            removedAmt += sub.amount;
          } else {
            nextSubs.push(sub);
          }
        });
        item.subItems = nextSubs;
        item.amount = Math.max(item.paidAmount, (wasExact ? oldMetrics.total : item.amount) - removedAmt);
        item.paid = item.amount > 0 && item.paidAmount >= item.amount;
      }
      if (item.amount > 0 || (item.subItems && item.subItems.length > 0)) {
        keptDebts.push(item);
      }
    });
    state.debts = keptDebts;
  }

  function revertTransactionEffect(state, tx) {
    if (!tx) return;
    if (tx.kind === 'debt_record') {
      if (tx.groupId) {
        removeDebtGroupOnState(state, tx.groupId);
      }
      if (tx.paymentSource === 'momo_vts') {
        const feeYm = tx.feeDueYm || calcMomoVtsDueDate(tx.date).slice(0, 7);
        cleanupMomoVtsFeeBillIfUnused(state, feeYm, tx.id);
      }
      return;
    }
    if (tx.kind === 'expense') {
      if ((tx.paymentSource === 'momo_vts' || tx.paymentSource === 'spaylater' || tx.paymentSource === 'other') && tx.linkedDebtId) {
        const bill = state.debts.find(function (d) { return d.id === tx.linkedDebtId; });
        if (bill) {
          const oldMetrics = getDebtMetrics(bill);
          const wasExact = oldMetrics.subSum === oldMetrics.total;
          if (tx.linkedSubItemId && Array.isArray(bill.subItems)) {
            const subIdx = bill.subItems.findIndex(function (s) { return s.id === tx.linkedSubItemId; });
            if (subIdx !== -1) {
              const linkedPay = (bill.payments || []).find(function (p) { return p.subItemId === tx.linkedSubItemId; });
              if (linkedPay) revertPaymentOnDebtObj(state, bill, linkedPay.id);
              const removedAmt = bill.subItems[subIdx].amount;
              bill.subItems.splice(subIdx, 1);
              bill.amount = Math.max(bill.paidAmount, (wasExact ? oldMetrics.total : bill.amount) - removedAmt);
            }
          }
          bill.paid = bill.amount > 0 && bill.paidAmount >= bill.amount;
          if (bill.amount <= 0 && (!bill.subItems || bill.subItems.length === 0)) {
            state.debts = state.debts.filter(function (d) { return d.id !== bill.id; });
          }
        }
        if (tx.paymentSource === 'momo_vts') {
          const feeYm = tx.feeDueYm || calcMomoVtsDueDate(tx.date).slice(0, 7);
          cleanupMomoVtsFeeBillIfUnused(state, feeYm, tx.id);
        }
        return;
      }
      if (tx.walletTarget === 'vault') {
        state.wallets.debtVaultBalance += tx.amount;
      } else {
        state.wallets.spendableBalance += tx.amount;
      }
      applyChannelDelta(state.wallets, tx.method === 'cash' ? 'cash' : 'bank', tx.amount);
    } else if (tx.kind === 'income') {
      if (tx.walletTarget === 'split') {
        const saved = Math.min(tx.amount, Math.max(0, Number(tx.savedToVault) || 0));
        const kept = tx.amount - saved;
        const method = tx.method === 'cash' ? 'cash' : 'bank';
        if ((Number(state.wallets.debtVaultBalance) || 0) < saved) {
          throw new Error('Hũ Khóa Trả Nợ không còn đủ ' + saved.toLocaleString('vi-VN') + 'đ để hoàn tác giao dịch nhận lương này.');
        }
        if ((Number(state.wallets.spendableBalance) || 0) < kept) {
          throw new Error('Ví Tiêu Xài không còn đủ ' + kept.toLocaleString('vi-VN') + 'đ để hoàn tác giao dịch nhận lương này.');
        }
        if (method === 'bank' && (Number(state.wallets.bankBalance) || 0) < tx.amount) {
          throw new Error('Kênh Ngân hàng không còn đủ ' + tx.amount.toLocaleString('vi-VN') + 'đ để hoàn tác giao dịch nhận lương này.');
        }
        if (method === 'cash' && (Number(state.wallets.cashBalance) || 0) < tx.amount) {
          throw new Error('Kênh Tiền mặt không còn đủ ' + tx.amount.toLocaleString('vi-VN') + 'đ để hoàn tác giao dịch nhận lương này.');
        }
        state.wallets.debtVaultBalance -= saved;
        state.wallets.spendableBalance -= kept;
        applyChannelDelta(state.wallets, method, -tx.amount);
        let pd = tx.paydayDate;
        if (!pd && tx.bucket === 'wage' && tx.note) {
          const match = String(tx.note).match(/(\d{4}-\d{2}-\d{2})/);
          if (match) pd = match[1];
        }
        if (pd) {
          resetPaydayOverrideReceived(state, pd);
        }
      } else {
        const walletTarget = tx.walletTarget === 'vault' ? 'vault' : 'spendable';
        const method = tx.method === 'cash' ? 'cash' : 'bank';
        checkWalletFunds(state.wallets, tx.amount, walletTarget, method);
        if (walletTarget === 'vault') {
          state.wallets.debtVaultBalance -= tx.amount;
        } else {
          state.wallets.spendableBalance -= tx.amount;
        }
        applyChannelDelta(state.wallets, method, -tx.amount);
      }
      if (tx.bucket === 'loan') {
        if (state.momoLoan && state.momoLoan.disburseTxId === tx.id) {
          state.momoLoan.disbursed = false;
          state.momoLoan.disburseTxId = null;
        }
        (state.debts || []).forEach(function (d) {
          if (d.disburseTxId === tx.id) {
            d.disburseTxId = null;
            if (!d.paid && d.paidAmount === 0) {
              d.isPlanned = true;
            }
          }
        });
      }
    } else if (tx.kind === 'debt_payment') {
      if (tx.debtId && tx.paymentId) {
        const debt = state.debts.find(function (d) { return d.id === tx.debtId; });
        if (debt) {
          revertPaymentOnDebtObj(state, debt, tx.paymentId);
          return;
        }
      }
      if (tx.bucket === 'momo_loan' && tx.momoLoanK) {
        const idxK = state.momoLoan.paidInstallments.indexOf(Number(tx.momoLoanK));
        if (idxK !== -1) state.momoLoan.paidInstallments.splice(idxK, 1);
        refundWalletBreakdown(state.wallets, { fromVault: tx.fromVault || 0, fromSpendable: tx.fromSpendable || 0 }, tx.amount);
        applyChannelDelta(state.wallets, tx.method === 'cash' ? 'cash' : 'bank', tx.amount);
        return;
      }
      if (tx.walletTarget === 'spendable') {
        state.wallets.spendableBalance += tx.amount;
      } else {
        state.wallets.debtVaultBalance += tx.amount;
      }
      applyChannelDelta(state.wallets, tx.method === 'cash' ? 'cash' : 'bank', tx.amount);
    } else if (tx.kind === 'vault_transfer') {
      if (tx.bucket === 'bank_to_cash') {
        if (state.wallets.cashBalance < tx.amount) throw new Error('Kênh Tiền mặt không còn đủ tiền để hoàn tác giao dịch chuyển kênh này.');
        state.wallets.cashBalance -= tx.amount;
        state.wallets.bankBalance += tx.amount;
      } else if (tx.bucket === 'cash_to_bank') {
        if (state.wallets.bankBalance < tx.amount) throw new Error('Kênh Ngân hàng không còn đủ tiền để hoàn tác giao dịch chuyển kênh này.');
        state.wallets.bankBalance -= tx.amount;
        state.wallets.cashBalance += tx.amount;
      } else if (tx.bucket === 'to_vault') {
        if (state.wallets.debtVaultBalance < tx.amount) throw new Error('Hũ Khóa Trả Nợ không còn đủ tiền để hoàn tác giao dịch chuyển ví này.');
        state.wallets.debtVaultBalance -= tx.amount;
        state.wallets.spendableBalance += tx.amount;
      } else if (tx.bucket === 'to_spendable') {
        if (state.wallets.spendableBalance < tx.amount) throw new Error('Ví Tiêu Xài không còn đủ tiền để hoàn tác giao dịch chuyển ví này.');
        state.wallets.spendableBalance -= tx.amount;
        state.wallets.debtVaultBalance += tx.amount;
      }
    }
  }

  function applyWidgetActions(actions) {
    const result = { appliedCount: 0, processedIds: [], conflicts: [] };
    if (!Array.isArray(actions) || !actions.length) return result;
    const state = getState();
    // Keep recent IDs even after deletion or rejection, and check older ledger entries too.
    const known = new Set(state.appliedWidgetActionIds);
    state.transactions.forEach(function (tx) { known.add(tx.id); });
    const processed = new Set();
    function timestamp(action) {
      return Number.isSafeInteger(action.createdAt) ? action.createdAt : 0;
    }
    const ordered = actions.filter(function (a) { return a && typeof a.id === 'string' && a.id; })
      .sort(function (a, b) { return timestamp(a) - timestamp(b); });
    ordered.forEach(function (action) {
      const id = action.id;
      processed.add(id);
      if (known.has(id)) return;
      const amount = action.amount;
      if (!Number.isSafeInteger(amount) || amount <= 0) return;
      const type = action.type;
      if (type !== 'quick_expense' && type !== 'transfer_to_vault') return;
      const method = action.method === 'cash' ? 'cash' : 'bank';
      known.add(id);
      state.appliedWidgetActionIds.push(id);
      try {
        checkWalletFunds(state.wallets, amount, 'spendable', type === 'quick_expense' ? method : null);
      } catch (err) {
        result.conflicts.push({ id, type, amount, reason: err.message });
        return;
      }
      const tx = {
        id: id,
        date: typeof action.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(action.date) ? action.date : state.today,
        time: normalizeTimeHm(typeof action.time === 'string' ? action.time : '', nowTimeHm()),
        createdAt: timestamp(action) || Date.now(),
        walletTarget: 'spendable',
        amount: amount,
        note: typeof action.note === 'string' ? action.note.trim() : '',
      };
      if (type === 'quick_expense') {
        tx.kind = 'expense';
        tx.bucket = 'living';
        tx.category = typeof action.category === 'string' && action.category || 'other';
        tx.method = method;
        tx.paymentSource = 'spendable';
        tx.receiptId = null;
        tx.note = tx.note || findCategoryName(state, tx.category);
        applyTransactionObj(state, tx);
      } else {
        const wLabels = getWalletLabels(state);
        tx.kind = 'vault_transfer';
        tx.bucket = 'to_vault';
        tx.note = tx.note || ('Chuyển từ ' + wLabels.spendable + ' sang ' + wLabels.vault);
        state.wallets.spendableBalance -= tx.amount;
        state.wallets.debtVaultBalance += tx.amount;
      }
      state.transactions.push(tx);
      result.appliedCount += 1;
    });
    if (result.appliedCount || result.conflicts.length) {
      if (result.appliedCount) sortTransactionsDesc(state.transactions);
      // Never acknowledge a native batch on the strength of an in-memory fallback.
      save(state);
    }
    result.processedIds = Array.from(processed);
    return result;
  }

  function addTransaction(opts) {
    const state = getState();
    const amount = Math.max(0, Math.round(Number(opts.amount) || 0));
    if (amount <= 0) throw new Error('Số tiền phải lớn hơn 0.');
    const kind = opts.kind === 'income' ? 'income' : 'expense';
    const rawPaySrc = opts.paymentSource || opts.walletTarget || 'spendable';
    const paymentSource = kind === 'expense' && ['spendable', 'vault', 'momo_vts', 'spaylater', 'other'].indexOf(rawPaySrc) !== -1
      ? rawPaySrc
      : (rawPaySrc === 'vault' ? 'vault' : 'spendable');
    const walletTarget = paymentSource === 'vault' ? 'vault' : (paymentSource === 'spendable' ? 'spendable' : paymentSource);
    const bucket = String(opts.bucket || (kind === 'expense' ? 'living' : 'other_income'));
    const category = kind === 'expense' ? String(opts.category || 'other') : String(opts.category || 'income');
    const date = /^\d{4}-\d{2}-\d{2}$/.test(String(opts.date || '')) ? opts.date : state.today;
    const note = String(opts.note || '').trim() || (kind === 'expense' ? findCategoryName(state, category) : 'Thu nhập');

    const method = opts.method === 'bank' ? 'bank' : 'cash';

    const tx = {
      id: makeId('tx'),
      date: date,
      time: normalizeTimeHm(opts.time, nowTimeHm()),
      createdAt: Date.now(),
      kind: kind,
      bucket: bucket,
      category: category,
      method: method,
      paymentSource: paymentSource,
      walletTarget: walletTarget,
      receiptId: opts.receiptId ? String(opts.receiptId) : null,
      amount: amount,
      note: note,
    };
    applyTransactionObj(state, tx);
    state.transactions.unshift(tx);
    sortTransactionsDesc(state.transactions);
    return save(state);
  }

  function updateTransaction(txId, opts) {
    const state = getState();
    const idx = state.transactions.findIndex(function (t) { return t.id === txId; });
    if (idx === -1) throw new Error('Không tìm thấy giao dịch.');
    const oldTx = state.transactions[idx];
    if (oldTx.walletTarget === 'split' || oldTx.bucket === 'loan') {
      throw new Error('Không thể sửa trực tiếp giao dịch lương chia ngăn hoặc giải ngân; hãy hoàn tác tại tab Ví hoặc Dư nợ.');
    }
    if (oldTx.kind !== 'expense' && oldTx.kind !== 'income') {
      throw new Error('Chỉ có thể chỉnh sửa trực tiếp giao dịch Thu hoặc Chi. Với Trả nợ/Chuyển ví, hãy xóa rồi thao tác lại.');
    }
    const nextAmount = Math.max(0, Math.round(Number(opts.amount != null ? opts.amount : oldTx.amount) || 0));
    if (nextAmount <= 0) throw new Error('Số tiền phải lớn hơn 0.');
    const nextKind = opts.kind === 'income' ? 'income' : (opts.kind === 'expense' ? 'expense' : oldTx.kind);
    const rawPaySrc = opts.paymentSource || opts.walletTarget || oldTx.paymentSource || oldTx.walletTarget || 'spendable';
    const nextPaySrc = nextKind === 'expense' && ['spendable', 'vault', 'momo_vts', 'spaylater', 'other'].indexOf(rawPaySrc) !== -1
      ? rawPaySrc
      : (rawPaySrc === 'vault' ? 'vault' : 'spendable');

    revertTransactionEffect(state, oldTx);
    const updatedTx = {
      id: oldTx.id,
      date: /^\d{4}-\d{2}-\d{2}$/.test(String(opts.date || '')) ? opts.date : oldTx.date,
      time: opts.time != null ? normalizeTimeHm(opts.time, oldTx.time || '') : (oldTx.time || ''),
      createdAt: oldTx.createdAt || Date.now(),
      kind: nextKind,
      bucket: String(opts.bucket || oldTx.bucket || 'living'),
      category: String(opts.category || oldTx.category || 'other'),
      paymentSource: nextPaySrc,
      method: opts.method === 'bank' ? 'bank' : (opts.method === 'cash' ? 'cash' : (oldTx.method || 'cash')),
      walletTarget: nextPaySrc === 'vault' ? 'vault' : (nextPaySrc === 'spendable' ? 'spendable' : nextPaySrc),
      receiptId: opts.receiptId !== undefined ? (opts.receiptId ? String(opts.receiptId) : null) : (oldTx.receiptId || null),
      amount: nextAmount,
      note: String(opts.note != null ? opts.note : oldTx.note).trim() || findCategoryName(state, opts.category || oldTx.category),
    };
    applyTransactionObj(state, updatedTx);
    state.transactions[idx] = updatedTx;
    sortTransactionsDesc(state.transactions);
    return save(state);
  }

  function deleteTransaction(txId) {
    const state = getState();
    const tx = state.transactions.find(function (t) { return t.id === txId; });
    if (!tx) return state;
    revertTransactionEffect(state, tx);
    state.transactions = state.transactions.filter(function (t) { return t.id !== txId; });
    const saved = save(state);
    if (tx.receiptId) cleanupReceiptIds([tx.receiptId]);
    return saved;
  }

  function deleteTransactionsBulk(txIds) {
    const uniqueIds = Array.from(new Set(Array.isArray(txIds) ? txIds : []));
    if (uniqueIds.length === 0) return getState();
    const state = getState();
    const targets = [];
    uniqueIds.forEach(function (txId) {
      const tx = state.transactions.find(function (t) { return t.id === txId; });
      if (tx) targets.push(tx);
    });
    if (targets.length === 0) return state;
    function revertPriority(tx) {
      if (tx.kind === 'expense' || tx.kind === 'debt_payment') return 0;
      if (tx.kind === 'vault_transfer') return 1;
      return 2;
    }
    targets.sort(function (a, b) {
      return revertPriority(a) - revertPriority(b);
    });
    const removedReceipts = [];
    targets.forEach(function (tx) {
      if (tx.receiptId) removedReceipts.push(tx.receiptId);
      revertTransactionEffect(state, tx);
      state.transactions = state.transactions.filter(function (t) { return t.id !== tx.id; });
    });
    const saved = save(state);
    if (removedReceipts.length > 0) cleanupReceiptIds(removedReceipts);
    return saved;
  }

  function loadDemoSample() {
    const demo = createEmptyState();
    demo.useRealTime = true;
    demo.today = todayYmd();
    demo.viewWeekMonday = null;
    demo.wallets = { spendableBalance: 450000, debtVaultBalance: 1550000, cashBalance: 200000, bankBalance: 1800000 };
    demo.budgetConfig.customFunds = [
      { id: 'demo-gift', name: 'Quỹ Quà Tết mẫu', targetAmount: 800000, targetDate: '2027-02-01' },
      { id: 'demo-trip', name: 'Quỹ Dự phòng xe', targetAmount: 300000, targetDate: '2027-01-15' },
    ];
    demo.debts = [
      { id: 'demo-d1', source: 'spaylater', title: 'Hóa đơn mẫu kỳ 1', dueDate: '2026-12-10', amount: 1200000, paid: false },
      {
        id: 'demo-d2',
        source: 'momo_vts',
        title: 'Hóa đơn mẫu kỳ 2',
        dueDate: '2027-01-05',
        amount: 950000,
        paid: false,
        subItems: [
          { id: 'dm-s1', title: 'Món mua sắm mẫu A (Kỳ 2/3)', amount: 550000, paid: false },
          { id: 'dm-s2', title: 'Món mua sắm mẫu B (Kỳ 1/2)', amount: 400000, paid: false },
        ],
      },
    ];
    demo.courses = [
      { id: 'dm-1', name: 'Tiếng Anh học phần 1', code: 'ENG101', weekday: 1, startPeriod: 7, endPeriod: 9, room: 'P.201-K1', startDate: '2026-11-09', endDate: '2027-01-15' },
      { id: 'dm-2', name: 'Toán kỹ thuật ứng dụng', code: 'MATH102', weekday: 1, startPeriod: 10, endPeriod: 12, room: 'P.405-K1', startDate: '2026-11-09', endDate: '2027-01-15' },
      { id: 'dm-3', name: 'Kỹ năng giao tiếp', code: 'SKL201', weekday: 3, startPeriod: 7, endPeriod: 8, room: 'P.104-B1', startDate: '2026-11-09', endDate: '2027-01-15' },
      { id: 'dm-4', name: 'Tiếng Anh học phần 1', code: 'ENG101', weekday: 4, startPeriod: 7, endPeriod: 9, room: 'P.203-K1', startDate: '2026-11-09', endDate: '2027-01-15' },
      { id: 'dm-5', name: 'Toán kỹ thuật ứng dụng', code: 'MATH102', weekday: 4, startPeriod: 10, endPeriod: 12, room: 'P.302-A2', startDate: '2026-11-09', endDate: '2027-01-15' },
      { id: 'dm-6', name: 'Kỹ năng giao tiếp', code: 'SKL201', weekday: 6, startPeriod: 7, endPeriod: 8, room: 'P.104-B1', startDate: '2026-11-09', endDate: '2027-01-15' },
    ];
    demo.weeklyShiftTemplate = [null, 'S10', 'S17', null, 'S10', 'S17', 'S11'];
    return save(demo);
  }

  function replaceCourses(courses) {
    const state = getState();
    state.courses = (Array.isArray(courses) ? courses : []).map(function (c, i) {
      return normalizeCourse(c, state.today, i);
    });
    return save(state);
  }

  function mergeCourses(courses) {
    const state = getState();
    const sig = function (c) {
      return [c.code || c.name, c.weekday, c.startPeriod, c.endPeriod, c.startDate].join('|');
    };
    const seen = new Set(state.courses.map(sig));
    (Array.isArray(courses) ? courses : []).forEach(function (c, i) {
      const norm = normalizeCourse(c, state.today, i);
      const k = sig(norm);
      if (!seen.has(k)) {
        seen.add(k);
        state.courses.push(norm);
      }
    });
    return save(state);
  }

  const CAL_SHIFTS_COLLAPSED_KEY = 'tempo_cal_shifts_collapsed';
  let calShiftsCollapsedFallback = false;

  function getCalendarShiftsCollapsed() {
    try {
      if (typeof localStorage !== 'undefined') {
        return localStorage.getItem(CAL_SHIFTS_COLLAPSED_KEY) === '1';
      }
    } catch (_) {}
    return calShiftsCollapsedFallback;
  }

  function setCalendarShiftsCollapsed(collapsed) {
    const val = !!collapsed;
    calShiftsCollapsedFallback = val;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(CAL_SHIFTS_COLLAPSED_KEY, val ? '1' : '0');
      }
    } catch (_) {}
    return val;
  }

  function addCourse(c) {
    return mergeCourses([c]);
  }

  function updateCourse(courseId, patch) {
    const state = getState();
    const idx = state.courses.findIndex(function (c) { return c.id === courseId; });
    if (idx < 0) throw new Error('Không tìm thấy môn học.');
    const prev = state.courses[idx];
    const p = patch || {};
    const name = p.name !== undefined ? String(p.name || '').trim() : prev.name;
    if (!name) throw new Error('Vui lòng nhập tên môn học.');
    const rawStartP = p.startPeriod !== undefined ? Number(p.startPeriod) : prev.startPeriod;
    const rawEndP = p.endPeriod !== undefined ? Number(p.endPeriod) : prev.endPeriod;
    const startPeriod = Math.min(15, Math.max(1, Math.round(rawStartP || 1)));
    const endPeriod = Math.min(15, Math.max(1, Math.round(rawEndP || startPeriod)));
    if (endPeriod < startPeriod) {
      throw new Error('Tiết kết thúc phải lớn hơn hoặc bằng tiết bắt đầu.');
    }
    const startDate = String(p.startDate !== undefined ? p.startDate : (prev.startDate || state.today)).trim() || state.today;
    const endDate = String(p.endDate !== undefined ? p.endDate : (prev.endDate || startDate)).trim() || startDate;
    if (endDate < startDate) {
      throw new Error('Ngày kết thúc phải sau hoặc bằng ngày bắt đầu.');
    }
    state.courses[idx] = {
      id: prev.id,
      name: name,
      code: String(p.code !== undefined ? p.code : (prev.code || '')).trim(),
      weekday: Math.min(7, Math.max(1, Math.round(Number(p.weekday !== undefined ? p.weekday : prev.weekday) || 1))),
      startPeriod: startPeriod,
      endPeriod: endPeriod,
      room: String(p.room !== undefined ? p.room : (prev.room || '')).trim(),
      startDate: startDate,
      endDate: endDate,
      excludedDates: p.excludedDates !== undefined ? normalizeDateList(p.excludedDates) : normalizeDateList(prev.excludedDates),
      sessionNotes: p.sessionNotes !== undefined ? normalizeSessionNotes(p.sessionNotes) : normalizeSessionNotes(prev.sessionNotes),
      hideFromFamily: p.hideFromFamily !== undefined ? Boolean(p.hideFromFamily) : Boolean(prev.hideFromFamily),
    };
    return save(state);
  }

  function toggleCourseExcludedDate(courseId, dateYmd) {
    const d = String(dateYmd || '').trim();
    if (!isValidYmd(d)) throw new Error('Ngày không hợp lệ.');
    const state = getState();
    const idx = state.courses.findIndex(function (c) { return c.id === courseId; });
    if (idx < 0) throw new Error('Không tìm thấy môn học.');
    const list = normalizeDateList(state.courses[idx].excludedDates);
    const pos = list.indexOf(d);
    let excluded = false;
    if (pos >= 0) {
      list.splice(pos, 1);
    } else {
      list.push(d);
      list.sort();
      excluded = true;
    }
    state.courses[idx].excludedDates = list;
    const saved = save(state);
    return { excluded: excluded, state: saved };
  }

  function endCourseEarlyFromDate(courseId, dateYmd) {
    const d = String(dateYmd || '').trim();
    if (!isValidYmd(d)) throw new Error('Ngày không hợp lệ.');
    const state = getState();
    const idx = state.courses.findIndex(function (c) { return c.id === courseId; });
    if (idx < 0) throw new Error('Không tìm thấy môn học.');
    const prevDay = addDaysYmd(d, -1);
    if (prevDay < state.courses[idx].startDate) {
      throw new Error('Ngày này là buổi đầu tiên của môn học. Hãy dùng "Nghỉ riêng buổi này" hoặc "Xóa môn học".');
    }
    state.courses[idx].endDate = prevDay;
    state.courses[idx].excludedDates = normalizeDateList(state.courses[idx].excludedDates).filter(function (x) {
      return x <= prevDay;
    });
    const saved = save(state);
    return { endDate: prevDay, state: saved };
  }

  function setCourseSessionNote(courseId, dateYmd, note) {
    const d = String(dateYmd || '').trim();
    if (!isValidYmd(d)) throw new Error('Ngày không hợp lệ.');
    const state = getState();
    const idx = state.courses.findIndex(function (c) { return c.id === courseId; });
    if (idx < 0) throw new Error('Không tìm thấy môn học.');
    const notes = normalizeSessionNotes(state.courses[idx].sessionNotes);
    const clean = String(note == null ? '' : note).trim().slice(0, 240);
    if (clean) notes[d] = clean;
    else delete notes[d];
    state.courses[idx].sessionNotes = notes;
    return save(state);
  }

  function toggleEventExcludedDate(eventId, dateYmd) {
    const d = String(dateYmd || '').trim();
    if (!isValidYmd(d)) throw new Error('Ngày không hợp lệ.');
    const state = getState();
    const idx = state.customEvents.findIndex(function (e) { return e.id === eventId; });
    if (idx < 0) throw new Error('Không tìm thấy sự kiện.');
    const list = normalizeDateList(state.customEvents[idx].excludedDates);
    const pos = list.indexOf(d);
    let excluded = false;
    if (pos >= 0) {
      list.splice(pos, 1);
    } else {
      list.push(d);
      list.sort();
      excluded = true;
    }
    state.customEvents[idx].excludedDates = list;
    const saved = save(state);
    return { excluded: excluded, state: saved };
  }

  function setEventSessionNote(eventId, dateYmd, note) {
    const d = String(dateYmd || '').trim();
    if (!isValidYmd(d)) throw new Error('Ngày không hợp lệ.');
    const state = getState();
    const idx = state.customEvents.findIndex(function (e) { return e.id === eventId; });
    if (idx < 0) throw new Error('Không tìm thấy sự kiện.');
    const notes = normalizeSessionNotes(state.customEvents[idx].sessionNotes);
    const clean = String(note == null ? '' : note).trim().slice(0, 240);
    if (clean) notes[d] = clean;
    else delete notes[d];
    state.customEvents[idx].sessionNotes = notes;
    return save(state);
  }

  function deleteCourse(courseId) {
    const state = getState();
    state.courses = state.courses.filter(function (c) { return c.id !== courseId; });
    return save(state);
  }

  function updateBellSchedule(bells, presetId) {
    const state = getState();
    state.bellSchedule = (Array.isArray(bells) ? bells : []).map(function (b) {
      return {
        period: Math.min(15, Math.max(1, Number(b.period) || 1)),
        startMin: Number(b.startMin) || 420,
        endMin: Number(b.endMin) || 470,
      };
    }).sort(function (a, b) { return a.period - b.period; });
    state.bellPresetId = presetId ? String(presetId) : 'custom';
    return save(state);
  }

  function applyBellPreset(presetId) {
    const preset = BELL_PRESETS.find(function (p) { return p.id === presetId; });
    if (!preset) throw new Error('Không tìm thấy bộ khung giờ tiết.');
    return updateBellSchedule(preset.bells(), preset.id);
  }

  function resetBellSchedule() {
    return applyBellPreset('vn-uni-50-0700');
  }

  function updateShiftRates(rates) {
    const state = getState();
    state.shiftRates = (Array.isArray(rates) ? rates : []).map(normalizeShiftRate);
    return save(state);
  }

  function addShiftRate(rate) {
    const state = getState();
    const rawCode = String((rate && rate.code) || '').trim().toUpperCase();
    if (!rawCode) throw new Error('Vui lòng nhập mã ca làm.');
    if (state.shiftRates.some(function (r) { return r.code.toUpperCase() === rawCode; })) {
      throw new Error('Mã ca "' + rawCode + '" đã tồn tại.');
    }
    const norm = normalizeShiftRate(Object.assign({}, rate, { code: rawCode }));
    state.shiftRates.push(norm);
    return save(state);
  }

  function updateShiftRate(code, patch) {
    const state = getState();
    const target = String(code || '').trim().toUpperCase();
    const idx = state.shiftRates.findIndex(function (r) { return r.code.toUpperCase() === target; });
    if (idx < 0) throw new Error('Không tìm thấy ca làm "' + target + '".');
    const prev = state.shiftRates[idx];
    const nextStart = patch && patch.startMin != null ? Number(patch.startMin) : prev.startMin;
    const nextEnd = patch && patch.endMin != null ? Number(patch.endMin) : prev.endMin;
    const hoursChanged = nextStart !== prev.startMin || nextEnd !== prev.endMin;
    const labelOverride = patch && patch.label !== undefined
      ? patch.label
      : (hoursChanged ? '' : prev.label);
    const merged = Object.assign({}, prev, patch || {}, {
      code: prev.code,
      startMin: nextStart,
      endMin: nextEnd,
      label: labelOverride,
    });
    state.shiftRates[idx] = normalizeShiftRate(merged);
    return save(state);
  }

  function deleteShiftRate(code) {
    const state = getState();
    if (state.shiftRates.length <= 1) {
      throw new Error('Cần giữ lại ít nhất 1 ca làm (hoặc tắt chế độ đi làm theo ca).');
    }
    const target = String(code || '').trim().toUpperCase();
    state.shiftRates = state.shiftRates.filter(function (r) { return r.code.toUpperCase() !== target; });
    state.weeklyShiftTemplate = (state.weeklyShiftTemplate || []).map(function (c) {
      return c && String(c).toUpperCase() === target ? null : c;
    });
    return save(state);
  }

  function addCustomEvent(ev) {
    const state = getState();
    if (!ev || !String(ev.title || '').trim()) {
      throw new Error('Vui lòng nhập tên sự kiện.');
    }
    const norm = normalizeCustomEvent(ev, state.today);
    state.customEvents.push(norm);
    return save(state);
  }

  function updateCustomEvent(id, patch) {
    const state = getState();
    const idx = state.customEvents.findIndex(function (e) { return e.id === id; });
    if (idx < 0) throw new Error('Không tìm thấy sự kiện.');
    const merged = Object.assign({}, state.customEvents[idx], patch || {}, { id: id });
    state.customEvents[idx] = normalizeCustomEvent(merged, state.today);
    return save(state);
  }

  function deleteCustomEvent(id) {
    const state = getState();
    state.customEvents = state.customEvents.filter(function (e) { return e.id !== id; });
    return save(state);
  }

  function setEnableShiftWork(enabled) {
    const state = getState();
    state.enableShiftWork = !!enabled;
    return save(state);
  }

  function setSchoolPortalUrl(url) {
    const state = getState();
    const clean = String(url || '').trim();
    if (clean && !/^https:\/\//i.test(clean)) {
      throw new Error('Địa chỉ cổng trường phải bắt đầu bằng https://');
    }
    state.schoolPortalUrl = clean;
    return save(state);
  }

  function getWalletLabels(state) {
    const s = state || getState();
    return normalizeWalletLabels(s && s.walletLabels);
  }

  function updateWalletLabels(patch) {
    const state = getState();
    state.walletLabels = normalizeWalletLabels(Object.assign({}, state.walletLabels, patch || {}));
    return save(state);
  }

  function setEnableDebtTracking(enabled) {
    const state = getState();
    state.enableDebtTracking = !!enabled;
    return save(state);
  }

  function getLoanPackageName(state) {
    const s = state || getState();
    const n = s && s.momoLoan && typeof s.momoLoan.packageName === 'string'
      ? s.momoLoan.packageName.trim()
      : '';
    return n || 'Gói vay trả góp';
  }

  function updatePaySchedule(patch) {
    const state = getState();
    state.paySchedule = normalizePaySchedule(Object.assign({}, state.paySchedule, patch || {}));
    return save(state);
  }

  function getDebtSources(state) {
    const s = state || getState();
    return Array.isArray(s && s.debtSources) && s.debtSources.length
      ? s.debtSources
      : defaultDebtSources();
  }

  function getDebtSourceLabel(srcId, state) {
    const list = getDebtSources(state);
    const found = list.find(function (x) { return x.id === srcId; });
    if (found && found.label) return found.label;
    if (srcId === 'momo_vts') return 'MoMo VTS';
    if (srcId === 'spaylater') return 'SPayLater';
    if (srcId === 'momo_loan') return getLoanPackageName(state);
    return 'Khác / Trả sau';
  }

  function getDebtSourceColor(srcId, state) {
    const list = getDebtSources(state);
    const found = list.find(function (x) { return x.id === srcId; });
    return found && found.color ? found.color : '#64748b';
  }

  function addDebtSource(src) {
    const state = getState();
    const label = String((src && src.label) || '').trim();
    if (!label) throw new Error('Vui lòng nhập tên nguồn nợ.');
    const rawId = src && src.id
      ? String(src.id).trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_')
      : ('src_' + Date.now().toString(36));
    if (!Array.isArray(state.debtSources) || !state.debtSources.length) {
      state.debtSources = defaultDebtSources();
    }
    if (state.debtSources.some(function (x) { return x.id === rawId; })) {
      throw new Error('Mã nguồn nợ "' + rawId + '" đã tồn tại.');
    }
    state.debtSources.push(normalizeDebtSource({
      id: rawId,
      label: label,
      color: (src && src.color) || '#0ea5e9',
      hidden: false,
    }));
    return save(state);
  }

  function updateDebtSource(id, patch) {
    const state = getState();
    if (!Array.isArray(state.debtSources) || !state.debtSources.length) {
      state.debtSources = defaultDebtSources();
    }
    const idx = state.debtSources.findIndex(function (x) { return x.id === id; });
    if (idx < 0) throw new Error('Không tìm thấy nguồn nợ.');
    const merged = Object.assign({}, state.debtSources[idx], patch || {}, { id: id });
    state.debtSources[idx] = normalizeDebtSource(merged);
    return save(state);
  }

  function deleteDebtSource(id) {
    const state = getState();
    if (['momo_vts', 'spaylater', 'momo_loan', 'other'].indexOf(id) !== -1) {
      return updateDebtSource(id, { hidden: true });
    }
    state.debtSources = (state.debtSources || []).filter(function (x) { return x.id !== id; });
    (state.debts || []).forEach(function (d) {
      if (d.source === id) d.source = 'other';
    });
    return save(state);
  }

  function addRecurringIncome(inc) {
    const state = getState();
    if (!inc || !String(inc.name || '').trim()) {
      throw new Error('Vui lòng nhập tên khoản thu định kỳ.');
    }
    const amt = Math.round(Number(inc.amount) || 0);
    if (amt <= 0) throw new Error('Số tiền thu định kỳ phải lớn hơn 0.');
    if (!Array.isArray(state.recurringIncomes)) state.recurringIncomes = [];
    state.recurringIncomes.push(normalizeRecurringIncome(Object.assign({}, inc, { amount: amt })));
    return save(state);
  }

  function updateRecurringIncome(id, patch) {
    const state = getState();
    if (!Array.isArray(state.recurringIncomes)) state.recurringIncomes = [];
    const idx = state.recurringIncomes.findIndex(function (x) { return x.id === id; });
    if (idx < 0) throw new Error('Không tìm thấy khoản thu định kỳ.');
    const merged = Object.assign({}, state.recurringIncomes[idx], patch || {}, { id: id });
    state.recurringIncomes[idx] = normalizeRecurringIncome(merged);
    return save(state);
  }

  function deleteRecurringIncome(id) {
    const state = getState();
    state.recurringIncomes = (state.recurringIncomes || []).filter(function (x) { return x.id !== id; });
    return save(state);
  }

  function toggleRecurringIncome(id) {
    const state = getState();
    const item = (state.recurringIncomes || []).find(function (x) { return x.id === id; });
    if (!item) return state;
    item.enabled = !item.enabled;
    return save(state);
  }

  global.TempoStore = {
    createEmptyState: createEmptyState,
    load: load,
    save: save,
    getState: getState,
    subscribe: subscribe,
    importJsonText: importJsonText,
    exportJsonText: exportJsonText,
    resetToEmpty: resetToEmpty,
    addCustomFund: addCustomFund,
    updateCustomFund: updateCustomFund,
    deleteCustomFund: deleteCustomFund,
    receiveSalaryCustom: receiveSalaryCustom,
    findPaydaySalaryTx: findPaydaySalaryTx,
    undoPaydaySalary: undoPaydaySalary,
    transferWallets: transferWallets,
    transferChannels: transferChannels,
    setWalletBalances: setWalletBalances,
    getDebtMetrics: getDebtMetrics,
    calcDebtSchedulePreview: calcDebtSchedulePreview,
    toggleDebtPaid: toggleDebtPaid,
    payDebtPartial: payDebtPartial,
    undoDebtPayment: undoDebtPayment,
    toggleSubItemPaid: toggleSubItemPaid,
    getMonthPaymentPlan: getMonthPaymentPlan,
    addMonthsSameDayYmd: addMonthsSameDayYmd,
    payMonthDebts: payMonthDebts,
    addDebtPlan: addDebtPlan,
    updateDebtItem: updateDebtItem,
    deleteDebtItem: deleteDebtItem,
    deleteDebtGroup: deleteDebtGroup,
    addSubItemToDebt: addSubItemToDebt,
    updateSubItem: updateSubItem,
    deleteSubItem: deleteSubItem,
    activatePlannedDebt: activatePlannedDebt,
    updateMomoLoan: updateMomoLoan,
    toggleMomoDisbursed: toggleMomoDisbursed,
    toggleMomoInstallment: toggleMomoInstallment,
    updateBudgetConfig: updateBudgetConfig,
    todayYmd: todayYmd,
    nowTimeHm: nowTimeHm,
    syncRealTimeClock: syncRealTimeClock,
    enableRealTime: enableRealTime,
    setToday: setToday,
    setViewWeekMonday: setViewWeekMonday,
    setShiftForDate: setShiftForDate,
    weeklyTemplatePay: weeklyTemplatePay,
    setWeeklyShiftTemplate: setWeeklyShiftTemplate,
    setWeeklyTemplateDay: setWeeklyTemplateDay,
    copyPreviousWeekShifts: copyPreviousWeekShifts,
    clearWeekShifts: clearWeekShifts,
    togglePaydayHolidayOff: togglePaydayHolidayOff,
    setPaydayAdjustment: setPaydayAdjustment,
    addTransaction: addTransaction,
    applyWidgetActions: applyWidgetActions,
    updateTransaction: updateTransaction,
    deleteTransaction: deleteTransaction,
    deleteTransactionsBulk: deleteTransactionsBulk,
    defaultExpenseCategories: defaultExpenseCategories,
    addExpenseCategory: addExpenseCategory,
    deleteExpenseCategory: deleteExpenseCategory,
    calcMomoVtsDueDate: calcMomoVtsDueDate,
    calcSpayLaterDueDate: calcSpayLaterDueDate,
    calcTikTokPayLaterDueDate: calcTikTokPayLaterDueDate,
    replaceCourses: replaceCourses,
    mergeCourses: mergeCourses,
    addCourse: addCourse,
    updateCourse: updateCourse,
    deleteCourse: deleteCourse,
    toggleCourseExcludedDate: toggleCourseExcludedDate,
    endCourseEarlyFromDate: endCourseEarlyFromDate,
    setCourseSessionNote: setCourseSessionNote,
    getCalendarShiftsCollapsed: getCalendarShiftsCollapsed,
    setCalendarShiftsCollapsed: setCalendarShiftsCollapsed,
    getBellPresets: getBellPresets,
    applyBellPreset: applyBellPreset,
    getEventCategories: getEventCategories,
    addCustomEvent: addCustomEvent,
    updateCustomEvent: updateCustomEvent,
    deleteCustomEvent: deleteCustomEvent,
    toggleEventExcludedDate: toggleEventExcludedDate,
    setEventSessionNote: setEventSessionNote,
    calcShiftPay: calcShiftPay,
    addShiftRate: addShiftRate,
    updateShiftRate: updateShiftRate,
    deleteShiftRate: deleteShiftRate,
    setEnableShiftWork: setEnableShiftWork,
    setSchoolPortalUrl: setSchoolPortalUrl,
    defaultDebtSources: defaultDebtSources,
    defaultPaySchedule: defaultPaySchedule,
    defaultWalletLabels: defaultWalletLabels,
    getWalletLabels: getWalletLabels,
    updateWalletLabels: updateWalletLabels,
    setEnableDebtTracking: setEnableDebtTracking,
    getLoanPackageName: getLoanPackageName,
    updatePaySchedule: updatePaySchedule,
    getDebtSources: getDebtSources,
    getDebtSourceLabel: getDebtSourceLabel,
    getDebtSourceColor: getDebtSourceColor,
    addDebtSource: addDebtSource,
    updateDebtSource: updateDebtSource,
    deleteDebtSource: deleteDebtSource,
    addRecurringIncome: addRecurringIncome,
    updateRecurringIncome: updateRecurringIncome,
    deleteRecurringIncome: deleteRecurringIncome,
    toggleRecurringIncome: toggleRecurringIncome,
    updateBellSchedule: updateBellSchedule,
    resetBellSchedule: resetBellSchedule,
    updateShiftRates: updateShiftRates,
    loadDemoSample: loadDemoSample,
  };
})(typeof window !== 'undefined' ? window : globalThis);
