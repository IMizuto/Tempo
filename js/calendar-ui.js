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

  function fmtShort(n) {
    const val = Math.round(Number(n) || 0);
    if (Math.abs(val) >= 1000000) {
      return (val / 1000000).toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1') + 'tr';
    }
    if (Math.abs(val) >= 1000) return Math.round(val / 1000) + 'k';
    return val + 'đ';
  }

  function fmtHm(min) {
    const m = ((Number(min) % 1440) + 1440) % 1440;
    return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  }

  function fmtDateShort(ymd) {
    if (!ymd) return '—';
    const p = ymd.split('-');
    return p.length === 3 ? p[2] + '/' + p[1] : ymd;
  }

  function fmtDateVi(ymd) {
    if (!ymd) return '—';
    const p = ymd.split('-');
    return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : ymd;
  }

  function fmtMoneyNativeHtml(n) {
    return Math.round(Number(n) || 0).toLocaleString('vi-VN') + '<span class="hero-unit">đ</span>';
  }

  function fmtRemain(mins) {
    const m = Math.max(0, Math.round(mins));
    const h = Math.floor(m / 60);
    const r = m % 60;
    if (h > 0 && r > 0) return h + 'g ' + r + 'p';
    if (h > 0) return h + ' giờ';
    return r + ' phút';
  }

  function fmtRemainNativeHtml(mins) {
    const m = Math.max(0, Math.round(mins));
    const h = Math.floor(m / 60);
    const r = m % 60;
    if (h > 0 && r > 0) return h + '<span class="hero-unit">g</span> ' + r + '<span class="hero-unit">p</span>';
    if (h > 0) return h + '<span class="hero-unit">g</span>';
    return r + '<span class="hero-unit">p</span>';
  }

  function periodsLabel(startP, endP) {
    const arr = [];
    for (let p = startP; p <= endP; p += 1) arr.push('Tiết ' + p);
    return arr.join(', ');
  }

  const DAY_SHORT = ['', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
  const DAY_FULL = ['', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật'];

  const EVENT_CAT_META = {
    exam: { name: 'Lịch thi', color: '#dc2626' },
    study: { name: 'Học thêm', color: '#2563eb' },
    meeting: { name: 'Họp / CLB', color: '#7c3aed' },
    personal: { name: 'Cá nhân', color: '#059669' },
    health: { name: 'Sức khỏe', color: '#0891b2' },
    deadline: { name: 'Hẹn / Deadline', color: '#d97706' },
  };

  const ICONS = {
    chevronL: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>',
    chevronR: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>',
    clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/></svg>',
    pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>',
    cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>',
    briefcase: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2"/></svg>',
    book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>',
    alert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>',
    spark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
    note: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>',
    eyeOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>',
    undo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/></svg>',
  };

  function gridYToMinutes(offsetY, colHeight) {
    const startMin = 6 * 60;
    const endMin = 24 * 60;
    const span = endMin - startMin;
    const h = Math.max(1, Number(colHeight) || 300);
    const ratio = Math.max(0, Math.min(1, (Number(offsetY) || 0) / h));
    const raw = startMin + ratio * span;
    const snapped = Math.floor(raw / 30) * 30;
    return Math.max(startMin, Math.min(endMin - 30, snapped));
  }

  function classifyDayEvents(dayObj, state, nowMin, applyTimeStatus) {
    const items = [];
    const shiftWorkOn = !state || state.enableShiftWork !== false;
    (dayObj.busyBlocks || []).forEach(function (b) {
      if (b.kind === 'event') {
        const evMeta = (state.customEvents || []).find(function (e) { return e.id === b.courseId; });
        items.push({
          type: 'event',
          eventId: b.courseId,
          title: b.name,
          category: b.category || 'personal',
          location: b.room || '',
          note: b.note || '',
          sessionNote: String(b.sessionNote || (evMeta && evMeta.sessionNotes && evMeta.sessionNotes[dayObj.date]) || '').trim(),
          cancelled: Boolean(b.cancelled),
          hideFromFamily: Boolean(b.hideFromFamily || (evMeta && evMeta.hideFromFamily)),
          allDay: !!b.allDay,
          blocksShift: b.blocksShift !== false,
          startMin: Number(b.startMin) || 0,
          endMin: Number(b.endMin) || 0,
        });
        return;
      }
      const courseMeta = (state.courses || []).find(function (c) { return c.id === b.courseId; });
      items.push({
        type: 'course',
        courseId: b.courseId,
        title: b.name,
        code: b.code,
        room: b.room,
        startPeriod: b.startPeriod,
        endPeriod: b.endPeriod,
        startMin: b.startMin,
        endMin: b.endMin,
        startDate: courseMeta ? courseMeta.startDate : '',
        endDate: courseMeta ? courseMeta.endDate : '',
        sessionNote: String(b.sessionNote || (courseMeta && courseMeta.sessionNotes && courseMeta.sessionNotes[dayObj.date]) || '').trim(),
        cancelled: Boolean(b.cancelled),
        hideFromFamily: Boolean(b.hideFromFamily || (courseMeta && courseMeta.hideFromFamily)),
      });
    });

    if (shiftWorkOn && dayObj.selectedShift) {
      const opt = (dayObj.availableShifts || []).find(function (o) { return o.code === dayObj.selectedShift; });
      if (opt) {
        items.push({
          type: 'shift',
          code: opt.code,
          title: 'Ca làm ' + opt.label,
          label: opt.label,
          startMin: opt.startMin,
          endMin: opt.endMin,
          pay: opt.pay,
          tightTransferWarning: opt.tightTransferWarning,
          sleepWarning: opt.sleepWarning,
        });
      }
    }

    const active = [];
    const past = [];
    const cancelled = [];

    items.sort(function (a, b) {
      const aAll = a.allDay ? 0 : 1;
      const bAll = b.allDay ? 0 : 1;
      if (aAll !== bAll) return aAll - bAll;
      return a.startMin - b.startMin;
    });

    items.forEach(function (item) {
      if (item.cancelled) {
        item.status = 'cancelled';
        item.progressPct = 0;
        item.statusText = item.type === 'course' ? 'Đã nghỉ buổi này' : 'Đã bỏ ngày này';
        cancelled.push(item);
        return;
      }

      if (item.type === 'event' && item.allDay) {
        item.status = 'upcoming';
        item.progressPct = 0;
        item.statusText = 'Cả ngày';
        active.push(item);
        return;
      }

      if (!applyTimeStatus) {
        item.status = 'upcoming';
        item.progressPct = 0;
        item.statusText = 'Theo lịch';
        active.push(item);
        return;
      }

      if (item.endMin <= nowMin) {
        item.status = 'past';
        item.progressPct = 100;
        item.statusText = 'Đã qua';
        past.push(item);
      } else if (item.startMin <= nowMin && nowMin < item.endMin) {
        const total = Math.max(1, item.endMin - item.startMin);
        item.status = 'live';
        item.progressPct = Math.min(100, Math.max(0, Math.round(((nowMin - item.startMin) / total) * 100)));
        const liveVerb = item.type === 'course'
          ? 'Đang học'
          : (item.type === 'event' ? 'Đang diễn ra' : 'Đang trong ca');
        item.statusText = liveVerb + ' · còn ' + fmtRemain(item.endMin - nowMin);
        active.push(item);
      } else {
        item.status = 'upcoming';
        item.progressPct = 0;
        item.statusText = 'Còn ' + fmtRemain(item.startMin - nowMin) + ' nữa';
        active.push(item);
      }
    });

    active.sort(function (a, b) {
      if (a.status === 'live' && b.status !== 'live') return -1;
      if (b.status === 'live' && a.status !== 'live') return 1;
      const aAll = a.allDay ? 0 : 1;
      const bAll = b.allDay ? 0 : 1;
      if (aAll !== bAll) return aAll - bAll;
      return a.startMin - b.startMin;
    });

    return { active: active, past: past, cancelled: cancelled };
  }

  function renderEventCard(item, dayDate, isPast, isFocus, shiftWorkOn, readOnly) {
    const isCancelled = !!item.cancelled;
    const focusCls = isFocus ? ' is-focus' : '';
    const liveCls = item.status === 'live' ? ' is-live' : '';
    const pastCls = isPast ? ' is-past' : '';
    const cancelCls = isCancelled ? ' is-cancelled' : '';
    const pillCls = 'live-status-pill ' + item.status + (isFocus ? ' is-focus' : '');
    const privateTag = (!readOnly && item.hideFromFamily)
      ? '<span class="code-tag is-private" title="Ẩn khỏi ứng dụng lịch học của mẹ">' + ICONS.eyeOff + '<span>Ẩn với mẹ</span></span>'
      : '';
    const noteStrip = item.sessionNote
      ? '<div class="session-note-strip">' + ICONS.note + '<span><strong>Ghi chú ' + esc(fmtDateShort(dayDate)) + ':</strong> ' + esc(item.sessionNote) + '</span></div>'
      : '';

    if (item.type === 'event') {
      const meta = EVENT_CAT_META[item.category] || EVENT_CAT_META.personal;
      const evDetailAttr = readOnly
        ? ' data-action="open-detail-event" data-id="' + esc(item.eventId) + '" data-date="' + esc(dayDate) + '" role="button" tabindex="0"'
        : '';
      const evActionsHtml = readOnly
        ? ''
        : (isCancelled
          ? '<div class="inline-input-row" style="margin-top:10px">' +
            '<button type="button" class="btn-soft active" style="flex:1" data-action="toggle-skip-event" data-id="' + esc(item.eventId) + '" data-date="' + esc(dayDate) + '">' + ICONS.undo + '<span>Khôi phục</span></button>' +
            '<button type="button" class="btn-soft" style="flex:1" data-action="open-edit-event" data-id="' + esc(item.eventId) + '" data-date="' + esc(dayDate) + '">Sửa / Xóa sự kiện</button>' +
            '</div>'
          : '<div class="event-quick-actions">' +
            '<button type="button" class="btn-soft" data-action="open-session-note" data-kind="event" data-id="' + esc(item.eventId) + '" data-date="' + esc(dayDate) + '">' + ICONS.note + '<span>' + (item.sessionNote ? 'Sửa ghi chú' : 'Ghi chú') + '</span></button>' +
            '<button type="button" class="btn-soft" data-action="toggle-skip-event" data-id="' + esc(item.eventId) + '" data-date="' + esc(dayDate) + '">Bỏ ngày này</button>' +
            '</div>' +
            '<div class="inline-input-row" style="margin-top:8px">' +
            '<button type="button" class="btn-soft" style="flex:1" data-action="open-edit-event" data-id="' + esc(item.eventId) + '" data-date="' + esc(dayDate) + '">Sửa / Xóa sự kiện</button>' +
            '</div>');
      return (
        '<article class="glass-card event-card' + liveCls + focusCls + pastCls + cancelCls + '"' + evDetailAttr + '>' +
        '<div class="event-top">' +
        '<div class="event-title-wrap">' +
        '<div class="event-badges">' +
        '<span class="cal-meta-tag' + (isFocus ? ' is-focus' : '') + '">' +
        '<span class="ev-color-dot" style="background:' + esc(meta.color) + '" aria-hidden="true"></span>' +
        '<span>' + esc(meta.name) + '</span>' +
        '</span>' +
        (item.allDay ? '<span class="code-tag">Cả ngày</span>' : '') +
        (shiftWorkOn && !item.allDay && item.blocksShift ? '<span class="code-tag">Chặn ca</span>' : '') +
        privateTag +
        '</div>' +
        '<h3 class="event-title">' + esc(item.title) + '</h3>' +
        '</div>' +
        '<span class="' + pillCls + '">' +
        (item.status === 'live' ? '<span class="live-pulse"></span>' : '') +
        '<span>' + esc(item.statusText) + '</span>' +
        '</span>' +
        '</div>' +
        (item.status === 'live'
          ? '<div class="progress-track"><div class="progress-fill amber" style="width:' + item.progressPct + '%"></div></div>'
          : '') +
        '<div class="event-meta-grid">' +
        '<div class="event-meta-item">' + ICONS.clock + '<span class="tnum">' + (item.allDay ? 'Cả ngày' : esc(fmtHm(item.startMin) + ' – ' + fmtHm(item.endMin))) + '</span></div>' +
        (item.location ? '<div class="event-meta-item">' + ICONS.pin + '<span><strong>' + esc(item.location) + '</strong></span></div>' : '') +
        (item.note ? '<div class="event-meta-item full"><span>' + esc(item.note) + '</span></div>' : '') +
        '</div>' +
        noteStrip +
        evActionsHtml +
        '</article>'
      );
    }

    if (item.type === 'course') {
      const crsDetailAttr = readOnly
        ? ' data-action="open-detail-course" data-id="' + esc(item.courseId) + '" data-date="' + esc(dayDate) + '" role="button" tabindex="0"'
        : '';
      const crsActionsHtml = readOnly
        ? ''
        : (isCancelled
          ? '<div class="inline-input-row" style="margin-top:10px">' +
            '<button type="button" class="btn-soft active" style="flex:1" data-action="toggle-skip-course" data-id="' + esc(item.courseId) + '" data-date="' + esc(dayDate) + '">' + ICONS.undo + '<span>Khôi phục buổi học</span></button>' +
            '<button type="button" class="btn-soft" style="flex:1" data-action="open-edit-course" data-id="' + esc(item.courseId) + '" data-date="' + esc(dayDate) + '">Sửa / Xóa môn học</button>' +
            '</div>'
          : '<div class="event-quick-actions">' +
            '<button type="button" class="btn-soft" data-action="open-session-note" data-kind="course" data-id="' + esc(item.courseId) + '" data-date="' + esc(dayDate) + '">' + ICONS.note + '<span>' + (item.sessionNote ? 'Sửa ghi chú' : 'Ghi chú') + '</span></button>' +
            '<button type="button" class="btn-soft" data-action="toggle-skip-course" data-id="' + esc(item.courseId) + '" data-date="' + esc(dayDate) + '">Nghỉ buổi này</button>' +
            '</div>' +
            '<div class="inline-input-row" style="margin-top:8px">' +
            '<button type="button" class="btn-soft" style="flex:1" data-action="open-edit-course" data-id="' + esc(item.courseId) + '" data-date="' + esc(dayDate) + '">Sửa / Xóa môn học</button>' +
            '</div>');
      return (
        '<article class="glass-card event-card' + liveCls + focusCls + pastCls + cancelCls + '"' + crsDetailAttr + '>' +
        '<div class="event-top">' +
        '<div class="event-title-wrap">' +
        '<div class="event-badges">' +
        '<span class="cal-meta-tag' + (isFocus ? ' is-focus' : '') + '">' +
        '<span class="cal-icon-bare' + (isFocus ? ' is-focus' : ' is-danger') + '" aria-hidden="true">' + ICONS.book + '</span>' +
        '<span>' + esc(periodsLabel(item.startPeriod, item.endPeriod)) + '</span>' +
        '</span>' +
        (item.code ? '<span class="code-tag">#' + esc(item.code) + '</span>' : '') +
        privateTag +
        '</div>' +
        '<h3 class="event-title">' + esc(item.title) + '</h3>' +
        '</div>' +
        '<span class="' + pillCls + '">' +
        (item.status === 'live' ? '<span class="live-pulse"></span>' : '') +
        '<span>' + esc(item.statusText) + '</span>' +
        '</span>' +
        '</div>' +
        (item.status === 'live'
          ? '<div class="progress-track"><div class="progress-fill amber" style="width:' + item.progressPct + '%"></div></div>'
          : '') +
        '<div class="event-meta-grid">' +
        '<div class="event-meta-item">' + ICONS.clock + '<span class="tnum">' + esc(fmtHm(item.startMin) + ' – ' + fmtHm(item.endMin)) + '</span></div>' +
        '<div class="event-meta-item">' + ICONS.pin + '<span>Phòng: <strong>' + esc(item.room || 'Chưa rõ') + '</strong></span></div>' +
        (item.startDate
          ? '<div class="event-meta-item full">' + ICONS.cal + '<span class="tnum">Học phần: ' + esc(fmtDateVi(item.startDate)) + ' – ' + esc(fmtDateVi(item.endDate)) + '</span></div>'
          : '') +
        '</div>' +
        noteStrip +
        crsActionsHtml +
        '</article>'
      );
    }

    return (
      '<article class="glass-card event-card' + liveCls + focusCls + pastCls + '">' +
      '<div class="event-top">' +
      '<div class="event-title-wrap">' +
      '<div class="event-badges">' +
      '<span class="cal-meta-tag' + (isFocus ? ' is-focus' : '') + '">' +
      '<span class="cal-icon-bare' + (isFocus ? ' is-focus' : '') + '" aria-hidden="true">' + ICONS.briefcase + '</span>' +
      '<span>Ca ' + esc(item.code) + '</span>' +
      '</span>' +
      '<span class="cal-meta-tag is-pay tnum">+' + esc(fmtMoney(item.pay)) + '</span>' +
      '</div>' +
      '<h3 class="event-title">' + esc(item.title) + '</h3>' +
      '</div>' +
      '<span class="' + pillCls + '">' +
      (item.status === 'live' ? '<span class="live-pulse"></span>' : '') +
      '<span>' + esc(item.statusText) + '</span>' +
      '</span>' +
      '</div>' +
      (item.status === 'live'
        ? '<div class="progress-track"><div class="progress-fill amber" style="width:' + item.progressPct + '%"></div></div>'
        : '') +
      (item.tightTransferWarning
        ? '<div class="warn-strip">' + ICONS.alert + '<span>' + esc(item.tightTransferWarning) + '</span></div>'
        : '') +
      (item.sleepWarning
        ? '<div class="warn-strip">' + ICONS.alert + '<span>' + esc(item.sleepWarning) + '</span></div>'
        : '') +
      '<div class="inline-input-row" style="margin-top:10px">' +
      '<button type="button" class="btn-soft" style="flex:1" data-action="open-shift-picker" data-date="' + esc(dayDate) + '">Đổi ca / Hủy ca</button>' +
      '</div>' +
      '</article>'
    );
  }

  function renderLiveView(dayObj, state, uiState, liveCtx) {
    const simMin = liveCtx.simMin;
    const classified = liveCtx.classified;
    const readOnly = !!liveCtx.readOnly;
    const shiftWorkOn = !readOnly && state.enableShiftWork !== false;
    const freeAllowed = (dayObj.availableShifts || []).filter(function (o) { return o.allowed; });

    const timeChips = [
      { label: 'Giờ thật', val: 'real' },
      { label: '08:00', val: 480 },
      { label: '13:30', val: 810 },
      { label: '16:00', val: 960 },
      { label: '19:00', val: 1140 },
      { label: '23:00', val: 1380 },
    ];

    let html = '';

    html += (
      '<div class="cal-sim-row" role="group" aria-label="Xem thử theo giờ">' +
      timeChips.map(function (c) {
        const active = c.val === 'real' ? simMin === null : simMin === c.val;
        return '<button type="button" class="chip-pill chip-xs ' + (active ? 'active' : '') + '" data-action="set-sim-time" data-val="' + c.val + '">' + esc(c.label) + '</button>';
      }).join('') +
      '</div>'
    );

    if (!readOnly && (state.courses || []).length === 0 && (state.customEvents || []).length === 0 && !dayObj.selectedShift && (state.debts || []).length === 0) {
      html += (
        '<article class="glass-card import-banner">' +
        '<div class="card-head"><h2 class="card-title">Bắt đầu với lịch học &amp; sự kiện</h2><span class="badge badge-cobalt">Sẵn sàng</span></div>' +
        '<p>Chọn tệp sao lưu JSON của bạn, quét ảnh thời khóa biểu hoặc nạp bộ dữ liệu mẫu để trải nghiệm ngay.</p>' +
        '<div class="btn-row-2">' +
        '<button type="button" class="btn-primary" data-action="trigger-import">Nhập JSON của tôi</button>' +
        '<button type="button" class="btn-soft active" data-action="load-demo">' + ICONS.spark + '<span>Nạp mẫu thử</span></button>' +
        '</div>' +
        '</article>'
      );
    }

    if (classified.active.length > 0) {
      html += '<div class="section-label">Hiện tại &amp; sắp tới (' + classified.active.length + ')</div>';
      classified.active.forEach(function (it, idx) {
        html += renderEventCard(it, dayObj.date, false, idx === 0, shiftWorkOn, readOnly);
      });
    } else {
      html += (
        '<article class="glass-card">' +
        '<div class="card-head"><div><h3 class="card-title">' + (shiftWorkOn ? 'Không còn lịch học hay ca nào sắp tới' : 'Không còn lịch học hay sự kiện sắp tới') + '</h3><p class="card-sub">' + esc(DAY_FULL[dayObj.weekday]) + ' hiện đang rảnh hoàn toàn.</p></div><span class="badge badge-emerald">Rảnh</span></div>' +
        '</article>'
      );
    }

    if (shiftWorkOn && !dayObj.selectedShift) {
      html += (
        '<article class="glass-card free-shift-card">' +
        '<div class="card-head"><div><h3 class="card-title">Khung rảnh — Đăng ký nhanh ca làm</h3><p class="card-sub">Đã lọc bỏ ca trùng giờ học &amp; sự kiện chặn ca</p></div><button type="button" class="btn-soft" style="white-space:nowrap;flex-shrink:0" data-action="open-shift-picker" data-date="' + esc(dayObj.date) + '">Xem tất cả</button></div>' +
        '<div class="pill-row">' +
        freeAllowed.map(function (o) {
          const hasWarn = !!(o.sleepWarning || o.tightTransferWarning);
          return (
            '<button type="button" class="chip-pill shift-pick-chip' + (hasWarn ? ' has-warn' : '') + '" data-action="quick-pick-shift" data-date="' + esc(dayObj.date) + '" data-code="' + esc(o.code) + '">' +
            '<span>' + esc(o.label) + '</span> · <strong class="tnum">' + esc(fmtShort(o.pay)) + '</strong>' +
            (hasWarn ? ' (!)' : '') +
            '</button>'
          );
        }).join('') +
        '</div>' +
        '</article>'
      );
    }

    if (classified.past.length > 0) {
      html += '<div class="section-label muted-label">Đã qua giờ hôm nay (' + classified.past.length + ')</div>';
      classified.past.forEach(function (it) {
        html += renderEventCard(it, dayObj.date, true, false, shiftWorkOn, readOnly);
      });
    }

    if (classified.cancelled && classified.cancelled.length > 0) {
      html += '<div class="section-label muted-label">Đã đánh dấu nghỉ (' + classified.cancelled.length + ')</div>';
      classified.cancelled.forEach(function (it) {
        html += renderEventCard(it, dayObj.date, false, false, shiftWorkOn, readOnly);
      });
    }

    return html;
  }

  function renderWeekGrid(ws, todayYmd, shiftWorkOn, shiftsCollapsed, shiftRates, readOnly) {
    const startMin = 6 * 60;
    const endMin = 24 * 60;
    const span = endMin - startMin;
    const isCollapsed = !!shiftWorkOn && !!shiftsCollapsed;

    function topPct(m) {
      return Math.max(0, Math.min(100, ((m - startMin) / span) * 100)).toFixed(2);
    }

    function heightPct(s, e) {
      const cs = Math.max(startMin, s);
      const ce = Math.min(endMin, e);
      return Math.max(6, ((ce - cs) / span) * 100).toFixed(2);
    }

    const hours = [6, 9, 12, 15, 18, 21, 24];

    let colsHtml = ws.days.map(function (d) {
      let blocksHtml = '';
      (d.busyBlocks || []).forEach(function (b) {
        if (b.allDay) return;
        const cancelCls = b.cancelled ? ' is-cancelled' : '';
        const noteText = String(b.sessionNote || '').trim();
        const noteDot = noteText ? '<i class="grid-note-dot" aria-hidden="true"></i>' : '';
        const extraTitle = (b.cancelled ? ' · Đã nghỉ' : '') + (noteText ? (' · Ghi chú: ' + noteText) : '');
        if (b.kind === 'event') {
          const meta = EVENT_CAT_META[b.category] || EVENT_CAT_META.personal;
          const shortTitle = String(b.name || 'SK').slice(0, 8);
          const evAction = readOnly ? 'open-detail-event' : 'open-edit-event';
          blocksHtml += (
            '<button type="button" class="grid-block grid-event' + cancelCls + '" data-action="' + evAction + '" data-id="' + esc(b.courseId) + '" data-date="' + esc(d.date) + '" style="top:' + topPct(b.startMin) + '%;height:' + heightPct(b.startMin, b.endMin) + '%;border-left-color:' + esc(meta.color) + '" title="' + esc(b.name + ' (' + fmtHm(b.startMin) + '–' + fmtHm(b.endMin) + ')' + extraTitle) + '">' +
            noteDot +
            '<span>' + esc(shortTitle) + '</span>' +
            '</button>'
          );
          return;
        }
        const code = b.code || ('T' + b.startPeriod);
        const crsAction = readOnly ? 'open-detail-course' : 'open-edit-course';
        blocksHtml += (
          '<button type="button" class="grid-block grid-busy' + cancelCls + '" data-action="' + crsAction + '" data-id="' + esc(b.courseId) + '" data-date="' + esc(d.date) + '" style="top:' + topPct(b.startMin) + '%;height:' + heightPct(b.startMin, b.endMin) + '%" title="' + esc(code + ' · ' + b.name + ' T' + b.startPeriod + '-' + b.endPeriod + extraTitle) + '">' +
          noteDot +
          '<span>' + esc(code).replace(/([A-Za-z])(?=\d)/g, '$1<wbr>') + '</span>' +
          '</button>'
        );
      });
      if (shiftWorkOn && d.selectedShift) {
        const opt = (d.availableShifts || []).find(function (o) { return o.code === d.selectedShift; });
        if (opt && opt.startMin < 24 * 60) {
          const warnCls = (opt.tightTransferWarning || opt.sleepWarning) ? ' has-warn' : '';
          blocksHtml += (
            '<button type="button" class="grid-block grid-shift' + warnCls + '" data-action="open-shift-picker" data-date="' + esc(d.date) + '"' + (isCollapsed ? ' tabindex="-1" aria-hidden="true"' : '') + ' style="top:' + topPct(opt.startMin) + '%;height:' + heightPct(opt.startMin, Math.min(24 * 60, opt.endMin)) + '%" title="' + esc(opt.label) + '">' +
            '<span>' + esc(opt.code) + '</span>' +
            '<small>' + esc(fmtShort(opt.pay)) + '</small>' +
            '</button>'
          );
        }
      }
      const colLabel = readOnly
        ? ('Lịch ngày ' + DAY_FULL[d.weekday])
        : ('Chạm ô trống ngày ' + DAY_FULL[d.weekday] + ' để thêm lịch');
      return (
        '<div role="region" class="grid-day-col"' + (readOnly ? '' : ' data-action="grid-slot-tap"') + ' data-date="' + esc(d.date) + '" aria-label="' + esc(colLabel) + '">' +
        blocksHtml +
        '</div>'
      );
    }).join('');

    let nightRowHtml = '';
    if (shiftWorkOn) {
      const rates = Array.isArray(shiftRates) ? shiftRates : [];
      const nightRate = rates.find(function (r) { return r && r.code === 'S22' && Number(r.endMin) > 1440; })
        || rates.find(function (r) { return r && Number(r.endMin) > 1440; })
        || null;
      if (nightRate) {
        const calcPay = (global.TempoStore && typeof global.TempoStore.calcShiftPay === 'function')
          ? global.TempoStore.calcShiftPay(nightRate)
          : (Number(nightRate.pay) || 0);
        const nightPayShort = fmtShort(calcPay);
        const nightStartH = Math.floor((((Number(nightRate.startMin) || 0) % 1440) + 1440) % 1440 / 60);
        const nightLbl = nightRate.label || (fmtHm(nightRate.startMin) + '–' + fmtHm(nightRate.endMin));
        const nightRow = ws.days.map(function (d) {
          const isNight = d.selectedShift === nightRate.code;
          return (
            '<button type="button" class="night-cell ' + (isNight ? 'active' : '') + '" data-action="open-shift-picker" data-date="' + esc(d.date) + '">' +
            (isNight ? (nightStartH + 'h (' + esc(nightPayShort) + ')') : '—') +
            '</button>'
          );
        }).join('');
        nightRowHtml =
          '<div class="collapsible-panel' + (isCollapsed ? '' : ' is-open') + '" data-collapsible="cal-night-strip" aria-hidden="' + (isCollapsed ? 'true' : 'false') + '"' + (isCollapsed ? ' inert' : '') + '>' +
          '<div class="collapsible-inner">' +
          '<div class="night-strip-label">Ca đêm ' + esc(nightLbl) + ' (' + esc(nightPayShort) + ')</div>' +
          '<div class="night-strip">' + nightRow + '</div>' +
          '</div>' +
          '</div>';
      }
    }

    const hourLinesHtml = hours.map(function (h) {
      return '<i class="grid-hour-line" style="top:' + topPct(h * 60) + '%"></i>';
    }).join('');

    const subText = readOnly
      ? 'Chạm khối môn học hoặc sự kiện để xem chi tiết'
      : (shiftWorkOn
        ? (isCollapsed
          ? 'Đang thu gọn lịch làm · Chạm ô trống để thêm lịch'
          : 'Chạm ô trống thêm lịch · Chạm khối để sửa')
        : 'Chạm ô trống để thêm lịch · Chạm khối để sửa');

    const titleInner =
      '<div>' +
      '<h3 class="card-title">Lưới lịch cả tuần (06:00–24:00)</h3>' +
      '<p class="card-sub grid-card-sub">' + esc(subText) + '</p>' +
      '</div>';

    const headLeftHtml = shiftWorkOn
      ? '<button type="button" class="grid-card-head-toggle" data-action="toggle-cal-shifts" aria-expanded="' + (!isCollapsed) + '">' + titleInner + '</button>'
      : titleInner;

    const headRightHtml = readOnly
      ? ''
      : ('<div class="grid-card-actions">' +
        (shiftWorkOn
          ? '<button type="button" class="chip-pill chip-xs grid-shift-toggle-pill' + (isCollapsed ? ' is-collapsed' : ' active') + '" data-action="toggle-cal-shifts" aria-expanded="' + (!isCollapsed) + '">' +
            (isCollapsed ? 'Hiện lại lịch làm' : 'Ẩn lịch làm') +
            '</button>'
          : '') +
        '<button type="button" class="icon-circle-btn grid-add-btn" data-action="open-add-schedule" aria-label="Thêm lịch mới" title="Thêm lịch mới">' + ICONS.plus + '</button>' +
        '</div>');

    return (
      '<article class="glass-card week-grid-card' + (isCollapsed ? ' is-shifts-collapsed' : '') + '">' +
      '<div class="card-head grid-card-head">' + headLeftHtml + headRightHtml + '</div>' +
      '<div class="grid-legend">' +
      '<span class="legend-item"><span class="legend-dot dot-red"></span>Bận học</span>' +
      '<span class="legend-item"><span class="legend-dot dot-amber"></span>Sự kiện</span>' +
      (shiftWorkOn ? '<span class="legend-item legend-shift"><span class="legend-dot dot-cobalt"></span>Ca đã chọn</span>' : '') +
      '</div>' +
      '<div class="week-grid-head">' +
      '<div></div>' +
      ws.days.map(function (d) {
        const isTod = todayYmd && d.date === todayYmd;
        return '<div class="grid-col-hdr' + (isTod ? ' is-today' : '') + '"><strong>' + DAY_SHORT[d.weekday] + '</strong><span class="tnum">' + esc(d.date.slice(8, 10)) + '</span></div>';
      }).join('') +
      '</div>' +
      '<div class="week-grid-body">' +
      '<div class="grid-hours-axis">' +
      hours.map(function (h) {
        return '<span style="top:' + topPct(h * 60) + '%">' + String(h).padStart(2, '0') + 'h</span>';
      }).join('') +
      '</div>' +
      '<div class="grid-cols-wrap">' +
      '<div class="grid-hours-lines" aria-hidden="true">' + hourLinesHtml + '</div>' +
      colsHtml +
      '</div>' +
      '</div>' +
      nightRowHtml +
      '</article>'
    );
  }

  function mondayOfYmd(ymd) {
    const p = String(ymd || '').split('-').map(Number);
    if (p.length !== 3) return '';
    const d = new Date(p[0], p[1] - 1, p[2]);
    const wd = d.getDay() === 0 ? 7 : d.getDay();
    d.setDate(d.getDate() - (wd - 1));
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function renderCalendarTab(container, state, evalRes, uiState) {
    const ws = evalRes.weekSchedule;
    const readOnly = !!(uiState && uiState.readOnly);
    const shiftWorkOn = !readOnly && state.enableShiftWork !== false;
    const shiftsCollapsed = shiftWorkOn && !!(uiState.calShiftsCollapsed != null
      ? uiState.calShiftsCollapsed
      : (global.TempoStore && global.TempoStore.getCalendarShiftsCollapsed && global.TempoStore.getCalendarShiftsCollapsed()));
    let weekCourseCount = 0;
    let weekEventCount = 0;
    (ws.days || []).forEach(function (d) {
      (d.busyBlocks || []).forEach(function (b) {
        if (b.cancelled) return;
        if (b.kind === 'event') weekEventCount += 1;
        else weekCourseCount += 1;
      });
    });
    const ps = (state && state.paySchedule) || { mode: 'weekly', paydayWeekday: 4 };
    const payMode = ps.mode || 'weekly';
    const hasPaydayCycle = payMode !== 'none' && Boolean(ws.paydayDate && /^\d{4}-\d{2}-\d{2}$/.test(ws.paydayDate));
    const payCycleTag = payMode === 'weekly'
      ? (DAY_FULL[Number(ps.paydayWeekday) || 4] || 'Thứ 5')
      : (payMode === 'biweekly' ? '2 tuần' : (payMode === 'monthly' ? 'tháng' : 'Tự do'));

    const paydayOv = hasPaydayCycle
      ? (state.paydayOverrides || []).find(function (p) { return p.payday === ws.paydayDate; })
      : null;
    const isHolidayOff = !!(paydayOv && paydayOv.isHolidayOff);
    const adj = paydayOv ? paydayOv.adjustment || 0 : 0;
    const scheduledRaw = ws.weekWorkPayTotal || 0;
    const earnedRaw = ws.weekEarnedPayTotal != null ? ws.weekEarnedPayTotal : scheduledRaw;
    const finalScheduledWage = isHolidayOff ? 0 : Math.max(0, scheduledRaw + adj);
    const finalEarnedWage = isHolidayOff ? 0 : Math.max(0, earnedRaw + adj);
    const todayMon = mondayOfYmd(state.today);
    const isCurrentOrPastWeek = !todayMon || ws.weekMonday <= todayMon;
    const hasAnyShift = (ws.days || []).some(function (d) { return Boolean(d.selectedShift); });
    const hasFixedAmount = !!(paydayOv && paydayOv.fixedAmount != null);
    const fixedWage = hasFixedAmount ? Math.max(0, paydayOv.fixedAmount + adj) : 0;

    let paySummaryHtml = '';
    if (!shiftWorkOn) {
      paySummaryHtml = 'Trong tuần: <strong class="text-cobalt">' + weekCourseCount + ' buổi học</strong> · <strong>' + weekEventCount + ' sự kiện</strong>';
    } else if (!hasPaydayCycle) {
      const upcomingPart = Math.max(0, scheduledRaw - earnedRaw);
      paySummaryHtml = hasAnyShift
        ? ('Công tuần (Tự do): <strong class="text-cobalt">' + esc(fmtMoney(earnedRaw)) + '</strong>' +
          (upcomingPart > 0 ? ' · Sắp tới: +' + esc(fmtMoney(upcomingPart)) : ''))
        : 'Lương theo ca đã xếp: 0đ · Chế độ Tự do';
    } else if (isHolidayOff) {
      paySummaryHtml = 'Lương kỳ ' + esc(payCycleTag) + ' (' + esc(fmtDateShort(ws.paydayDate)) + '): <strong class="text-muted">0đ</strong> (Nghỉ Tết/Lễ)';
    } else if (hasFixedAmount) {
      paySummaryHtml =
        'Chốt lương kỳ ' + esc(payCycleTag) + ' (' + esc(fmtDateShort(ws.paydayDate)) + '): <strong class="text-cobalt">' + esc(fmtMoney(fixedWage)) + '</strong>' +
        (paydayOv.received ? ' · Đã nhận' : '') +
        (adj !== 0 ? ' (điều chỉnh ' + esc(fmtShort(adj)) + ')' : '');
    } else if (isCurrentOrPastWeek) {
      const upcomingPart = Math.max(0, scheduledRaw - earnedRaw);
      paySummaryHtml =
        'Đã làm kỳ ' + esc(payCycleTag) + ' (' + esc(fmtDateShort(ws.paydayDate)) + '): <strong class="text-cobalt">' + esc(fmtMoney(finalEarnedWage)) + '</strong>' +
        (upcomingPart > 0
          ? ' · Đăng ký sắp tới: +' + esc(fmtMoney(upcomingPart)) + ' (chưa tính vào Hũ)'
          : (!hasAnyShift ? ' · Tuần chưa xếp ca' : '')) +
        (adj !== 0 ? ' (điều chỉnh ' + esc(fmtShort(adj)) + ')' : '');
    } else if (hasAnyShift) {
      paySummaryHtml =
        'Đang đăng ký kỳ ' + esc(payCycleTag) + ' (' + esc(fmtDateShort(ws.paydayDate)) + '): <strong class="text-cobalt">' + esc(fmtMoney(finalScheduledWage)) + '</strong> (chưa làm xong · chưa cộng Hũ)' +
        (adj !== 0 ? ' (điều chỉnh ' + esc(fmtShort(adj)) + ')' : '');
    } else {
      paySummaryHtml = 'Lương theo ca đã xếp: 0đ · Chưa đăng ký ca tuần này';
    }

    let selectedDate = uiState.selectedDate;
    if (!selectedDate || !ws.days.some(function (d) { return d.date === selectedDate; })) {
      const todayDay = ws.days.find(function (d) { return d.date === state.today; });
      selectedDate = todayDay ? todayDay.date : ws.days[0].date;
      uiState.selectedDate = selectedDate;
    }
    const activeDay = ws.days.find(function (d) { return d.date === selectedDate; }) || ws.days[0];
    const mode = uiState.calendarMode || 'live';

    const isToday = activeDay.date === state.today;
    const isRealTime = state.useRealTime !== false;
    const realNow = new Date();
    const realMin = realNow.getHours() * 60 + realNow.getMinutes();
    const simMin = uiState.simTimeMin ?? null;
    const nowMin = simMin !== null ? simMin : realMin;
    const applyTime = isToday || simMin !== null;
    const classified = mode === 'live' ? classifyDayEvents(activeDay, state, nowMin, applyTime) : { active: [], past: [], cancelled: [] };
    const focusItem = classified.active[0] || null;

    let heroEyebrowHtml = '';
    let heroFigureCls = 'cnh-figure tnum';
    let heroFigureHtml = '';
    let heroSubHtml = '';

    if (mode === 'live') {
      if (simMin !== null) {
        heroEyebrowHtml = '<span>' + esc(DAY_FULL[activeDay.weekday]) + ' · ' + esc(fmtDateShort(activeDay.date)) + ' · <strong class="tnum">' + esc(fmtHm(nowMin)) + '</strong> (Xem thử)</span>';
      } else if (isToday && isRealTime) {
        heroEyebrowHtml = '<span class="live-dot" aria-hidden="true"></span><span>' + esc(DAY_FULL[activeDay.weekday]) + ' · ' + esc(fmtDateShort(activeDay.date)) + ' · <strong class="tnum">' + esc(fmtHm(nowMin)) + '</strong></span>';
      } else if (isToday && !isRealTime) {
        heroEyebrowHtml =
          '<span>' + esc(DAY_FULL[activeDay.weekday]) + ' · ' + esc(fmtDateShort(activeDay.date)) + ' · <strong class="tnum">' + esc(fmtHm(nowMin)) + '</strong> (Mô phỏng)</span>' +
          '<button type="button" class="chip-pill chip-xs active" data-action="enable-realtime">Về ngày thật</button>';
      } else {
        heroEyebrowHtml = '<span>' + esc(DAY_FULL[activeDay.weekday]) + ' · ' + esc(fmtDateShort(activeDay.date)) + ' · Hôm nay ' + esc(fmtDateShort(state.today)) + '</span>';
      }

      if (focusItem && focusItem.type === 'event' && focusItem.allDay) {
        const meta = EVENT_CAT_META[focusItem.category] || EVENT_CAT_META.personal;
        heroFigureCls += ' is-text';
        heroFigureHtml = 'Cả ngày';
        heroSubHtml = esc(meta.name) + ' · <strong>' + esc(focusItem.title) + '</strong>' + (focusItem.location ? ' · ' + esc(focusItem.location) : '');
      } else if (focusItem && applyTime) {
        const rangeTxt = fmtHm(focusItem.startMin) + ' – ' + fmtHm(focusItem.endMin);
        const extraTxt = focusItem.type === 'course'
          ? (focusItem.room ? ' · <span class="nowrap">Phòng ' + esc(focusItem.room) + '</span>' : '')
          : (focusItem.type === 'event'
            ? (focusItem.location ? ' · <span class="nowrap">' + esc(focusItem.location) + '</span>' : '')
            : (' · <span class="nowrap">+' + esc(fmtMoney(focusItem.pay)) + '</span>'));
        if (focusItem.status === 'live') {
          heroFigureCls += ' is-live-focus';
          heroFigureHtml = 'Còn ' + fmtRemainNativeHtml(focusItem.endMin - nowMin);
          const liveVerb = focusItem.type === 'course' ? 'Đang học' : (focusItem.type === 'event' ? 'Đang diễn ra' : 'Đang trong ca');
          heroSubHtml = liveVerb + ' · <strong>' + esc(focusItem.title) + '</strong> · <span class="tnum">' + esc(rangeTxt) + '</span>' + extraTxt;
        } else {
          heroFigureHtml = 'Sau ' + fmtRemainNativeHtml(focusItem.startMin - nowMin);
          heroSubHtml = 'Kế tiếp · <strong>' + esc(focusItem.title) + '</strong> · <span class="tnum">' + esc(rangeTxt) + '</span>' + extraTxt;
        }
      } else if (focusItem) {
        heroFigureHtml = esc(fmtHm(focusItem.startMin)) + ' <span class="hero-unit">bắt đầu</span>';
        heroSubHtml = '<strong>' + esc(focusItem.title) + '</strong> · ' + classified.active.length + ' lịch trong ngày';
      } else if (classified.past.length > 0) {
        heroFigureCls += ' is-text';
        heroFigureHtml = 'Xong lịch hôm nay';
        heroSubHtml = 'Đã qua ' + classified.past.length + ' lịch trong ngày';
      } else {
        heroFigureCls += ' is-text';
        heroFigureHtml = 'Rảnh cả ngày';
        heroSubHtml = shiftWorkOn ? 'Không có giờ học, sự kiện hay ca làm trong ngày này' : 'Không có giờ học hay sự kiện trong ngày này';
      }
    } else if (!shiftWorkOn) {
      heroEyebrowHtml = '<span>Lịch tuần · <span class="tnum">' + esc(fmtDateShort(ws.weekMonday)) + ' – ' + esc(fmtDateShort(ws.weekSunday)) + '</span></span>';
      heroFigureHtml = (weekCourseCount + weekEventCount) + ' <span class="hero-unit">lịch</span>';
      heroSubHtml = paySummaryHtml;
    } else {
      const gridTotalWage = isHolidayOff
        ? 0
        : (hasFixedAmount ? fixedWage : (isCurrentOrPastWeek ? finalEarnedWage : finalScheduledWage));
      heroEyebrowHtml = '<span>Lịch tuần · <span class="tnum">' + esc(fmtDateShort(ws.weekMonday)) + ' – ' + esc(fmtDateShort(ws.weekSunday)) + '</span></span>';
      heroFigureHtml = fmtMoneyNativeHtml(gridTotalWage);
      heroSubHtml = paySummaryHtml;
    }

    const weekBarSubHtml = mode === 'live'
      ? paySummaryHtml
      : (readOnly
        ? 'Chạm vào khối lịch để xem chi tiết'
        : (!shiftWorkOn
          ? 'Chạm cột ngày để thêm sự kiện mới'
          : (!hasPaydayCycle
            ? 'Chế độ lương Tự do · Chạm ô trống để thêm lịch'
            : ('Kỳ lương ' + esc(payCycleTag) + ' · ' + esc(fmtDateShort(ws.paydayDate)) + (isHolidayOff ? ' · Nghỉ lễ' : (paydayOv && paydayOv.received ? ' · Đã nhận' : ''))))));

    let html = '';

    html += (
      '<div class="cal-native-hero">' +
      '<div class="cnh-top">' +
      '<div class="cnh-eyebrow">' + heroEyebrowHtml + '</div>' +
      '<div class="seg-control cal-seg ux u047-seg" role="group" aria-label="Chế độ xem lịch">' +
      '<button type="button" class="seg-btn ' + (mode === 'live' ? 'active' : '') + '" data-action="cal-mode" data-mode="live">Hôm nay</button>' +
      '<button type="button" class="seg-btn ' + (mode === 'grid' ? 'active' : '') + '" data-action="cal-mode" data-mode="grid">Tuần</button>' +
      '</div>' +
      '</div>' +
      '<div class="' + heroFigureCls + '">' + heroFigureHtml + '</div>' +
      '<p class="cnh-sub">' + heroSubHtml + '</p>' +
      '</div>' +
      '<div class="cal-week-bar">' +
      '<button type="button" class="icon-circle-btn" data-action="week-prev" aria-label="Tuần trước">' + ICONS.chevronL + '</button>' +
      '<div class="cal-week-meta">' +
      '<div class="cal-week-title tnum">' + esc(fmtDateShort(ws.weekMonday)) + ' – ' + esc(fmtDateShort(ws.weekSunday)) + '</div>' +
      '<div class="cal-week-sub tnum">' + weekBarSubHtml + '</div>' +
      '</div>' +
      '<button type="button" class="icon-circle-btn" data-action="week-next" aria-label="Tuần sau">' + ICONS.chevronR + '</button>' +
      '</div>' +
      '<div class="week-mini-actions' + (shiftsCollapsed ? ' is-shifts-collapsed' : '') + '" role="group" aria-label="Thao tác trong tuần">' +
      '<button type="button" class="chip-pill" data-action="week-today">Tuần này</button>' +
      (readOnly
        ? ''
        : ('<button type="button" class="chip-pill active" data-action="open-add-schedule" data-date="' + esc(activeDay.date) + '">+ Thêm lịch</button>' +
          '<button type="button" class="chip-pill" data-action="open-ocr-importer">Quét ảnh TKB</button>' +
          '<button type="button" class="chip-pill" data-action="open-importer">+ Nhập lịch / Cài đặt</button>' +
          (shiftWorkOn
            ? '<button type="button" class="chip-pill cal-shift-chip" data-action="open-shift-manager" data-open-add="1">+ Mẫu ca làm</button>' +
              '<button type="button" class="chip-pill cal-shift-chip" data-action="copy-prev-week" data-monday="' + esc(ws.weekMonday) + '">Chép tuần trước</button>' +
              (hasAnyShift ? '<button type="button" class="chip-pill cal-shift-chip" data-action="clear-week" data-monday="' + esc(ws.weekMonday) + '">Xóa lịch tuần</button>' : '') +
              (hasPaydayCycle
                ? '<button type="button" class="chip-pill cal-shift-chip" data-action="open-payday-adj" data-payday="' + esc(ws.paydayDate) + '">Thưởng/Phạt</button>' +
                  '<button type="button" class="chip-pill cal-shift-chip ' + (isHolidayOff ? 'active' : '') + '" data-action="toggle-holiday-off" data-payday="' + esc(ws.paydayDate) + '">Nghỉ Tết (0đ)</button>'
                : '')
            : ''))) +
      '</div>'
    );

    if (mode === 'live') {
      html += (
        '<div class="day-strip">' +
        ws.days.map(function (d) {
          const isSel = d.date === activeDay.date;
          const isTod = d.date === state.today;
          const hasCourse = (d.busyBlocks || []).some(function (b) { return !b.cancelled && b.kind !== 'event'; });
          const hasEvent = (d.busyBlocks || []).some(function (b) { return !b.cancelled && b.kind === 'event'; });
          return (
            '<button type="button" class="day-pill ' + (isSel ? 'active ' : '') + (isTod ? 'is-today' : '') + '" data-action="select-day" data-date="' + esc(d.date) + '">' +
            '<span class="dp-wd">' + DAY_SHORT[d.weekday] + '</span>' +
            '<span class="dp-num tnum">' + esc(d.date.slice(8, 10)) + '</span>' +
            '<span class="dp-dots">' +
            (hasCourse ? '<i class="dot-red"></i>' : '') +
            (hasEvent ? '<i class="dot-amber"></i>' : '') +
            (shiftWorkOn && d.selectedShift ? '<i class="dot-cobalt"></i>' : '') +
            '</span>' +
            '</button>'
          );
        }).join('') +
        '</div>'
      );
      html += renderLiveView(activeDay, state, uiState, {
        simMin: simMin,
        classified: classified,
        readOnly: readOnly,
      });
    } else {
      html += renderWeekGrid(ws, state.today, shiftWorkOn, shiftsCollapsed, state.shiftRates, readOnly);
    }

    container.innerHTML = html;
  }

  global.TempoCalendarUI = {
    renderCalendarTab: renderCalendarTab,
    classifyDayEvents: classifyDayEvents,
    gridYToMinutes: gridYToMinutes,
    DAY_FULL: DAY_FULL,
  };
})(typeof window !== 'undefined' ? window : globalThis);
