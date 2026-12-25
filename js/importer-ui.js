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

  function fmtHm(min) {
    const m = ((Number(min) % 1440) + 1440) % 1440;
    return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  }

  function parseHm(str, fallback) {
    const p = String(str || '').split(':');
    if (p.length !== 2) return fallback;
    const h = Number(p[0]);
    const m = Number(p[1]);
    if (Number.isNaN(h) || Number.isNaN(m)) return fallback;
    return Math.min(1439, Math.max(0, h * 60 + m));
  }

  function parseShiftRangeMinutes(startHm, endHm, prevStart, prevEnd) {
    const s = parseHm(startHm, prevStart != null ? prevStart : 480);
    let e = parseHm(endHm, prevEnd != null ? prevEnd : 720);
    if (e <= s) e += 1440; // overnight shift (e.g., 22:00 -> 06:00 next day)
    return { startMin: s, endMin: e };
  }

  function getDefaultRange() {
    const today = global.TempoStore ? global.TempoStore.getState().today : undefined;
    if (global.TempoTluExtractor && typeof global.TempoTluExtractor.defaultDateRange === 'function') {
      return global.TempoTluExtractor.defaultDateRange(today);
    }
    const now = new Date();
    const sd = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
    return { startDate: sd, endDate: sd };
  }

  function fillMissingDates(list, range) {
    const def = range || getDefaultRange();
    return (Array.isArray(list) ? list : []).map(function (c, i) {
      return {
        id: String(c.id || ('imp-' + (i + 1))),
        name: String(c.name || 'Môn học').trim(),
        code: String(c.code || '').trim(),
        weekday: Math.min(7, Math.max(1, Number(c.weekday) || 1)),
        startPeriod: Math.min(15, Math.max(1, Number(c.startPeriod) || 1)),
        endPeriod: Math.min(15, Math.max(Number(c.startPeriod) || 1, Number(c.endPeriod) || 1)),
        room: String(c.room || '').trim(),
        startDate: String(c.startDate || def.startDate || '').trim(),
        endDate: String(c.endDate || def.endDate || '').trim(),
      };
    });
  }

  function parseCoursesAny(rawText, bells) {
    const trimmed = String(rawText || '').trim();
    if (!trimmed) throw new Error('Chưa có dữ liệu lịch học.');
    const defRange = getDefaultRange();
    const ext = global.TempoTluExtractor;
    const opts = { bells: bells, startDate: defRange.startDate, endDate: defRange.endDate };

    // 1. JSON envelope { rawHtml?, rawText? } from WebView scraper
    try {
      const obj = JSON.parse(trimmed);
      if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
        if (typeof obj.rawHtml === 'string' && ext && typeof ext.extractFromHtmlTable === 'function') {
          const fromHtml = ext.extractFromHtmlTable(obj.rawHtml, bells, opts);
          if (fromHtml.length) return fillMissingDates(fromHtml, defRange);
        }
        if (typeof obj.rawText === 'string' && ext && typeof ext.extractFromDomText === 'function') {
          const fromDom = ext.extractFromDomText(obj.rawText, opts);
          if (fromDom.length) return fillMissingDates(fromDom, defRange);
        }
      }
    } catch (_) {}

    // 2. Direct HTML table snippet
    if (/<tr\b/i.test(trimmed) && /<t[dh]\b/i.test(trimmed) && ext && typeof ext.extractFromHtmlTable === 'function') {
      const fromHtml = ext.extractFromHtmlTable(trimmed, bells, opts);
      if (fromHtml.length) return fillMissingDates(fromHtml, defRange);
    }

    // 3. Rust WASM parser (.ics, TLU JSON, Edusoft JSON, CSV/TSV)
    if (global.TempoWasm && typeof global.TempoWasm.parseTimetable === 'function') {
      try {
        const res = global.TempoWasm.parseTimetable(trimmed, bells);
        if (res && Array.isArray(res.courses) && res.courses.length) {
          return fillMissingDates(res.courses, defRange);
        }
      } catch (_) {}
    }

    // 4. JS CSV/TSV fallback
    if (ext && typeof ext.extractFromCsvTsv === 'function') {
      const fromCsv = ext.extractFromCsvTsv(trimmed, bells, opts);
      if (fromCsv.length) return fillMissingDates(fromCsv, defRange);
    }

    // 5. DOM text & OCR line fallback
    if (ext && typeof ext.extractFromDomText === 'function') {
      const fallback = ext.extractFromDomText(trimmed, opts);
      if (fallback.length) return fillMissingDates(fallback, defRange);
    }
    if (ext && typeof ext.extractFromOcrLines === 'function') {
      const ocrFallback = ext.extractFromOcrLines(trimmed, bells, opts);
      if (ocrFallback.length) return fillMissingDates(ocrFallback, defRange);
    }

    throw new Error('Không đọc được danh sách môn học từ dữ liệu đã dán.');
  }

  function openPreviewCoursesModal(courses, openModal, closeModal, showToast) {
    const dayNames = ['', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật'];
    const defRange = getDefaultRange();
    let draft = fillMissingDates(courses, defRange);

    function syncDraftFromDom(body) {
      const cards = body.querySelectorAll('.prev-course-card');
      const next = [];
      cards.forEach(function (card, idx) {
        const base = draft[idx] || {};
        const nameEl = card.querySelector('[data-prev-name]');
        const codeEl = card.querySelector('[data-prev-code]');
        const wdEl = card.querySelector('[data-prev-wd]');
        const spEl = card.querySelector('[data-prev-sp]');
        const epEl = card.querySelector('[data-prev-ep]');
        const roomEl = card.querySelector('[data-prev-room]');
        const sp = Math.min(15, Math.max(1, Number(spEl ? spEl.value : base.startPeriod) || 1));
        const ep = Math.min(15, Math.max(sp, Number(epEl ? epEl.value : base.endPeriod) || sp));
        next.push({
          id: base.id || ('prev-' + (idx + 1)),
          name: nameEl ? nameEl.value.trim() : (base.name || ''),
          code: codeEl ? codeEl.value.trim() : (base.code || ''),
          weekday: Math.min(7, Math.max(1, Number(wdEl ? wdEl.value : base.weekday) || 1)),
          startPeriod: sp,
          endPeriod: ep,
          room: roomEl ? roomEl.value.trim() : (base.room || ''),
          startDate: base.startDate || defRange.startDate,
          endDate: base.endDate || defRange.endDate,
        });
      });
      draft = next;
    }

    function renderPreview(body) {
      const gStart = (draft[0] && draft[0].startDate) || defRange.startDate;
      const gEnd = (draft[0] && draft[0].endDate) || defRange.endDate;

      const html =
        '<p class="card-sub" style="margin-bottom:10px">Tìm thấy <strong>' + draft.length + '</strong> buổi học. Bạn có thể sửa trực tiếp từng dòng trước khi lưu:</p>' +
        '<div class="shift-edit-card" style="margin-bottom:12px">' +
        '<div class="field-label" style="margin-bottom:6px">Khung ngày áp dụng chung</div>' +
        '<div class="btn-row-2" style="margin-bottom:8px">' +
        '<input id="prev-global-sd" class="field-input tnum" type="date" value="' + esc(gStart) + '" aria-label="Từ ngày" />' +
        '<input id="prev-global-ed" class="field-input tnum" type="date" value="' + esc(gEnd) + '" aria-label="Đến ngày" />' +
        '</div>' +
        '<button type="button" class="btn-soft" style="width:100%" id="btn-prev-apply-dates">Áp dụng ngày cho tất cả dòng</button>' +
        '</div>' +
        '<div class="prev-course-list" style="margin-bottom:10px">' +
        draft.map(function (c, idx) {
          return (
            '<div class="prev-course-card" data-prev-idx="' + idx + '">' +
            '<div class="prev-course-head">' +
            '<input class="field-input" data-prev-name type="text" value="' + esc(c.name) + '" placeholder="Tên môn học" aria-label="Tên môn học" />' +
            '<button type="button" class="btn-soft danger chip-xs" data-prev-del="' + idx + '" aria-label="Xóa dòng">Xóa</button>' +
            '</div>' +
            '<div class="prev-course-row">' +
            '<select class="field-input" data-prev-wd aria-label="Thứ">' +
            [1, 2, 3, 4, 5, 6, 7].map(function (w) {
              return '<option value="' + w + '"' + (Number(c.weekday) === w ? ' selected' : '') + '>' + dayNames[w] + '</option>';
            }).join('') +
            '</select>' +
            '<div class="inline-input-row" style="margin-top:0">' +
            '<input class="field-input tnum" data-prev-sp type="number" min="1" max="15" value="' + c.startPeriod + '" title="Từ tiết" aria-label="Từ tiết" />' +
            '<input class="field-input tnum" data-prev-ep type="number" min="1" max="15" value="' + c.endPeriod + '" title="Đến tiết" aria-label="Đến tiết" />' +
            '</div>' +
            '</div>' +
            '<div class="btn-row-2">' +
            '<input class="field-input" data-prev-room type="text" value="' + esc(c.room) + '" placeholder="Phòng học" aria-label="Phòng học" />' +
            '<input class="field-input" data-prev-code type="text" value="' + esc(c.code) + '" placeholder="Mã môn (tùy chọn)" aria-label="Mã môn" />' +
            '</div>' +
            '</div>'
          );
        }).join('') +
        '</div>' +
        '<button type="button" class="btn-soft" style="width:100%;margin-bottom:12px" id="btn-prev-add-row">+ Thêm dòng mới</button>' +
        '<div class="btn-row-2">' +
        '<button type="button" class="btn-soft active" id="btn-prev-merge">Gộp thêm vào lịch</button>' +
        '<button type="button" class="btn-primary" id="btn-prev-replace">Thay thế lịch cũ</button>' +
        '</div>';

      body.innerHTML = html;

      const applyBtn = body.querySelector('#btn-prev-apply-dates');
      if (applyBtn) {
        applyBtn.addEventListener('click', function () {
          syncDraftFromDom(body);
          const sd = body.querySelector('#prev-global-sd').value || defRange.startDate;
          const ed = body.querySelector('#prev-global-ed').value || sd;
          draft.forEach(function (c) { c.startDate = sd; c.endDate = ed; });
          showToast('Đã áp dụng khung ngày cho ' + draft.length + ' dòng.');
        });
      }

      body.querySelectorAll('[data-prev-del]').forEach(function (delBtn) {
        delBtn.addEventListener('click', function () {
          syncDraftFromDom(body);
          const i = Number(delBtn.getAttribute('data-prev-del'));
          draft.splice(i, 1);
          renderPreview(body);
        });
      });

      const addRowBtn = body.querySelector('#btn-prev-add-row');
      if (addRowBtn) {
        addRowBtn.addEventListener('click', function () {
          syncDraftFromDom(body);
          const sd = body.querySelector('#prev-global-sd').value || defRange.startDate;
          const ed = body.querySelector('#prev-global-ed').value || defRange.endDate;
          draft.push({
            id: 'prev-new-' + Date.now(),
            name: '',
            code: '',
            weekday: 1,
            startPeriod: 1,
            endPeriod: 3,
            room: '',
            startDate: sd,
            endDate: ed,
          });
          renderPreview(body);
        });
      }

      function collectValid() {
        syncDraftFromDom(body);
        const sd = body.querySelector('#prev-global-sd').value || defRange.startDate;
        const ed = body.querySelector('#prev-global-ed').value || defRange.endDate;
        return draft
          .filter(function (c) { return c.name && c.name.trim().length > 0; })
          .map(function (c) {
            return Object.assign({}, c, {
              startDate: c.startDate || sd,
              endDate: c.endDate || ed,
            });
          });
      }

      body.querySelector('#btn-prev-merge').addEventListener('click', function () {
        const finalCourses = collectValid();
        if (!finalCourses.length) {
          showToast('Cần ít nhất 1 môn học có tên.', true);
          return;
        }
        global.TempoStore.mergeCourses(finalCourses);
        closeModal();
        showToast('Đã gộp ' + finalCourses.length + ' buổi học vào lịch.');
      });

      body.querySelector('#btn-prev-replace').addEventListener('click', function () {
        const finalCourses = collectValid();
        if (!finalCourses.length) {
          showToast('Cần ít nhất 1 môn học có tên.', true);
          return;
        }
        global.TempoStore.replaceCourses(finalCourses);
        closeModal();
        showToast('Đã thay thế lịch học bằng ' + finalCourses.length + ' buổi mới.');
      });
    }

    openModal('Xem trước & chỉnh sửa lịch học', '', renderPreview);
  }

  function openImporterModal(openModal, closeModal, showToast, initialTab = 'tlu', opts = null) {
    const initOpts = opts && typeof opts === 'object' ? opts : {};
    let subTab = initialTab === 'settings' ? 'bells' : initialTab;
    let ocrMode = 'offline';
    let ocrFile = null;
    let ocrPreviewUrl = '';
    let ocrStatusText = '';
    let ocrLastRawText = '';
    let ocrRunning = false;
    let byokFetchedModels = [];
    let byokModelsLoading = false;
    let byokModelsStatus = '';
    let addShiftOpen = !!initOpts.openAddShift;
    let pendingPasteText = '';

    function renderModalContent(body) {
      const state = global.TempoStore.getState();
      const hasNative = !!(global.TempoNative && typeof global.TempoNative.openTluPortal === 'function');
      const dayNames = ['', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật'];
      const presets = (global.TempoTluExtractor && global.TempoTluExtractor.SCHOOL_PRESETS) || [];
      const bellPresets = (global.TempoStore && global.TempoStore.getBellPresets) ? global.TempoStore.getBellPresets() : [];
      const defRange = getDefaultRange();
      const currentPortalUrl = state.schoolPortalUrl || 'https://sinhvien1.tlu.edu.vn';
      const matchedSchool = presets.find(function (p) { return p.url && p.url === currentPortalUrl; }) || presets[presets.length - 1];

      let tabBody = '';
      if (subTab === 'tlu') {
        tabBody =
          '<div class="field-group">' +
          '<label class="field-label" for="imp-school-preset">Chọn nhanh cổng sinh viên trường</label>' +
          '<select id="imp-school-preset" class="field-input">' +
          presets.map(function (p) {
            return '<option value="' + esc(p.id) + '"' + (matchedSchool && matchedSchool.id === p.id ? ' selected' : '') + '>' + esc(p.name) + '</option>';
          }).join('') +
          '</select>' +
          '</div>' +
          '<div class="field-group">' +
          '<label class="field-label" for="imp-tlu-url">Địa chỉ cổng sinh viên (https://)</label>' +
          '<input id="imp-tlu-url" class="field-input" type="url" value="' + esc(currentPortalUrl) + '" placeholder="https://..." />' +
          '</div>' +
          '<div id="imp-school-bell-wrap" style="margin-bottom:12px">' +
          (matchedSchool && matchedSchool.bellPresetId
            ? '<button type="button" class="btn-soft" style="width:100%" id="btn-apply-school-bell">Áp dụng khung giờ tiết của ' + esc(matchedSchool.name) + '</button>'
            : '') +
          '</div>' +
          '<p class="card-sub" style="margin-bottom:12px">' +
          (hasNative
            ? 'App mở trang trường trong WebView an toàn (không lưu mật khẩu hay cache). Vào mục Thời khóa biểu rồi bấm <strong>"Quét lịch học"</strong>.'
            : 'Trên trình duyệt Web/PWA, bạn có thể chụp màn hình TKB sang mục <strong>"Quét ảnh TKB"</strong> hoặc copy bảng/tải tệp <code>.ics/.csv</code> ở mục <strong>"Tệp / Dán"</strong>.') +
          '</p>' +
          (hasNative
            ? '<button type="button" class="btn-primary" id="btn-open-tlu-portal">Mở cổng trường &amp; Quét lịch học</button>'
            : '<div class="btn-row-2">' +
              '<button type="button" class="btn-primary" id="btn-goto-ocr-tab">Quét ảnh TKB</button>' +
              '<button type="button" class="btn-soft active" id="btn-goto-file-tab">Tệp / Dán bảng</button>' +
              '</div>');
      } else if (subTab === 'ocr') {
        const ocrMod = global.TempoTimetableOcr;
        const hasKey = !!(ocrMod && ocrMod.hasByokKey());
        const hasNativeOcr = !!(global.TempoNative && typeof global.TempoNative.ocrTimetableImage === 'function');
        const currentModel = (ocrMod && ocrMod.getByokModel) ? ocrMod.getByokModel() : 'gemini-3.8-flash';
        const presetModels = (ocrMod && Array.isArray(ocrMod.RECOMMENDED_BYOK_MODELS))
          ? ocrMod.RECOMMENDED_BYOK_MODELS
          : ['gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-3.6-flash', 'gemini-3.5-flash'];
        const modelSeen = new Set();
        const modelOptions = [];
        presetModels.forEach(function (id) {
          if (!modelSeen.has(id)) {
            modelSeen.add(id);
            modelOptions.push({ id: id, label: id + (id === presetModels[0] ? ' (khuyên dùng)' : '') });
          }
        });
        byokFetchedModels.forEach(function (m) {
          if (m && m.id && !modelSeen.has(m.id)) {
            modelSeen.add(m.id);
            modelOptions.push({ id: m.id, label: m.displayName && m.displayName !== m.id ? (m.id + ' — ' + m.displayName) : m.id });
          }
        });
        if (currentModel && !modelSeen.has(currentModel)) {
          modelSeen.add(currentModel);
          modelOptions.push({ id: currentModel, label: currentModel + ' (tùy chỉnh)' });
        }
        tabBody =
          '<div class="seg-control seg-full" role="tablist" aria-label="Chế độ quét ảnh TKB" style="margin-bottom:12px">' +
          '<button type="button" class="seg-btn ' + (ocrMode === 'offline' ? 'active' : '') + '" data-ocr-mode="offline">Offline (0 key)</button>' +
          '<button type="button" class="seg-btn ' + (ocrMode === 'byok' ? 'active' : '') + '" data-ocr-mode="byok">AI Vision (BYOK)</button>' +
          '</div>' +
          (ocrMode === 'byok'
            ? '<div class="byok-box" style="margin-bottom:12px">' +
              '<div class="field-label" style="margin-bottom:6px">Gemini API Key cá nhân (' + (hasKey ? 'Đã lưu cục bộ' : 'Chưa lưu') + ')</div>' +
              '<div class="inline-input-row" style="margin-top:0;margin-bottom:8px">' +
              '<input id="imp-byok-key" class="field-input" type="password" placeholder="' + (hasKey ? '••••••••••••••••' : 'Dán AIza... (chỉ lưu trên máy)') + '" autocomplete="off" />' +
              '<button type="button" class="btn-soft active" id="btn-save-byok">Lưu</button>' +
              (hasKey ? '<button type="button" class="btn-soft danger" id="btn-clear-byok">Xóa</button>' : '') +
              '</div>' +
              '<div class="field-label" style="margin-bottom:6px">Model Gemini Vision (<span class="tnum">' + esc(currentModel) + '</span>)</div>' +
              '<div class="inline-input-row" style="margin-top:0;margin-bottom:8px">' +
              '<select id="imp-byok-model-select" class="field-input" aria-label="Chọn model Gemini Vision">' +
              modelOptions.map(function (o) {
                return '<option value="' + esc(o.id) + '"' + (o.id === currentModel ? ' selected' : '') + '>' + esc(o.label) + '</option>';
              }).join('') +
              '</select>' +
              '<button type="button" class="btn-soft" id="btn-fetch-byok-models" style="white-space:nowrap;flex-shrink:0"' + (byokModelsLoading ? ' disabled' : '') + '>' + (byokModelsLoading ? 'Đang tải...' : 'Tải DS model') + '</button>' +
              '</div>' +
              '<div class="inline-input-row" style="margin-top:0;margin-bottom:8px">' +
              '<input id="imp-byok-model" class="field-input tnum" type="text" value="' + esc(currentModel) + '" placeholder="Nhập mã model (vd: gemini-3.8-flash)" autocomplete="off" aria-label="Mã model Gemini tùy chỉnh" />' +
              '<button type="button" class="btn-soft active" id="btn-save-byok-model" style="white-space:nowrap;flex-shrink:0">Lưu model</button>' +
              '</div>' +
              (byokModelsStatus ? '<p class="byok-note" style="margin-bottom:6px">' + esc(byokModelsStatus) + '</p>' : '') +
              '<p class="byok-note">Key lưu tách biệt khỏi tệp sao lưu JSON. Khi quét, ảnh nén gửi trực tiếp từ máy bạn tới Google Gemini (không qua máy chủ Tempo).</p>' +
              '</div>'
            : '<p class="card-sub" style="margin-bottom:10px">' +
              (hasNativeOcr
                ? 'Dùng Google ML Kit chạy offline trực tiếp trên máy Android — bảo mật tuyệt đối, đọc tốt ảnh danh sách &amp; bảng TKB.'
                : 'Dùng Tesseract.js chạy ngay trên trình duyệt (lần đầu tải bộ nhận diện Tiếng Việt). Với ảnh bảng lưới nhiều màu phức tạp, bạn có thể chuyển sang AI Vision (BYOK).') +
              '</p>') +
          '<div class="ocr-drop-box" style="margin-bottom:10px">' +
          '<input type="file" id="imp-ocr-file" accept="image/*" hidden />' +
          (ocrPreviewUrl ? '<img src="' + esc(ocrPreviewUrl) + '" alt="Ảnh thời khóa biểu" class="ocr-thumb-preview" />' : '') +
          '<button type="button" class="btn-soft active" id="btn-pick-ocr-image">' + (ocrFile ? 'Đổi ảnh thời khóa biểu' : 'Chọn ảnh chụp màn hình TKB') + '</button>' +
          '</div>' +
          (ocrStatusText ? '<div id="imp-ocr-status" class="ocr-status-bar">' + esc(ocrStatusText) + '</div>' : '<div id="imp-ocr-status" class="ocr-status-bar" hidden></div>') +
          '<button type="button" class="btn-primary" id="btn-run-ocr"' + (ocrRunning ? ' disabled' : '') + '>' + (ocrRunning ? 'Đang quét ảnh...' : 'Quét ảnh thời khóa biểu') + '</button>' +
          (ocrLastRawText
            ? '<button type="button" class="btn-soft" style="width:100%;margin-top:8px" id="btn-ocr-to-paste">Đưa văn bản OCR sang tab Dán để sửa</button>'
            : '');
      } else if (subTab === 'file') {
        tabBody =
          '<div class="btn-row-2" style="margin-bottom:10px">' +
          '<button type="button" class="btn-soft active" id="btn-pick-tt-file">Chọn tệp .ics / .json / .csv</button>' +
          '<button type="button" class="btn-soft" id="btn-paste-tlu-sample">Điền mẫu CSV</button>' +
          '</div>' +
          '<div class="field-group">' +
          '<label class="field-label" for="imp-raw-text">Hoặc dán JSON trường, .ics, CSV/TSV hoặc bảng HTML copy từ web</label>' +
          '<textarea id="imp-raw-text" class="field-input" rows="5" style="min-height:110px;resize:vertical" placeholder="Dán dữ liệu thời khóa biểu tại đây...">' + esc(pendingPasteText) + '</textarea>' +
          '</div>' +
          '<button type="button" class="btn-primary" id="btn-parse-tt-raw">Phân tích lịch học</button>';
      } else if (subTab === 'manual') {
        tabBody =
          '<div class="field-group"><label class="field-label" for="mc-name">Tên môn học</label><input id="mc-name" class="field-input" type="text" placeholder="Ví dụ: Tiếng Anh học phần 1" /></div>' +
          '<div class="btn-row-2">' +
          '<div class="field-group"><label class="field-label" for="mc-code">Mã môn</label><input id="mc-code" class="field-input" type="text" placeholder="ENG101" /></div>' +
          '<div class="field-group"><label class="field-label" for="mc-room">Phòng</label><input id="mc-room" class="field-input" type="text" placeholder="P.201-K1" /></div>' +
          '</div>' +
          '<div class="btn-row-2">' +
          '<div class="field-group"><label class="field-label" for="mc-wd">Thứ</label><select id="mc-wd" class="field-input">' +
          [1, 2, 3, 4, 5, 6, 7].map(function (w) { return '<option value="' + w + '">' + dayNames[w] + '</option>'; }).join('') +
          '</select></div>' +
          '<div class="field-group"><label class="field-label" for="mc-sp">Tiết (từ – đến)</label><div class="inline-input-row" style="margin-top:0"><input id="mc-sp" class="field-input tnum" type="number" min="1" max="15" value="7" /><input id="mc-ep" class="field-input tnum" type="number" min="1" max="15" value="9" /></div></div>' +
          '</div>' +
          '<div class="btn-row-2">' +
          '<div class="field-group"><label class="field-label" for="mc-sd">Từ ngày</label><input id="mc-sd" class="field-input tnum" type="date" value="' + esc(defRange.startDate) + '" /></div>' +
          '<div class="field-group"><label class="field-label" for="mc-ed">Đến ngày</label><input id="mc-ed" class="field-input tnum" type="date" value="' + esc(defRange.endDate) + '" /></div>' +
          '</div>' +
          '<button type="button" class="btn-primary" id="btn-add-manual-course" style="margin-bottom:14px">Thêm môn học</button>' +
          '<div class="section-label">Môn hiện có (' + state.courses.length + ')</div>' +
          '<div class="clean-list">' +
          state.courses.map(function (c) {
            return (
              '<div class="clean-row">' +
              '<div class="row-main"><div class="row-title">' + esc(c.name) + '</div><div class="row-meta">' + esc(dayNames[c.weekday]) + ' · Tiết ' + c.startPeriod + '–' + c.endPeriod + ' · ' + esc(c.room) + '</div></div>' +
              '<button type="button" class="btn-soft danger" data-del-course="' + esc(c.id) + '">Xóa</button>' +
              '</div>'
            );
          }).join('') +
          '</div>';
      } else if (subTab === 'bells') {
        tabBody =
          '<div class="card-head"><strong>Preset khung giờ Tiết</strong></div>' +
          '<div class="inline-input-row" style="margin-top:0;margin-bottom:12px">' +
          '<select id="imp-bell-preset" class="field-input" style="flex:1">' +
          bellPresets.map(function (p) {
            return '<option value="' + esc(p.id) + '"' + (state.bellPresetId === p.id ? ' selected' : '') + '>' + esc(p.name) + '</option>';
          }).join('') +
          '</select>' +
          '<button type="button" class="btn-soft active" id="btn-apply-bell-preset">Áp dụng</button>' +
          '</div>' +
          '<div class="card-head"><strong>Khung giờ Tiết 1–12</strong><button type="button" class="btn-soft" id="btn-reset-bells">Mặc định</button></div>' +
          '<div class="clean-list" style="margin-bottom:12px">' +
          state.bellSchedule.slice(0, 12).map(function (b) {
            return (
              '<div class="clean-row">' +
              '<span class="row-title tnum" style="min-width:58px">Tiết ' + b.period + '</span>' +
              '<div class="inline-input-row" style="margin-top:0;flex:1">' +
              '<input class="field-input tnum" type="time" data-bell-start="' + b.period + '" value="' + fmtHm(b.startMin) + '" />' +
              '<input class="field-input tnum" type="time" data-bell-end="' + b.period + '" value="' + fmtHm(b.endMin) + '" />' +
              '</div>' +
              '</div>'
            );
          }).join('') +
          '</div>' +
          '<button type="button" class="btn-soft active" style="width:100%;margin-bottom:6px" id="btn-save-bells">Lưu bảng giờ Tiết học</button>';
      } else {
        const fmtMoney = global.TempoWalletUI.fmtMoney;
        const shiftWorkOn = state.enableShiftWork !== false;
        tabBody =
          '<label class="switch-row" style="margin-bottom:14px">' +
          '<span class="row-main">' +
          '<strong class="row-title">Có đi làm theo ca</strong>' +
          '<span class="row-meta">Tắt nếu bạn chỉ dùng Lịch học &amp; Sự kiện cá nhân</span>' +
          '</span>' +
          '<input id="imp-enable-shift-work" type="checkbox"' + (shiftWorkOn ? ' checked' : '') + ' />' +
          '</label>' +
          (shiftWorkOn
            ? '<div class="card-head"><strong>Quản lý mẫu ca làm (' + state.shiftRates.length + ')</strong>' +
              '<button type="button" class="btn-soft active" id="btn-toggle-add-shift">' + (addShiftOpen ? 'Đóng form' : '+ Thêm ca mới') + '</button></div>' +
              (addShiftOpen
                ? '<div class="shift-add-box" style="margin-bottom:12px">' +
                  '<div class="btn-row-2" style="margin-bottom:8px">' +
                  '<input id="ns-code" class="field-input" type="text" placeholder="Mã ca (VD: CA_SANG)" />' +
                  '<select id="ns-mode" class="field-input"><option value="fixed">Cố định / ca</option><option value="hourly">Theo giờ (đ/giờ)</option></select>' +
                  '</div>' +
                  '<div class="btn-row-2" style="margin-bottom:8px">' +
                  '<input id="ns-start" class="field-input tnum" type="time" value="08:00" aria-label="Giờ bắt đầu" />' +
                  '<input id="ns-end" class="field-input tnum" type="time" value="12:00" aria-label="Giờ kết thúc" />' +
                  '</div>' +
                  '<div class="inline-input-row" style="margin-top:0">' +
                  '<input id="ns-amount" class="field-input tnum" type="number" step="1000" min="0" placeholder="Số tiền (đ)" />' +
                  '<button type="button" class="btn-primary" id="btn-create-shift">Thêm ca</button>' +
                  '</div>' +
                  '</div>'
                : '') +
              '<div class="prev-course-list" style="margin-bottom:14px">' +
              state.shiftRates.map(function (r) {
                const isHourly = r.payMode === 'hourly';
                const val = isHourly ? (r.hourlyRate || 0) : (r.pay || 0);
                return (
                  '<div class="shift-edit-card" data-shift-card="' + esc(r.code) + '">' +
                  '<div class="prev-course-head">' +
                  '<strong>' + esc(r.code) + ' <span class="code-tag">· ' + fmtMoney(global.TempoStore.calcShiftPay(r)) + '/ca</span></strong>' +
                  '<div style="display:flex;gap:6px">' +
                  '<button type="button" class="btn-soft active chip-xs" data-save-shift="' + esc(r.code) + '">Lưu</button>' +
                  '<button type="button" class="btn-soft danger chip-xs" data-del-shift="' + esc(r.code) + '">Xóa</button>' +
                  '</div>' +
                  '</div>' +
                  '<div class="shift-edit-grid">' +
                  '<input class="field-input tnum" type="time" data-sr-start="' + esc(r.code) + '" value="' + fmtHm(r.startMin) + '" aria-label="Giờ bắt đầu ' + esc(r.code) + '" />' +
                  '<input class="field-input tnum" type="time" data-sr-end="' + esc(r.code) + '" value="' + fmtHm(r.endMin) + '" aria-label="Giờ kết thúc ' + esc(r.code) + '" />' +
                  '<select class="field-input" data-sr-mode="' + esc(r.code) + '" aria-label="Cách tính công">' +
                  '<option value="fixed"' + (!isHourly ? ' selected' : '') + '>Cố định/ca</option>' +
                  '<option value="hourly"' + (isHourly ? ' selected' : '') + '>Theo giờ</option>' +
                  '</select>' +
                  '<input class="field-input tnum" type="number" step="1000" min="0" data-sr-amount="' + esc(r.code) + '" value="' + val + '" placeholder="đ" aria-label="Mức tiền" />' +
                  '</div>' +
                  '</div>'
                );
              }).join('') +
              '</div>' +
              '<div class="card-head"><strong>Lịch mẫu ca làm chuẩn (T2–CN)</strong></div>' +
              '<p class="card-sub">Dùng để tham khảo mức thu nhập tuần chuẩn (không tự cộng lương ảo vào dự báo Hũ Nợ).</p>' +
              '<div class="clean-list">' +
              state.weeklyShiftTemplate.map(function (code, i) {
                return '<label class="clean-row"><span class="row-title" style="min-width:64px">' + dayNames[i + 1] + '</span>' +
                  '<select class="field-input tnum" style="flex:1;min-width:0" data-tpl-day="' + i + '">' +
                  '<option value="">Nghỉ (0đ)</option>' +
                  state.shiftRates.map(function (r) {
                    return '<option value="' + esc(r.code) + '"' + (code === r.code ? ' selected' : '') + '>' +
                      esc(r.code) + ' · ' + esc(r.label) + ' · ' + fmtMoney(global.TempoStore.calcShiftPay(r)) + '</option>';
                  }).join('') +
                  '</select></label>';
              }).join('') +
              '</div>' +
              '<div class="clean-row"><span>Tổng lương mẫu/tuần</span><strong class="tnum text-cobalt" id="tpl-weekly-total" aria-live="polite">' + fmtMoney(global.TempoStore.weeklyTemplatePay(state)) + '</strong></div>' +
              '<button type="button" class="btn-primary" id="btn-save-template">Lưu lịch mẫu ca chuẩn</button>'
            : '<div class="shift-edit-card"><p class="card-sub">Đã tắt chế độ đi làm theo ca. Bật lại công tắc phía trên bất cứ lúc nào để quản lý ca làm và tính lương.</p></div>');
      }

      body.innerHTML =
        '<div class="imp-tabs-row" role="tablist" aria-label="Nguồn nhập lịch học">' +
        [
          { id: 'tlu', label: 'Cổng trường' },
          { id: 'ocr', label: 'Quét ảnh TKB' },
          { id: 'file', label: 'Tệp / Dán' },
          { id: 'manual', label: 'Môn học' },
          { id: 'bells', label: 'Giờ tiết' },
          { id: 'shifts', label: 'Mẫu ca làm' },
        ].map(function (t) {
          return '<button type="button" class="chip-pill ' + (subTab === t.id ? 'active' : '') + '" role="tab" aria-selected="' + (subTab === t.id ? 'true' : 'false') + '" data-imp-tab="' + t.id + '">' + t.label + '</button>';
        }).join('') +
        '</div>' +
        tabBody;

      body.querySelectorAll('[data-imp-tab]').forEach(function (b) {
        b.addEventListener('click', function () {
          subTab = b.getAttribute('data-imp-tab');
          renderModalContent(body);
        });
      });

      // --- Tab: Cổng trường ---
      const schoolSel = body.querySelector('#imp-school-preset');
      if (schoolSel) {
        schoolSel.addEventListener('change', function () {
          const picked = presets.find(function (p) { return p.id === schoolSel.value; });
          const urlInp = body.querySelector('#imp-tlu-url');
          if (picked && picked.url && urlInp) {
            urlInp.value = picked.url;
          }
          const wrap = body.querySelector('#imp-school-bell-wrap');
          if (wrap) {
            wrap.innerHTML = picked && picked.bellPresetId
              ? '<button type="button" class="btn-soft" style="width:100%" id="btn-apply-school-bell">Áp dụng khung giờ tiết của ' + esc(picked.name) + '</button>'
              : '';
            const bBtn = wrap.querySelector('#btn-apply-school-bell');
            if (bBtn) {
              bBtn.addEventListener('click', function () {
                global.TempoStore.applyBellPreset(picked.bellPresetId);
                showToast('Đã áp dụng khung giờ tiết cho ' + picked.name);
              });
            }
          }
        });
      }

      const applySchoolBellBtn = body.querySelector('#btn-apply-school-bell');
      if (applySchoolBellBtn && matchedSchool && matchedSchool.bellPresetId) {
        applySchoolBellBtn.addEventListener('click', function () {
          global.TempoStore.applyBellPreset(matchedSchool.bellPresetId);
          showToast('Đã áp dụng khung giờ tiết cho ' + matchedSchool.name);
        });
      }

      const gotoFile = body.querySelector('#btn-goto-file-tab');
      if (gotoFile) {
        gotoFile.addEventListener('click', function () {
          subTab = 'file';
          renderModalContent(body);
        });
      }

      const gotoOcr = body.querySelector('#btn-goto-ocr-tab');
      if (gotoOcr) {
        gotoOcr.addEventListener('click', function () {
          subTab = 'ocr';
          renderModalContent(body);
        });
      }

      const openPortalBtn = body.querySelector('#btn-open-tlu-portal');
      if (openPortalBtn) {
        openPortalBtn.addEventListener('click', function () {
          if (typeof navigator !== 'undefined' && navigator.onLine === false) {
            showToast('Đang ngoại tuyến — cần mạng để mở cổng trường. Bạn vẫn có thể quét ảnh offline hoặc nạp tệp .ics/.csv.', true);
            return;
          }
          const url = body.querySelector('#imp-tlu-url').value.trim() || 'https://sinhvien1.tlu.edu.vn';
          try { global.TempoStore.setSchoolPortalUrl(url); } catch (err) {
            showToast(err.message, true);
            return;
          }
          closeModal();
          global.TempoNative.openTluPortal(url);
        });
      }

      // --- Tab: Quét ảnh TKB (OCR 2 lớp) ---
      body.querySelectorAll('[data-ocr-mode]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          ocrMode = btn.getAttribute('data-ocr-mode');
          renderModalContent(body);
        });
      });

      const saveByokBtn = body.querySelector('#btn-save-byok');
      if (saveByokBtn) {
        saveByokBtn.addEventListener('click', function () {
          const val = (body.querySelector('#imp-byok-key').value || '').trim();
          if (!val) {
            showToast('Hãy dán Gemini API Key trước khi lưu.', true);
            return;
          }
          global.TempoTimetableOcr.setByokKey(val);
          showToast('Đã lưu Gemini API Key cục bộ trên thiết bị.');
          renderModalContent(body);
        });
      }

      const clearByokBtn = body.querySelector('#btn-clear-byok');
      if (clearByokBtn) {
        clearByokBtn.addEventListener('click', function () {
          global.TempoTimetableOcr.clearByokKey();
          byokFetchedModels = [];
          byokModelsStatus = '';
          showToast('Đã xóa Gemini API Key khỏi thiết bị.');
          renderModalContent(body);
        });
      }

      const modelSelectEl = body.querySelector('#imp-byok-model-select');
      const modelInputEl = body.querySelector('#imp-byok-model');
      if (modelSelectEl) {
        modelSelectEl.addEventListener('change', function () {
          const picked = modelSelectEl.value;
          if (modelInputEl) modelInputEl.value = picked;
          try {
            const saved = global.TempoTimetableOcr.setByokModel(picked);
            showToast('Đã chuyển sang model ' + saved + '.');
            renderModalContent(body);
          } catch (err) {
            showToast(err.message, true);
          }
        });
      }

      const saveModelBtn = body.querySelector('#btn-save-byok-model');
      if (saveModelBtn) {
        saveModelBtn.addEventListener('click', function () {
          const rawVal = modelInputEl ? modelInputEl.value : '';
          try {
            const saved = global.TempoTimetableOcr.setByokModel(rawVal);
            showToast('Đã lưu model ' + saved + '.');
            renderModalContent(body);
          } catch (err) {
            showToast(err.message, true);
          }
        });
      }

      const fetchModelsBtn = body.querySelector('#btn-fetch-byok-models');
      if (fetchModelsBtn) {
        fetchModelsBtn.addEventListener('click', function () {
          const ocrMod = global.TempoTimetableOcr;
          if (!ocrMod || typeof ocrMod.fetchAvailableByokModels !== 'function') {
            showToast('Chưa hỗ trợ tải danh sách model.', true);
            return;
          }
          const keyEl = body.querySelector('#imp-byok-key');
          const typedKey = keyEl ? String(keyEl.value || '').trim() : '';
          if (typedKey) {
            ocrMod.setByokKey(typedKey);
          }
          byokModelsLoading = true;
          byokModelsStatus = 'Đang tải danh sách model từ Google Gemini...';
          renderModalContent(body);
          ocrMod.fetchAvailableByokModels().then(function (list) {
            byokFetchedModels = Array.isArray(list) ? list : [];
            byokModelsLoading = false;
            byokModelsStatus = byokFetchedModels.length
              ? ('Đã tải ' + byokFetchedModels.length + ' model hỗ trợ generateContent từ API Key.')
              : 'Không tìm thấy model phù hợp mới; giữ danh sách gợi ý.';
            showToast(byokModelsStatus);
            renderModalContent(body);
          }).catch(function (err) {
            byokModelsLoading = false;
            byokModelsStatus = (err && err.message) || 'Không tải được danh sách model.';
            showToast(byokModelsStatus, true);
            renderModalContent(body);
          });
        });
      }

      const pickOcrBtn = body.querySelector('#btn-pick-ocr-image');
      if (pickOcrBtn) {
        pickOcrBtn.addEventListener('click', function () {
          const inp = body.querySelector('#imp-ocr-file');
          if (!inp) return;
          inp.onchange = function (ev) {
            const f = ev.target.files && ev.target.files[0];
            if (!f) return;
            ocrFile = f;
            ocrLastRawText = '';
            ocrStatusText = 'Đã chọn: ' + f.name;
            const rd = new FileReader();
            rd.onload = function () {
              ocrPreviewUrl = String(rd.result || '');
              renderModalContent(body);
            };
            rd.readAsDataURL(f);
          };
          inp.click();
        });
      }

      const runOcrBtn = body.querySelector('#btn-run-ocr');
      if (runOcrBtn) {
        runOcrBtn.addEventListener('click', function () {
          if (!ocrFile && !ocrPreviewUrl) {
            showToast('Hãy chọn ảnh chụp màn hình thời khóa biểu trước.', true);
            return;
          }
          const ocrMod = global.TempoTimetableOcr;
          if (!ocrMod) {
            showToast('Module quét ảnh chưa sẵn sàng.', true);
            return;
          }
          ocrRunning = true;
          ocrLastRawText = '';
          const setStatus = function (msg) {
            ocrStatusText = msg;
            const el = body.querySelector('#imp-ocr-status');
            if (el) {
              el.hidden = false;
              el.textContent = msg;
            }
          };
          runOcrBtn.disabled = true;
          runOcrBtn.textContent = 'Đang quét ảnh...';
          const src = ocrFile || ocrPreviewUrl;
          const bells = global.TempoStore.getState().bellSchedule;
          const runner = ocrMode === 'byok'
            ? ocrMod.scanWithByok(src, bells, setStatus)
            : ocrMod.scanOffline(src, bells, setStatus);

          runner.then(function (result) {
            ocrRunning = false;
            if (result && result.courses && result.courses.length) {
              openPreviewCoursesModal(result.courses, openModal, closeModal, showToast);
            } else {
              ocrLastRawText = (result && result.rawText) || '';
              ocrStatusText = 'Chưa tách được dòng môn học tự động. Bạn có thể đưa văn bản sang tab Dán hoặc thử AI Vision (BYOK).';
              renderModalContent(body);
            }
          }).catch(function (err) {
            ocrRunning = false;
            ocrStatusText = err.message || 'Quét ảnh thất bại.';
            showToast(ocrStatusText, true);
            renderModalContent(body);
          });
        });
      }

      const ocrToPasteBtn = body.querySelector('#btn-ocr-to-paste');
      if (ocrToPasteBtn) {
        ocrToPasteBtn.addEventListener('click', function () {
          pendingPasteText = ocrLastRawText;
          subTab = 'file';
          renderModalContent(body);
        });
      }

      // --- Tab: Tệp / Dán ---
      const pickFileBtn = body.querySelector('#btn-pick-tt-file');
      if (pickFileBtn) {
        pickFileBtn.addEventListener('click', function () {
          const inp = document.getElementById('timetable-file-input');
          if (!inp) return;
          inp.setAttribute('accept', '.ics,.json,.csv,.tsv,.txt,text/calendar,application/json,text/csv');
          inp.onchange = function (ev) {
            const f = ev.target.files && ev.target.files[0];
            if (!f) return;
            const rd = new FileReader();
            rd.onload = function () {
              const ta = body.querySelector('#imp-raw-text');
              if (ta) ta.value = String(rd.result || '');
              pendingPasteText = String(rd.result || '');
            };
            rd.readAsText(f, 'utf-8');
            inp.value = '';
          };
          inp.click();
        });
      }

      const pasteSampleBtn = body.querySelector('#btn-paste-tlu-sample');
      if (pasteSampleBtn) {
        pasteSampleBtn.addEventListener('click', function () {
          const ta = body.querySelector('#imp-raw-text');
          const sample =
            'Mã môn,Tên môn,Thứ,Tiết,Phòng,Từ ngày,Đến ngày\n' +
            'ENG101,Tiếng Anh học phần mẫu,Thứ 3,Tiết 7-9,P.201-K1,' + defRange.startDate + ',' + defRange.endDate + '\n' +
            'IT202,Cấu trúc dữ liệu,T5,07:00-09:40,A2-301,' + defRange.startDate + ',' + defRange.endDate;
          if (ta) ta.value = sample;
          pendingPasteText = sample;
        });
      }

      const parseBtn = body.querySelector('#btn-parse-tt-raw');
      if (parseBtn) {
        parseBtn.addEventListener('click', function () {
          try {
            const raw = body.querySelector('#imp-raw-text').value;
            pendingPasteText = raw;
            const parsed = parseCoursesAny(raw, global.TempoStore.getState().bellSchedule);
            openPreviewCoursesModal(parsed, openModal, closeModal, showToast);
          } catch (err) {
            showToast(err.message, true);
          }
        });
      }

      // --- Tab: Môn học ---
      const addCourseBtn = body.querySelector('#btn-add-manual-course');
      if (addCourseBtn) {
        addCourseBtn.addEventListener('click', function () {
          const name = body.querySelector('#mc-name').value.trim();
          if (!name) {
            showToast('Vui lòng nhập tên môn học.', true);
            return;
          }
          global.TempoStore.addCourse({
            name: name,
            code: body.querySelector('#mc-code').value.trim(),
            room: body.querySelector('#mc-room').value.trim(),
            weekday: Number(body.querySelector('#mc-wd').value) || 1,
            startPeriod: Number(body.querySelector('#mc-sp').value) || 1,
            endPeriod: Number(body.querySelector('#mc-ep').value) || 1,
            startDate: body.querySelector('#mc-sd').value || defRange.startDate,
            endDate: body.querySelector('#mc-ed').value || defRange.endDate,
          });
          showToast('Đã thêm môn ' + name);
          renderModalContent(body);
        });
      }

      body.querySelectorAll('[data-del-course]').forEach(function (delBtn) {
        delBtn.addEventListener('click', function () {
          global.TempoStore.deleteCourse(delBtn.getAttribute('data-del-course'));
          renderModalContent(body);
        });
      });

      // --- Tab: Giờ Tiết & Ca ---
      const shiftToggle = body.querySelector('#imp-enable-shift-work');
      if (shiftToggle) {
        shiftToggle.addEventListener('change', function () {
          global.TempoStore.setEnableShiftWork(shiftToggle.checked);
          showToast(shiftToggle.checked ? 'Đã bật chế độ đi làm theo ca.' : 'Đã tắt chế độ đi làm theo ca.');
          renderModalContent(body);
        });
      }

      const applyBellPresetBtn = body.querySelector('#btn-apply-bell-preset');
      if (applyBellPresetBtn) {
        applyBellPresetBtn.addEventListener('click', function () {
          const pid = body.querySelector('#imp-bell-preset').value;
          try {
            global.TempoStore.applyBellPreset(pid);
            showToast('Đã áp dụng bộ khung giờ tiết.');
            renderModalContent(body);
          } catch (err) {
            showToast(err.message, true);
          }
        });
      }

      const resetBellsBtn = body.querySelector('#btn-reset-bells');
      if (resetBellsBtn) {
        resetBellsBtn.addEventListener('click', function () {
          global.TempoStore.resetBellSchedule();
          showToast('Đã khôi phục giờ Tiết mặc định (Tiết 1 từ 07:00).');
          renderModalContent(body);
        });
      }

      const saveBellsBtn = body.querySelector('#btn-save-bells');
      if (saveBellsBtn) {
        saveBellsBtn.addEventListener('click', function () {
          const updated = state.bellSchedule.map(function (b) {
            const sIn = body.querySelector('[data-bell-start="' + b.period + '"]');
            const eIn = body.querySelector('[data-bell-end="' + b.period + '"]');
            return {
              period: b.period,
              startMin: sIn ? parseHm(sIn.value, b.startMin) : b.startMin,
              endMin: eIn ? parseHm(eIn.value, b.endMin) : b.endMin,
            };
          });
          global.TempoStore.updateBellSchedule(updated);
          showToast('Đã lưu bảng giờ Tiết học.');
        });
      }

      const toggleAddShiftBtn = body.querySelector('#btn-toggle-add-shift');
      if (toggleAddShiftBtn) {
        toggleAddShiftBtn.addEventListener('click', function () {
          addShiftOpen = !addShiftOpen;
          renderModalContent(body);
        });
      }

      const createShiftBtn = body.querySelector('#btn-create-shift');
      if (createShiftBtn) {
        createShiftBtn.addEventListener('click', function () {
          const code = body.querySelector('#ns-code').value.trim();
          const mode = body.querySelector('#ns-mode').value;
          const range = parseShiftRangeMinutes(
            body.querySelector('#ns-start').value,
            body.querySelector('#ns-end').value,
            480,
            720
          );
          const amount = Math.max(0, Math.round(Number(body.querySelector('#ns-amount').value) || 0));
          try {
            global.TempoStore.addShiftRate({
              code: code,
              startMin: range.startMin,
              endMin: range.endMin,
              payMode: mode,
              pay: mode === 'fixed' ? amount : 0,
              hourlyRate: mode === 'hourly' ? amount : 0,
            });
            addShiftOpen = false;
            showToast('Đã thêm ca làm ' + code.toUpperCase());
            renderModalContent(body);
          } catch (err) {
            showToast(err.message, true);
          }
        });
      }

      body.querySelectorAll('[data-save-shift]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          const code = btn.getAttribute('data-save-shift');
          const sVal = body.querySelector('[data-sr-start="' + code + '"]').value;
          const eVal = body.querySelector('[data-sr-end="' + code + '"]').value;
          const mode = body.querySelector('[data-sr-mode="' + code + '"]').value;
          const amount = Math.max(0, Math.round(Number(body.querySelector('[data-sr-amount="' + code + '"]').value) || 0));
          const range = parseShiftRangeMinutes(sVal, eVal, 480, 720);
          try {
            global.TempoStore.updateShiftRate(code, {
              startMin: range.startMin,
              endMin: range.endMin,
              payMode: mode,
              pay: mode === 'fixed' ? amount : 0,
              hourlyRate: mode === 'hourly' ? amount : 0,
            });
            showToast('Đã cập nhật ca ' + code);
            renderModalContent(body);
          } catch (err) {
            showToast(err.message, true);
          }
        });
      });

      body.querySelectorAll('[data-del-shift]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          const code = btn.getAttribute('data-del-shift');
          try {
            global.TempoStore.deleteShiftRate(code);
            showToast('Đã xóa ca ' + code);
            renderModalContent(body);
          } catch (err) {
            showToast(err.message, true);
          }
        });
      });

      const templateDays = Array.from(body.querySelectorAll('[data-tpl-day]'));
      function readTemplate() {
        return templateDays.map(function (select) { return select.value || null; });
      }
      function refreshTemplateTotal() {
        const total = global.TempoStore.weeklyTemplatePay(state, readTemplate());
        const totEl = body.querySelector('#tpl-weekly-total');
        if (totEl) totEl.textContent = global.TempoWalletUI.fmtMoney(total);
      }
      const saveTemplate = body.querySelector('#btn-save-template');
      if (saveTemplate) {
        templateDays.forEach(function (select) {
          select.addEventListener('change', refreshTemplateTotal);
        });
        saveTemplate.addEventListener('click', function () {
          global.TempoStore.setWeeklyShiftTemplate(readTemplate());
          showToast('Đã lưu lịch mẫu ca chuẩn.');
        });
      }
    }

    openModal('Nhập lịch học & Cài đặt khung giờ', '', renderModalContent);
  }

  global.TempoImporterUI = {
    openImporterModal: openImporterModal,
    openPreviewCoursesModal: openPreviewCoursesModal,
    parseCoursesAny: parseCoursesAny,
  };
})(typeof window !== 'undefined' ? window : globalThis);
