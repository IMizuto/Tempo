(function (global) {
  'use strict';

  const THEME_KEY = 'tempo_family_theme_v1';
  const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;
  const DAY_NAMES = ['', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ Nhật'];
  const EVENT_CAT_LABELS = {
    exam: 'Thi / Kiểm tra',
    study: 'Học thêm',
    meeting: 'Họp / CLB',
    personal: 'Cá nhân',
    health: 'Sức khỏe',
    deadline: 'Hạn nộp bài',
  };

  const uiState = {
    calendarMode: 'live',
    selectedDate: null,
    viewWeekMonday: null,
    simTimeMin: null,
    readOnly: true,
    syncing: false,
    ota: { state: 'idle', message: '', versionName: '', progress: 0, readyToInstall: false },
    nativeState: {
      paired: false,
      scheduleJson: null,
      schedule: null,
      lastSyncMs: 0,
      lastSyncError: '',
      hasAuthError: false,
      versionName: '1.1.0',
      versionCode: 2,
      permissionGranted: true,
      reminderConfig: null,
    },
    demoMode: false,
  };

  function el(id) {
    return typeof document !== 'undefined' ? document.getElementById(id) : null;
  }

  function escHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function todayYmdLocal() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function parseYmd(ymd) {
    if (!YMD_RE.test(String(ymd || '').trim())) return null;
    const p = String(ymd).trim().split('-').map(Number);
    const d = new Date(p[0], p[1] - 1, p[2]);
    if (d.getFullYear() !== p[0] || d.getMonth() !== p[1] - 1 || d.getDate() !== p[2]) return null;
    return d;
  }

  function formatYmd(date) {
    return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
  }

  function addDaysYmd(ymd, delta) {
    const d = parseYmd(ymd) || new Date();
    d.setDate(d.getDate() + (Number(delta) || 0));
    return formatYmd(d);
  }

  function weekdayOfYmd(ymd) {
    const d = parseYmd(ymd);
    if (!d) return 1;
    const wd = d.getDay();
    return wd === 0 ? 7 : wd;
  }

  function mondayOfYmd(ymd) {
    const d = parseYmd(ymd) || new Date();
    const wd = d.getDay() === 0 ? 7 : d.getDay();
    d.setDate(d.getDate() - (wd - 1));
    return formatYmd(d);
  }

  function fmtHm(min) {
    const m = ((Math.round(Number(min) || 0) % 1440) + 1440) % 1440;
    return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  }

  function fmtDateVi(ymd) {
    const p = String(ymd || '').split('-');
    return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : (ymd || '');
  }

  function fmtDateShort(ymd) {
    const p = String(ymd || '').split('-');
    return p.length === 3 ? p[2] + '/' + p[1] : (ymd || '');
  }

  function defaultBellSchedule() {
    const slots = [];
    for (let p = 1; p <= 6; p += 1) {
      const start = 7 * 60 + (p - 1) * 55;
      slots.push({ period: p, startMin: start, endMin: start + 50 });
    }
    for (let p = 7; p <= 15; p += 1) {
      const start = 12 * 60 + 55 + (p - 7) * 55;
      slots.push({ period: p, startMin: start, endMin: start + 50 });
    }
    return slots;
  }

  function periodBounds(bells, startPeriod, endPeriod) {
    const list = Array.isArray(bells) && bells.length ? bells : defaultBellSchedule();
    const s = list.find(function (b) { return Number(b.period) === startPeriod; });
    const e = list.find(function (b) { return Number(b.period) === endPeriod; });
    const startMin = s ? Number(s.startMin) : (startPeriod <= 6 ? 420 + (startPeriod - 1) * 55 : 775 + (startPeriod - 7) * 55);
    const endMin = e ? Number(e.endMin) : (endPeriod <= 6 ? 420 + (endPeriod - 1) * 55 + 50 : 775 + (endPeriod - 7) * 55 + 50);
    return { startMin: startMin, endMin: Math.max(startMin, endMin) };
  }

  function eventMatchesDate(ev, dateYmd) {
    const sd = parseYmd(ev && ev.date);
    const d = parseYmd(dateYmd);
    if (!sd || !d || d < sd) return false;
    if (ev.endDate) {
      const ed = parseYmd(ev.endDate);
      if (ed && d > ed) return false;
    }
    const repeat = ev.repeat === 'weekly' || ev.repeat === 'monthly' ? ev.repeat : 'none';
    if (repeat === 'weekly') {
      const wd = d.getDay() === 0 ? 7 : d.getDay();
      const wds = Array.isArray(ev.weekdays) ? ev.weekdays.map(Number) : [];
      return wds.length ? wds.indexOf(wd) !== -1 : wd === (sd.getDay() === 0 ? 7 : sd.getDay());
    }
    if (repeat === 'monthly') {
      const daysInMonth = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
      return d.getDate() === Math.min(sd.getDate(), daysInMonth);
    }
    return dateYmd === ev.date;
  }

  function evaluateFamilyWeek(schedule, todayYmd, viewWeekMonday) {
    const safeToday = YMD_RE.test(String(todayYmd || '')) ? String(todayYmd) : todayYmdLocal();
    const monday = YMD_RE.test(String(viewWeekMonday || '')) ? mondayOfYmd(viewWeekMonday) : mondayOfYmd(safeToday);
    const sched = schedule && typeof schedule === 'object' ? schedule : {};
    const bells = Array.isArray(sched.bellSchedule) && sched.bellSchedule.length ? sched.bellSchedule : defaultBellSchedule();
    const courses = (Array.isArray(sched.courses) ? sched.courses : []).filter(function (c) { return c && !c.hideFromFamily; });
    const events = (Array.isArray(sched.customEvents) ? sched.customEvents : []).filter(function (e) { return e && !e.hideFromFamily; });

    const days = [];
    for (let i = 0; i < 7; i += 1) {
      const dateStr = addDaysYmd(monday, i);
      const wd = i + 1;
      const busyBlocks = [];

      courses.forEach(function (c) {
        if (Number(c.weekday) !== wd) return;
        if (!YMD_RE.test(String(c.startDate || '')) || !YMD_RE.test(String(c.endDate || ''))) return;
        if (dateStr < c.startDate || dateStr > c.endDate) return;
        const startP = Math.min(15, Math.max(1, Math.round(Number(c.startPeriod) || 1)));
        const endP = Math.min(15, Math.max(startP, Math.round(Number(c.endPeriod) || startP)));
        const bounds = periodBounds(bells, startP, endP);
        const excl = Array.isArray(c.excludedDates) ? c.excludedDates : [];
        const notes = c.sessionNotes && typeof c.sessionNotes === 'object' ? c.sessionNotes : {};
        busyBlocks.push({
          kind: 'course',
          courseId: String(c.id || ''),
          name: String(c.name || ''),
          code: String(c.code || ''),
          room: String(c.room || ''),
          startPeriod: startP,
          endPeriod: endP,
          startMin: bounds.startMin,
          endMin: bounds.endMin,
          allDay: false,
          cancelled: excl.indexOf(dateStr) !== -1,
          note: '',
          sessionNote: String(notes[dateStr] || '').trim(),
          hideFromFamily: false,
        });
      });

      events.forEach(function (ev) {
        if (!eventMatchesDate(ev, dateStr)) return;
        const excl = Array.isArray(ev.excludedDates) ? ev.excludedDates : [];
        const notes = ev.sessionNotes && typeof ev.sessionNotes === 'object' ? ev.sessionNotes : {};
        const allDay = !!ev.allDay;
        const startMin = allDay ? 0 : Math.min(1439, Math.max(0, Math.round(Number(ev.startMin) || 0)));
        const endMin = allDay ? 0 : Math.min(1440, Math.max(startMin, Math.round(Number(ev.endMin) || startMin + 60)));
        busyBlocks.push({
          kind: 'event',
          courseId: String(ev.id || ''),
          name: String(ev.title || ''),
          category: String(ev.category || 'personal'),
          code: '',
          room: String(ev.location || ''),
          startPeriod: 0,
          endPeriod: 0,
          startMin: startMin,
          endMin: endMin,
          allDay: allDay,
          blocksShift: false,
          cancelled: excl.indexOf(dateStr) !== -1,
          note: String(ev.note || '').trim(),
          sessionNote: String(notes[dateStr] || '').trim(),
          hideFromFamily: false,
        });
      });

      busyBlocks.sort(function (a, b) {
        const aa = a.allDay ? 0 : 1;
        const bb = b.allDay ? 0 : 1;
        if (aa !== bb) return aa - bb;
        return a.startMin - b.startMin;
      });

      days.push({
        date: dateStr,
        weekday: wd,
        busyBlocks: busyBlocks,
        availableShifts: [],
        selectedShift: null,
      });
    }

    return {
      weekSchedule: {
        weekMonday: monday,
        weekSunday: addDaysYmd(monday, 6),
        paydayDate: '',
        weekWorkPayTotal: 0,
        weekEarnedPayTotal: 0,
        days: days,
      },
    };
  }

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

  function fmtHourMinInput(hour, minute) {
    return String(clampInt(hour, 0, 23, 0)).padStart(2, '0') + ':' + String(clampInt(minute, 0, 59, 0)).padStart(2, '0');
  }

  function parseHourMinInput(value, fallbackH, fallbackM) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(value || '').trim());
    if (!m) return { hour: fallbackH, minute: fallbackM };
    return { hour: clampInt(m[1], 0, 23, fallbackH), minute: clampInt(m[2], 0, 59, fallbackM) };
  }

  function showToast(msg, isError) {
    if (global.TempoLucian && typeof global.TempoLucian.pushToast === 'function') {
      global.TempoLucian.pushToast(msg, isError);
      return;
    }
    const container = el('toast-container');
    if (!container) return;
    const node = document.createElement('div');
    node.className = 'toast' + (isError ? ' error' : '');
    node.textContent = msg;
    container.appendChild(node);
    setTimeout(function () { node.remove(); }, 2800);
  }

  function applyTheme(theme) {
    const next = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', next);
    const meta = el('meta-theme-color');
    if (meta) meta.setAttribute('content', next === 'dark' ? '#090D16' : '#F6F6F4');
    try { localStorage.setItem(THEME_KEY, next); } catch (_) {}
    if (global.TempoLucian && typeof global.TempoLucian.syncThemeToggle === 'function') {
      global.TempoLucian.syncThemeToggle(el('btn-theme-toggle'), next === 'dark');
    } else {
      const btn = el('btn-theme-toggle');
      if (btn) btn.setAttribute('aria-checked', next === 'dark' ? 'true' : 'false');
    }
  }

  function openModal(title, html, onMount) {
    const backdrop = el('modal-backdrop');
    const titleEl = el('modal-title');
    const body = el('modal-body');
    if (!backdrop || !titleEl || !body) return;
    titleEl.textContent = title;
    body.innerHTML = html;
    backdrop.hidden = false;
    backdrop.classList.add('is-open');
    if (typeof onMount === 'function') onMount(body);
  }

  function closeModal() {
    const backdrop = el('modal-backdrop');
    if (!backdrop) return;
    backdrop.classList.remove('is-open');
    backdrop.hidden = true;
  }

  function formatRelativeSync(ms) {
    if (!ms) return 'Chưa có mốc đồng bộ';
    const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
    if (diffSec < 60) return 'Vừa cập nhật xong';
    if (diffSec < 3600) return 'Cập nhật ' + Math.floor(diffSec / 60) + ' phút trước';
    if (diffSec < 86400) return 'Cập nhật ' + Math.floor(diffSec / 3600) + ' giờ trước';
    return 'Cập nhật ' + Math.floor(diffSec / 86400) + ' ngày trước';
  }

  function render() {
    const ns = uiState.nativeState;
    const paired = ns.paired || uiState.demoMode;
    const onboarding = el('family-onboarding');
    const panel = el('panel-calendar');
    const syncBar = el('family-sync-bar');
    const authBanner = el('family-auth-banner');
    const demoBtn = el('btn-onboard-demo');
    if (demoBtn) demoBtn.hidden = !!global.TempoFamilyNative;

    if (onboarding) onboarding.hidden = paired;
    if (panel) panel.hidden = !paired;
    if (syncBar) syncBar.hidden = !paired;
    if (authBanner) authBanner.hidden = !paired || !ns.hasAuthError;
    if (ns.hasAuthError && el('family-auth-text')) {
      el('family-auth-text').textContent = ns.lastSyncError || 'Mã kết nối đã thay đổi. Vui lòng quét lại mã QR mới.';
    }

    const refreshBtn = el('btn-family-refresh');
    if (refreshBtn) {
      refreshBtn.hidden = !paired;
      refreshBtn.classList.toggle('family-spin', uiState.syncing);
    }

    if (!paired) return;

    const statusEl = el('family-sync-status');
    if (statusEl) {
      statusEl.textContent = uiState.demoMode
        ? 'Đang xem dữ liệu mẫu (chưa ghép nối)'
        : (ns.lastSyncMs > 0 ? formatRelativeSync(ns.lastSyncMs) : (ns.lastSyncError || 'Đang chờ đồng bộ lịch học'));
    }

    const pill = el('family-notify-pill');
    if (pill) {
      const cfg = normalizeReminderConfig(ns.reminderConfig);
      const count = [cfg.beforeClassEnabled, cfg.dayBeforeEnabled, cfg.nextWeekEnabled, cfg.morningEnabled].filter(Boolean).length;
      pill.hidden = false;
      pill.className = 'badge ' + (ns.permissionGranted && count > 0 ? 'badge-emerald' : 'badge-amber');
      pill.textContent = !ns.permissionGranted ? 'Chưa bật quyền nhắc' : ('Nhắc ' + count + '/4 mốc');
    }

    const today = todayYmdLocal();
    const sched = ns.schedule || { bellSchedule: defaultBellSchedule(), courses: [], customEvents: [] };
    const evalRes = evaluateFamilyWeek(sched, today, uiState.viewWeekMonday || mondayOfYmd(today));
    const calState = {
      today: today,
      useRealTime: true,
      enableShiftWork: false,
      courses: Array.isArray(sched.courses) ? sched.courses : [],
      customEvents: Array.isArray(sched.customEvents) ? sched.customEvents : [],
      shiftRates: [],
      debts: [],
      paySchedule: { mode: 'none' },
      paydayOverrides: [],
    };
    global.TempoCalendarUI.renderCalendarTab(panel, calState, evalRes, uiState);
    if (global.TempoLucian) {
      if (typeof global.TempoLucian.syncPillIndicators === 'function') global.TempoLucian.syncPillIndicators(panel);
      if (typeof global.TempoLucian.pulseHeroMetrics === 'function') global.TempoLucian.pulseHeroMetrics(panel);
    }
  }

  function openDetailModal(kind, id, dateStr) {
    const sched = uiState.nativeState.schedule || { bellSchedule: defaultBellSchedule(), courses: [], customEvents: [] };
    const evalRes = evaluateFamilyWeek(sched, todayYmdLocal(), mondayOfYmd(dateStr));
    const dayObj = evalRes.weekSchedule.days.find(function (d) { return d.date === dateStr; });
    const block = dayObj ? dayObj.busyBlocks.find(function (b) { return b.kind === kind && b.courseId === id; }) : null;
    if (!block) return;

    const fullCourse = kind === 'course' ? (sched.courses || []).find(function (c) { return c.id === id; }) : null;
    const statusBadge = block.cancelled
      ? '<span class="badge" style="color:#dc2626">Đã nghỉ buổi này</span>'
      : '<span class="badge badge-emerald">' + escHtml(DAY_NAMES[weekdayOfYmd(dateStr)] || '') + ' · ' + escHtml(fmtDateShort(dateStr)) + '</span>';
    const timeText = block.allDay ? 'Cả ngày' : (fmtHm(block.startMin) + ' – ' + fmtHm(block.endMin));
    const rows = [
      '<div class="event-meta-item"><span><strong>Thời gian:</strong> ' + escHtml(timeText) + '</span></div>',
    ];
    if (kind === 'course' && block.startPeriod > 0) {
      rows.push('<div class="event-meta-item"><span><strong>Tiết học:</strong> Tiết ' + block.startPeriod + (block.endPeriod > block.startPeriod ? ('–' + block.endPeriod) : '') + '</span></div>');
    }
    if (block.code) rows.push('<div class="event-meta-item"><span><strong>Mã học phần:</strong> #' + escHtml(block.code) + '</span></div>');
    if (block.room) rows.push('<div class="event-meta-item"><span><strong>' + (kind === 'course' ? 'Phòng học' : 'Địa điểm') + ':</strong> ' + escHtml(block.room) + '</span></div>');
    if (kind === 'event') rows.push('<div class="event-meta-item"><span><strong>Loại lịch:</strong> ' + escHtml(EVENT_CAT_LABELS[block.category] || 'Lịch riêng') + '</span></div>');
    if (fullCourse && fullCourse.startDate) {
      rows.push('<div class="event-meta-item full"><span><strong>Khoảng học phần:</strong> ' + escHtml(fmtDateVi(fullCourse.startDate)) + ' – ' + escHtml(fmtDateVi(fullCourse.endDate)) + '</span></div>');
    }
    if (block.note) {
      rows.push('<div class="event-meta-item full"><span><strong>Mô tả:</strong> ' + escHtml(block.note) + '</span></div>');
    }

    const noteHtml = block.sessionNote
      ? '<div class="session-note-strip" style="margin-top:12px"><span><strong>Ghi chú ' + escHtml(fmtDateShort(dateStr)) + ':</strong> ' + escHtml(block.sessionNote) + '</span></div>'
      : '';

    const html =
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px">' +
      statusBadge +
      '</div>' +
      '<h3 class="event-title" style="margin:0 0 12px">' + escHtml(block.name) + '</h3>' +
      '<div class="event-meta-grid">' + rows.join('') + '</div>' +
      noteHtml +
      '<button type="button" class="btn-soft" style="width:100%;margin-top:16px" id="detail-close">Đóng</button>';

    openModal(kind === 'course' ? 'Chi tiết môn học' : 'Chi tiết sự kiện', html, function (body) {
      body.querySelector('#detail-close').addEventListener('click', closeModal);
    });
  }

  function openManualPairingModal() {
    const html =
      '<div class="field-group">' +
      '<label class="field-label" for="fam-manual-code">Dán mã ghép nối từ máy con</label>' +
      '<textarea id="fam-manual-code" class="field-input" rows="3" placeholder="TF1|https://...|...|..."></textarea>' +
      '<p class="card-sub">Mã kết nối bắt đầu bằng <strong>TF1|</strong>.</p>' +
      '</div>' +
      '<div class="btn-row-2">' +
      '<button type="button" class="btn-soft" id="fam-manual-cancel">Đóng</button>' +
      '<button type="button" class="btn-primary" id="fam-manual-submit">Kết nối</button>' +
      '</div>';
    openModal('Nhập mã ghép nối', html, function (body) {
      body.querySelector('#fam-manual-cancel').addEventListener('click', closeModal);
      body.querySelector('#fam-manual-submit').addEventListener('click', function () {
        const raw = body.querySelector('#fam-manual-code').value.trim();
        if (!raw) {
          showToast('Vui lòng dán mã kết nối.', true);
          return;
        }
        closeModal();
        if (global.TempoFamilyNative && typeof global.TempoFamilyNative.submitPairingCode === 'function') {
          global.TempoFamilyNative.submitPairingCode(raw);
        } else {
          showToast('Chức năng kết nối thực chỉ chạy trên APK Tempo Lịch Học.', true);
        }
      });
    });
  }

  function openReminderSettingsModal() {
    const native = global.TempoFamilyNative;
    const cfg = normalizeReminderConfig(uiState.nativeState.reminderConfig);
    const permGranted = !!uiState.nativeState.permissionGranted;
    const weekdayOptions = [
      [1, 'Thứ 2'], [2, 'Thứ 3'], [3, 'Thứ 4'], [4, 'Thứ 5'],
      [5, 'Thứ 6'], [6, 'Thứ 7'], [7, 'Chủ Nhật'],
    ].map(function (p) {
      return '<option value="' + p[0] + '"' + (cfg.nextWeekDayOfWeek === p[0] ? ' selected' : '') + '>' + p[1] + '</option>';
    }).join('');
    const leadOptions = [30, 45, 60, 90].map(function (m) {
      return '<option value="' + m + '"' + (cfg.beforeClassMinutes === m ? ' selected' : '') + '>Trước ' + m + ' phút</option>';
    }).join('');

    const statusBanner = native
      ? (permGranted
        ? '<div class="debt-preview-box" style="margin-bottom:10px"><div class="clean-row" style="padding:0"><span class="card-sub">Thông báo hệ thống đã sẵn sàng trên máy mẹ.</span><span class="badge badge-emerald">Đã cấp quyền</span></div></div>'
        : '<div class="warn-strip" style="margin-bottom:10px;justify-content:space-between;align-items:center"><span>Cần cấp quyền Thông báo để máy nhắc lịch tự động.</span><button type="button" class="btn-soft active" id="fam-rem-perm" style="white-space:nowrap;flex-shrink:0">Cấp quyền</button></div>')
      : '<div class="debt-preview-box" style="margin-bottom:10px"><p class="card-sub" style="margin:0">Đang xem trước trên trình duyệt. Cài đặt thông báo nền hoạt động đầy đủ trên APK Android.</p></div>';

    const html =
      statusBanner +
      '<div class="debt-preview-box" style="margin-bottom:8px">' +
      '<div class="clean-row" style="padding:0 0 6px"><label class="field-label" for="fam-bc-on" style="margin:0">1. Nhắc trước giờ học</label><input id="fam-bc-on" type="checkbox"' + (cfg.beforeClassEnabled ? ' checked' : '') + ' /></div>' +
      '<select id="fam-bc-min" class="field-input">' + leadOptions + '</select>' +
      '</div>' +
      '<div class="debt-preview-box" style="margin-bottom:8px">' +
      '<div class="clean-row" style="padding:0 0 6px"><label class="field-label" for="fam-db-on" style="margin:0">2. Nhắc trước 1 ngày (lịch ngày mai)</label><input id="fam-db-on" type="checkbox"' + (cfg.dayBeforeEnabled ? ' checked' : '') + ' /></div>' +
      '<input id="fam-db-time" class="field-input tnum" type="time" value="' + fmtHourMinInput(cfg.dayBeforeHour, cfg.dayBeforeMinute) + '" />' +
      '</div>' +
      '<div class="debt-preview-box" style="margin-bottom:8px">' +
      '<div class="clean-row" style="padding:0 0 6px"><label class="field-label" for="fam-nw-on" style="margin:0">3. Nhắc lịch tuần sau</label><input id="fam-nw-on" type="checkbox"' + (cfg.nextWeekEnabled ? ' checked' : '') + ' /></div>' +
      '<div class="inline-input-row" style="margin-top:0">' +
      '<select id="fam-nw-day" class="field-input" style="flex:1">' + weekdayOptions + '</select>' +
      '<input id="fam-nw-time" class="field-input tnum" type="time" style="flex:1" value="' + fmtHourMinInput(cfg.nextWeekHour, cfg.nextWeekMinute) + '" />' +
      '</div></div>' +
      '<div class="debt-preview-box" style="margin-bottom:10px">' +
      '<div class="clean-row" style="padding:0 0 6px"><label class="field-label" for="fam-mg-on" style="margin:0">4. Nhắc buổi sáng hôm nay</label><input id="fam-mg-on" type="checkbox"' + (cfg.morningEnabled ? ' checked' : '') + ' /></div>' +
      '<input id="fam-mg-time" class="field-input tnum" type="time" value="' + fmtHourMinInput(cfg.morningHour, cfg.morningMinute) + '" />' +
      '</div>' +
      '<div class="field-group"><span class="field-label">Gửi thử thông báo ngay</span>' +
      '<div class="pill-row">' +
      '<button type="button" class="chip-pill chip-xs" data-fam-test="before_class">1 tiếng</button>' +
      '<button type="button" class="chip-pill chip-xs" data-fam-test="day_before">Trước 1 ngày</button>' +
      '<button type="button" class="chip-pill chip-xs" data-fam-test="next_week">Tuần sau</button>' +
      '<button type="button" class="chip-pill chip-xs" data-fam-test="morning">Buổi sáng</button>' +
      '</div></div>' +
      '<div class="btn-row-2">' +
      '<button type="button" class="btn-soft" id="fam-rem-back">Quay lại</button>' +
      '<button type="button" class="btn-primary" id="fam-rem-save">Lưu cài đặt</button>' +
      '</div>';

    openModal('Thông báo nhắc lịch', html, function (body) {
      const permBtn = body.querySelector('#fam-rem-perm');
      if (permBtn && native && typeof native.requestNotificationPermission === 'function') {
        permBtn.addEventListener('click', function () { native.requestNotificationPermission(); });
      }
      body.querySelector('#fam-rem-back').addEventListener('click', openSettingsModal);
      body.querySelector('#fam-rem-save').addEventListener('click', function () {
        const db = parseHourMinInput(body.querySelector('#fam-db-time').value, cfg.dayBeforeHour, cfg.dayBeforeMinute);
        const nw = parseHourMinInput(body.querySelector('#fam-nw-time').value, cfg.nextWeekHour, cfg.nextWeekMinute);
        const mg = parseHourMinInput(body.querySelector('#fam-mg-time').value, cfg.morningHour, cfg.morningMinute);
        const nextCfg = normalizeReminderConfig({
          beforeClassEnabled: body.querySelector('#fam-bc-on').checked,
          beforeClassMinutes: Number(body.querySelector('#fam-bc-min').value) || 60,
          dayBeforeEnabled: body.querySelector('#fam-db-on').checked,
          dayBeforeHour: db.hour,
          dayBeforeMinute: db.minute,
          nextWeekEnabled: body.querySelector('#fam-nw-on').checked,
          nextWeekDayOfWeek: Number(body.querySelector('#fam-nw-day').value) || 7,
          nextWeekHour: nw.hour,
          nextWeekMinute: nw.minute,
          morningEnabled: body.querySelector('#fam-mg-on').checked,
          morningHour: mg.hour,
          morningMinute: mg.minute,
        });
        uiState.nativeState.reminderConfig = nextCfg;
        if (native && typeof native.saveReminderConfigJson === 'function') {
          native.saveReminderConfigJson(JSON.stringify(nextCfg));
        }
        const anyOn = nextCfg.beforeClassEnabled || nextCfg.dayBeforeEnabled || nextCfg.nextWeekEnabled || nextCfg.morningEnabled;
        if (anyOn && native && !uiState.nativeState.permissionGranted && typeof native.requestNotificationPermission === 'function') {
          native.requestNotificationPermission();
        }
        render();
        showToast('Đã lưu cài đặt thông báo nhắc lịch.');
        openSettingsModal();
      });
      body.querySelectorAll('[data-fam-test]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          const kind = btn.getAttribute('data-fam-test');
          if (native && typeof native.sendTestReminder === 'function') {
            const ok = native.sendTestReminder(kind);
            if (!ok) {
              if (typeof native.requestNotificationPermission === 'function') native.requestNotificationPermission();
              showToast('Vui lòng cấp quyền Thông báo để gửi thử.', true);
            } else {
              showToast('Đã gửi thông báo thử.');
            }
          } else {
            showToast('Tính năng gửi thử hệ thống chạy trên APK Android.', true);
          }
        });
      });
    });
  }

  function openSettingsModal() {
    const ns = uiState.nativeState;
    const cfg = normalizeReminderConfig(ns.reminderConfig);
    const activeCount = [cfg.beforeClassEnabled, cfg.dayBeforeEnabled, cfg.nextWeekEnabled, cfg.morningEnabled].filter(Boolean).length;
    const notifyBadge = !ns.permissionGranted
      ? '<span class="badge badge-amber" style="padding:1px 7px;font-size:0.66rem">Chưa cấp quyền</span>'
      : '<span class="badge badge-emerald" style="padding:1px 7px;font-size:0.66rem">' + activeCount + '/4 mốc bật</span>';
    const ota = uiState.ota;
    const otaBtnHtml = ota.state === 'available'
      ? '<button type="button" class="btn-primary" style="width:100%;margin-top:8px" id="fam-ota-install">Tải &amp; Cài đặt ' + escHtml(ota.versionName) + '</button>'
      : '<button type="button" class="btn-soft active" style="width:100%;margin-top:8px" id="fam-ota-check">Kiểm tra bản cập nhật</button>';

    const html =
      '<div class="field-group">' +
      '<span class="field-label">Thông báo nhắc lịch</span>' +
      '<button type="button" class="btn-soft family-sync-entry" style="width:100%" id="fam-open-reminders">' +
      '<span>Cài đặt nhắc lịch (4 mốc)</span>' + notifyBadge + '</button>' +
      '</div>' +
      '<div class="field-group">' +
      '<span class="field-label">Kết nối lịch học</span>' +
      '<button type="button" class="btn-soft active" style="width:100%" id="fam-rescan-qr">Quét lại mã QR (Camera)</button>' +
      '<button type="button" class="btn-soft" style="width:100%;margin-top:6px" id="fam-pick-qr">Chọn ảnh QR từ thư viện</button>' +
      '<button type="button" class="btn-soft" style="width:100%;margin-top:6px" id="fam-manual-qr">Nhập mã ghép nối thủ công</button>' +
      '</div>' +
      '<div class="debt-preview-box" style="margin-bottom:12px">' +
      '<div class="clean-row" style="padding:0"><span class="field-label" style="margin:0">Tempo Lịch Học</span><span class="badge tnum">v' + escHtml(ns.versionName || '1.1.0') + '</span></div>' +
      (ota.message ? '<p class="card-sub" style="margin:6px 0 0">' + escHtml(ota.message) + '</p>' : '<p class="card-sub" style="margin:6px 0 0">Nhánh cập nhật riêng biệt cho phụ huynh.</p>') +
      otaBtnHtml +
      '</div>' +
      (ns.paired ? '<button type="button" class="btn-soft danger" style="width:100%" id="fam-unlink-btn">Hủy kết nối lịch học</button>' : '');

    openModal('Cài đặt Tempo Lịch Học', html, function (body) {
      body.querySelector('#fam-open-reminders').addEventListener('click', openReminderSettingsModal);
      body.querySelector('#fam-rescan-qr').addEventListener('click', function () {
        closeModal();
        if (global.TempoFamilyNative) global.TempoFamilyNative.openQrScanner();
      });
      body.querySelector('#fam-pick-qr').addEventListener('click', function () {
        closeModal();
        if (global.TempoFamilyNative) global.TempoFamilyNative.pickQrImage();
      });
      body.querySelector('#fam-manual-qr').addEventListener('click', openManualPairingModal);
      const checkBtn = body.querySelector('#fam-ota-check');
      if (checkBtn) {
        checkBtn.addEventListener('click', function () {
          if (global.TempoFamilyNative && typeof global.TempoFamilyNative.checkUpdate === 'function') {
            global.TempoFamilyNative.checkUpdate();
          } else {
            showToast('Kiểm tra cập nhật chỉ chạy trên APK Android.');
          }
        });
      }
      const instBtn = body.querySelector('#fam-ota-install');
      if (instBtn) {
        instBtn.addEventListener('click', function () {
          if (global.TempoFamilyNative && typeof global.TempoFamilyNative.downloadAndInstallUpdate === 'function') {
            global.TempoFamilyNative.downloadAndInstallUpdate();
          }
        });
      }
      const unlinkBtn = body.querySelector('#fam-unlink-btn');
      if (unlinkBtn) {
        unlinkBtn.addEventListener('click', function () {
          const confirmHtml =
            '<p class="card-sub" style="margin:0 0 14px">Lịch đã lưu trên máy này sẽ bị xóa. Sau này bạn có thể quét lại mã QR bất cứ lúc nào.</p>' +
            '<div class="btn-row-2">' +
            '<button type="button" class="btn-soft" id="unlk-cancel">Giữ lại</button>' +
            '<button type="button" class="btn-soft danger" id="unlk-ok">Hủy kết nối</button>' +
            '</div>';
          openModal('Hủy kết nối lịch học?', confirmHtml, function (cbody) {
            cbody.querySelector('#unlk-cancel').addEventListener('click', openSettingsModal);
            cbody.querySelector('#unlk-ok').addEventListener('click', function () {
              closeModal();
              if (global.TempoFamilyNative) global.TempoFamilyNative.unlinkPairing();
            });
          });
        });
      }
    });
  }

  function applyNativeState(payload) {
    if (!payload || typeof payload !== 'object') return;
    let parsedSchedule = null;
    if (payload.scheduleJson) {
      try { parsedSchedule = JSON.parse(payload.scheduleJson); } catch (_) {}
    }
    uiState.nativeState = {
      paired: !!payload.paired,
      scheduleJson: payload.scheduleJson || null,
      schedule: parsedSchedule,
      lastSyncMs: Number(payload.lastSyncMs) || 0,
      lastSyncError: String(payload.lastSyncError || ''),
      hasAuthError: !!payload.hasAuthError,
      versionName: String(payload.versionName || '1.1.0'),
      versionCode: Number(payload.versionCode) || 2,
      permissionGranted: payload.permissionGranted !== false,
      reminderConfig: normalizeReminderConfig(payload.reminderConfig),
    };
    const errEl = el('family-onboard-error');
    if (errEl) {
      if (!uiState.nativeState.paired && uiState.nativeState.lastSyncError) {
        errEl.textContent = uiState.nativeState.lastSyncError;
        errEl.hidden = false;
      } else {
        errEl.hidden = true;
      }
    }
    render();
  }

  function buildDemoSchedule() {
    const today = todayYmdLocal();
    const mon = mondayOfYmd(today);
    const monWd = weekdayOfYmd(today);
    return {
      schemaVersion: 1,
      bellSchedule: defaultBellSchedule(),
      courses: [
        {
          id: 'demo-c1',
          name: 'Giải tích 1',
          code: 'MAT101',
          weekday: monWd,
          startPeriod: 1,
          endPeriod: 3,
          room: '302-A2',
          startDate: addDaysYmd(mon, -30),
          endDate: addDaysYmd(mon, 60),
          excludedDates: [],
          sessionNotes: (function () { const o = {}; o[today] = 'Kiểm tra giữa kỳ'; return o; })(),
        },
        {
          id: 'demo-c2',
          name: 'Vật lý đại cương',
          code: 'PHY101',
          weekday: monWd === 7 ? 1 : monWd + 1,
          startPeriod: 7,
          endPeriod: 9,
          room: '205-B1',
          startDate: addDaysYmd(mon, -30),
          endDate: addDaysYmd(mon, 60),
          excludedDates: [addDaysYmd(today, 1)],
          sessionNotes: {},
        },
      ],
      customEvents: [
        {
          id: 'demo-e1',
          title: 'Nộp bài tập nhóm',
          category: 'deadline',
          date: today,
          repeat: 'none',
          allDay: false,
          startMin: 17 * 60,
          endMin: 18 * 60,
          location: 'Cổng LMS',
          note: 'Nộp bản PDF trước 18:00',
          excludedDates: [],
          sessionNotes: {},
        },
      ],
    };
  }

  function bindEvents() {
    let savedTheme = 'light';
    try { savedTheme = localStorage.getItem(THEME_KEY) || 'light'; } catch (_) {}
    applyTheme(savedTheme);

    const themeBtn = el('btn-theme-toggle');
    if (themeBtn) {
      themeBtn.addEventListener('click', function () {
        const cur = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
        applyTheme(cur === 'dark' ? 'light' : 'dark');
      });
    }
    const refreshBtn = el('btn-family-refresh');
    if (refreshBtn) {
      refreshBtn.addEventListener('click', function () {
        if (global.TempoFamilyNative && typeof global.TempoFamilyNative.triggerSync === 'function') {
          global.TempoFamilyNative.triggerSync(true);
        } else {
          showToast('Đang xem chế độ mẫu cục bộ.');
        }
      });
    }
    const settingsBtn = el('btn-family-settings');
    if (settingsBtn) settingsBtn.addEventListener('click', openSettingsModal);

    const rescanBanner = el('btn-banner-rescan');
    if (rescanBanner) {
      rescanBanner.addEventListener('click', function () {
        if (global.TempoFamilyNative) global.TempoFamilyNative.openQrScanner();
      });
    }
    const scanBtn = el('btn-onboard-scan');
    if (scanBtn) scanBtn.addEventListener('click', function () {
      if (global.TempoFamilyNative) global.TempoFamilyNative.openQrScanner();
      else showToast('Quét QR bằng Camera chỉ khả dụng trên APK Android.', true);
    });
    const galleryBtn = el('btn-onboard-gallery');
    if (galleryBtn) galleryBtn.addEventListener('click', function () {
      if (global.TempoFamilyNative) global.TempoFamilyNative.pickQrImage();
      else showToast('Chọn ảnh QR chỉ khả dụng trên APK Android.', true);
    });
    const manualBtn = el('btn-onboard-manual');
    if (manualBtn) manualBtn.addEventListener('click', openManualPairingModal);
    const demoBtn = el('btn-onboard-demo');
    if (demoBtn) {
      demoBtn.addEventListener('click', function () {
        uiState.demoMode = true;
        uiState.nativeState.schedule = buildDemoSchedule();
        render();
      });
    }

    const closeBtn = el('modal-close-btn');
    if (closeBtn) closeBtn.addEventListener('click', closeModal);
    const backdrop = el('modal-backdrop');
    if (backdrop) {
      backdrop.addEventListener('click', function (ev) {
        if (ev.target === backdrop) closeModal();
      });
    }

    const panel = el('panel-calendar');
    if (panel) {
      panel.addEventListener('click', function (ev) {
        const target = ev.target.closest('[data-action]');
        if (!target) return;
        const action = target.getAttribute('data-action');
        if (action === 'cal-mode') {
          uiState.calendarMode = target.getAttribute('data-mode') || 'live';
          render();
        } else if (action === 'week-prev') {
          const curMon = uiState.viewWeekMonday || mondayOfYmd(todayYmdLocal());
          uiState.viewWeekMonday = addDaysYmd(curMon, -7);
          uiState.selectedDate = uiState.viewWeekMonday;
          render();
        } else if (action === 'week-next') {
          const curMon = uiState.viewWeekMonday || mondayOfYmd(todayYmdLocal());
          uiState.viewWeekMonday = addDaysYmd(curMon, 7);
          uiState.selectedDate = uiState.viewWeekMonday;
          render();
        } else if (action === 'week-today') {
          const today = todayYmdLocal();
          uiState.viewWeekMonday = mondayOfYmd(today);
          uiState.selectedDate = today;
          uiState.simTimeMin = null;
          render();
        } else if (action === 'select-day') {
          uiState.selectedDate = target.getAttribute('data-date') || todayYmdLocal();
          render();
        } else if (action === 'set-sim-time') {
          const raw = target.getAttribute('data-val');
          uiState.simTimeMin = raw === 'real' ? null : Number(raw);
          render();
        } else if (action === 'open-detail-course') {
          openDetailModal('course', target.getAttribute('data-id'), target.getAttribute('data-date'));
        } else if (action === 'open-detail-event') {
          openDetailModal('event', target.getAttribute('data-id'), target.getAttribute('data-date'));
        }
      });
    }

    global.addEventListener('tempo-family-state', function (ev) {
      applyNativeState(ev.detail);
    });
    global.addEventListener('tempo-family-toast', function (ev) {
      const d = ev.detail || {};
      if (d.message) showToast(d.message, !!d.isError);
    });
    global.addEventListener('tempo-family-syncing', function (ev) {
      uiState.syncing = !!(ev.detail && ev.detail.syncing);
      const btn = el('btn-family-refresh');
      if (btn) btn.classList.toggle('family-spin', uiState.syncing);
    });
    global.addEventListener('tempo-family-notify-permission', function (ev) {
      uiState.nativeState.permissionGranted = !!(ev.detail && ev.detail.granted);
      render();
      const titleEl = el('modal-title');
      const bd = el('modal-backdrop');
      if (bd && !bd.hidden && titleEl && titleEl.textContent === 'Thông báo nhắc lịch') {
        openReminderSettingsModal();
      }
    });
    global.addEventListener('tempo-family-open-manual', function () {
      openManualPairingModal();
    });
    global.addEventListener('tempo-family-ota', function (ev) {
      const d = ev.detail || {};
      uiState.ota = Object.assign({}, uiState.ota, d);
      if (d.message) showToast(d.message, d.state === 'error');
      const titleEl = el('modal-title');
      const bd = el('modal-backdrop');
      if (bd && !bd.hidden && titleEl && titleEl.textContent === 'Cài đặt Tempo Lịch Học') {
        openSettingsModal();
      }
    });

    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) render();
    });
    global.addEventListener('focus', render);
    setInterval(function () {
      if (typeof document !== 'undefined' && !document.hidden) render();
    }, 10000);
  }

  function boot() {
    bindEvents();
    if (global.TempoFamilyNative && typeof global.TempoFamilyNative.getStateJson === 'function') {
      try {
        applyNativeState(JSON.parse(global.TempoFamilyNative.getStateJson() || '{}'));
      } catch (_) {
        render();
      }
      if (typeof global.TempoFamilyNative.onWebAppReady === 'function') {
        global.TempoFamilyNative.onWebAppReady();
      }
    } else {
      render();
    }
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('DOMContentLoaded', boot);
  }

  global.TempoFamilyApp = {
    evaluateFamilyWeek: evaluateFamilyWeek,
    normalizeReminderConfig: normalizeReminderConfig,
    eventMatchesDate: eventMatchesDate,
    defaultBellSchedule: defaultBellSchedule,
  };
})(typeof window !== 'undefined' ? window : globalThis);
