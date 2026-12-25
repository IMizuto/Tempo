(function (global) {
  'use strict';

  // Isolated BYOK key storage — intentionally NEVER placed inside tempo_state_v1 or JSON backups.
  const BYOK_KEY_STORAGE = 'tempo_byok_gemini_key';
  const BYOK_MODEL_STORAGE = 'tempo_byok_gemini_model';
  const DEFAULT_BYOK_MODEL = 'gemini-3.8-flash';
  const RECOMMENDED_BYOK_MODELS = ['gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-3.6-flash', 'gemini-3.5-flash'];
  const LEGACY_BYOK_MODEL_RE = /^gemini-(?:1\.|2\.0|2\.5)/i;
  const BYOK_MODEL_VALID_RE = /^[a-zA-Z0-9._-]{2,80}$/;
  const BYOK_MODEL_EXCLUDE_RE = /(embedding|embed|imagen|veo|lyria|tts|aqa|bison|gecko|learnlm|robotics|audio-only)/i;
  const TESSERACT_CDN_URL = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
  const TESSERACT_CDN_SRI = 'sha384-GJqSu7vueQ9qN0E9yLPb3Wtpd7OrgK8KmYzC8T1IysG1bcvxvIO4qtYR/D3A991F';

  let tesseractLoadPromise = null;

  function safeGetStorage(key) {
    try {
      if (typeof localStorage !== 'undefined') return localStorage.getItem(key) || '';
    } catch (_) {}
    return '';
  }

  function safeSetStorage(key, val) {
    try {
      if (typeof localStorage !== 'undefined') {
        if (val) localStorage.setItem(key, String(val));
        else localStorage.removeItem(key);
      }
    } catch (_) {}
  }

  function getByokKey() {
    return safeGetStorage(BYOK_KEY_STORAGE).trim();
  }

  function setByokKey(key) {
    safeSetStorage(BYOK_KEY_STORAGE, String(key || '').trim());
  }

  function clearByokKey() {
    safeSetStorage(BYOK_KEY_STORAGE, '');
  }

  function hasByokKey() {
    return getByokKey().length > 0;
  }

  function sanitizeByokModel(raw) {
    const cleaned = String(raw || '').trim().replace(/^models\//i, '').trim();
    if (!cleaned || !BYOK_MODEL_VALID_RE.test(cleaned)) return '';
    return cleaned;
  }

  function getByokModel() {
    const raw = safeGetStorage(BYOK_MODEL_STORAGE).trim();
    const cleaned = sanitizeByokModel(raw);
    if (!cleaned || LEGACY_BYOK_MODEL_RE.test(cleaned)) {
      if (raw !== DEFAULT_BYOK_MODEL) {
        safeSetStorage(BYOK_MODEL_STORAGE, DEFAULT_BYOK_MODEL);
      }
      return DEFAULT_BYOK_MODEL;
    }
    if (cleaned !== raw) {
      safeSetStorage(BYOK_MODEL_STORAGE, cleaned);
    }
    return cleaned;
  }

  function setByokModel(model) {
    const raw = String(model || '').trim();
    if (!raw) {
      safeSetStorage(BYOK_MODEL_STORAGE, DEFAULT_BYOK_MODEL);
      return DEFAULT_BYOK_MODEL;
    }
    const cleaned = sanitizeByokModel(raw);
    if (!cleaned) {
      throw new Error('Tên model Gemini không hợp lệ (chỉ gồm chữ, số, dấu chấm, gạch ngang).');
    }
    safeSetStorage(BYOK_MODEL_STORAGE, cleaned);
    return cleaned;
  }

  async function fetchAvailableByokModels(customFetch) {
    const key = getByokKey();
    if (!key) {
      throw new Error('Chưa nhập Gemini API Key. Hãy lưu key trước khi tải danh sách model.');
    }
    const fetchFn = customFetch || global.fetch;
    if (typeof fetchFn !== 'function') {
      throw new Error('Trình duyệt không hỗ trợ fetch.');
    }
    const resp = await fetchFn('https://generativelanguage.googleapis.com/v1beta/models?pageSize=100', {
      method: 'GET',
      headers: { 'x-goog-api-key': key },
    });
    if (!resp.ok) {
      let msg = 'Không tải được danh sách model (HTTP ' + resp.status + ')';
      try {
        const errBody = await resp.json();
        if (errBody && errBody.error && errBody.error.message) msg += ': ' + errBody.error.message;
      } catch (_) {}
      throw new Error(msg);
    }
    const json = await resp.json();
    const rawList = json && Array.isArray(json.models) ? json.models : [];
    const seen = new Set();
    const models = [];
    for (let i = 0; i < rawList.length; i += 1) {
      const m = rawList[i];
      if (!m || typeof m !== 'object') continue;
      const methods = Array.isArray(m.supportedGenerationMethods) ? m.supportedGenerationMethods : [];
      if (methods.length > 0 && methods.indexOf('generateContent') < 0) continue;
      const id = sanitizeByokModel(m.name);
      if (!id || seen.has(id)) continue;
      if (BYOK_MODEL_EXCLUDE_RE.test(id) || LEGACY_BYOK_MODEL_RE.test(id)) continue;
      seen.add(id);
      models.push({
        id: id,
        displayName: String(m.displayName || id).trim() || id,
      });
    }
    models.sort(function (a, b) {
      const ra = RECOMMENDED_BYOK_MODELS.indexOf(a.id);
      const rb = RECOMMENDED_BYOK_MODELS.indexOf(b.id);
      if (ra >= 0 || rb >= 0) {
        if (ra < 0) return 1;
        if (rb < 0) return -1;
        return ra - rb;
      }
      const a3 = /^gemini-3\./i.test(a.id);
      const b3 = /^gemini-3\./i.test(b.id);
      if (a3 !== b3) return a3 ? -1 : 1;
      if (a3 && b3) {
        const aFlash = /flash/i.test(a.id);
        const bFlash = /flash/i.test(b.id);
        if (aFlash !== bFlash) return aFlash ? -1 : 1;
        return b.id.localeCompare(a.id);
      }
      return a.id.localeCompare(b.id);
    });
    return models;
  }

  function parseHmToMinutes(hm) {
    const m = String(hm || '').trim().match(/^(\d{1,2}):(\d{2})$/);
    if (!m) return null;
    const h = Number(m[1]);
    const mm = Number(m[2]);
    if (h < 0 || h > 23 || mm < 0 || mm > 59) return null;
    return h * 60 + mm;
  }

  function findPeriodByMin(bells, mins, isEnd) {
    if (global.TempoTluExtractor && typeof global.TempoTluExtractor.findPeriodByMinutes === 'function') {
      return global.TempoTluExtractor.findPeriodByMinutes(bells, mins, isEnd);
    }
    return mins < 720
      ? Math.min(6, Math.max(1, Math.round((mins - 420) / 55) + 1))
      : Math.min(15, Math.max(7, Math.round((mins - 775) / 55) + 7));
  }

  function normalizeExtractedCourses(list, bells, opts) {
    const o = opts || {};
    const defRange = (global.TempoTluExtractor && global.TempoTluExtractor.defaultDateRange)
      ? global.TempoTluExtractor.defaultDateRange(o.today)
      : { startDate: o.startDate || '', endDate: o.endDate || '' };
    const arr = Array.isArray(list) ? list : [];
    const out = [];

    for (let i = 0; i < arr.length; i += 1) {
      const item = arr[i];
      if (!item || typeof item !== 'object') continue;
      const name = String(item.name || item.subjectName || item.title || '').trim();
      if (!name) continue;

      let wd = Number(item.weekday);
      if (!Number.isFinite(wd) || wd < 1 || wd > 7) {
        if (global.TempoTluExtractor && typeof global.TempoTluExtractor.parseWeekdayToken === 'function') {
          const parsedWd = global.TempoTluExtractor.parseWeekdayToken(item.weekday || item.day || '');
          if (parsedWd != null) wd = parsedWd;
        }
      }
      if (!Number.isFinite(wd) || wd < 1 || wd > 7) continue;

      let sp = Number(item.startPeriod);
      let ep = Number(item.endPeriod);
      if ((!Number.isFinite(sp) || sp < 1) && item.startTime) {
        const sm = parseHmToMinutes(item.startTime);
        if (sm != null) sp = findPeriodByMin(bells, sm, false);
      }
      if ((!Number.isFinite(ep) || ep < 1) && item.endTime) {
        const em = parseHmToMinutes(item.endTime);
        if (em != null) ep = findPeriodByMin(bells, em, true);
      }
      sp = Math.min(15, Math.max(1, Math.round(sp || 1)));
      ep = Math.min(15, Math.max(sp, Math.round(ep || sp)));

      out.push({
        id: String(item.id || ('ocr-' + (i + 1))),
        name: name.slice(0, 90),
        code: String(item.code || '').trim().toUpperCase(),
        weekday: Math.round(wd),
        startPeriod: sp,
        endPeriod: ep,
        room: String(item.room || '').trim(),
        startDate: String(item.startDate || o.startDate || defRange.startDate || '').trim(),
        endDate: String(item.endDate || o.endDate || defRange.endDate || '').trim(),
      });
    }
    return out;
  }

  function readFileAsDataUrl(fileOrDataUrl) {
    if (typeof fileOrDataUrl === 'string') return Promise.resolve(fileOrDataUrl);
    return new Promise(function (resolve, reject) {
      const rd = new FileReader();
      rd.onload = function () { resolve(String(rd.result || '')); };
      rd.onerror = function () { reject(new Error('Không đọc được tệp ảnh.')); };
      rd.readAsDataURL(fileOrDataUrl);
    });
  }

  function resizeImageToDataUrl(fileOrDataUrl, maxSide, quality) {
    const cap = Number(maxSide) || 1280;
    const q = Number(quality) || 0.82;
    return readFileAsDataUrl(fileOrDataUrl).then(function (rawUrl) {
      if (typeof document === 'undefined' || typeof Image === 'undefined') {
        return rawUrl;
      }
      return new Promise(function (resolve) {
        const img = new Image();
        img.onload = function () {
          try {
            const w = img.naturalWidth || img.width || 1;
            const h = img.naturalHeight || img.height || 1;
            const scale = Math.min(1, cap / Math.max(w, h));
            const tw = Math.max(1, Math.round(w * scale));
            const th = Math.max(1, Math.round(h * scale));
            const canvas = document.createElement('canvas');
            canvas.width = tw;
            canvas.height = th;
            const ctx = canvas.getContext('2d');
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, tw, th);
            ctx.drawImage(img, 0, 0, tw, th);
            resolve(canvas.toDataURL('image/jpeg', q));
          } catch (_) {
            resolve(rawUrl);
          }
        };
        img.onerror = function () { resolve(rawUrl); };
        img.src = rawUrl;
      });
    });
  }

  function ensureTesseractLoaded() {
    if (global.Tesseract && typeof global.Tesseract.recognize === 'function') {
      return Promise.resolve(global.Tesseract);
    }
    if (typeof document === 'undefined') {
      return Promise.reject(new Error('OCR Web chỉ hỗ trợ trên trình duyệt.'));
    }
    if (tesseractLoadPromise) return tesseractLoadPromise;
    tesseractLoadPromise = new Promise(function (resolve, reject) {
      const script = document.createElement('script');
      script.src = TESSERACT_CDN_URL;
      script.crossOrigin = 'anonymous';
      script.integrity = TESSERACT_CDN_SRI;
      script.async = true;
      script.onload = function () {
        if (global.Tesseract && typeof global.Tesseract.recognize === 'function') {
          resolve(global.Tesseract);
        } else {
          tesseractLoadPromise = null;
          reject(new Error('Không khởi tạo được Tesseract.js.'));
        }
      };
      script.onerror = function () {
        tesseractLoadPromise = null;
        reject(new Error('Không tải được bộ OCR Offline (cần mạng cho lần tải đầu tiên, hoặc dùng bản Android APK có sẵn ML Kit).'));
      };
      document.head.appendChild(script);
    });
    return tesseractLoadPromise;
  }

  function runNativeAndroidOcr(dataUrl, onProgress) {
    return new Promise(function (resolve, reject) {
      let settled = false;
      const timer = setTimeout(function () {
        if (settled) return;
        settled = true;
        global.removeEventListener('tempo-ocr-result', handler);
        reject(new Error('Quá thời gian chờ ML Kit OCR trên thiết bị.'));
      }, 25000);

      function handler(ev) {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        global.removeEventListener('tempo-ocr-result', handler);
        const d = (ev && ev.detail) || {};
        if (!d.ok) {
          reject(new Error(d.error || 'ML Kit OCR không đọc được ảnh.'));
          return;
        }
        resolve({
          lines: Array.isArray(d.lines) ? d.lines : [],
          rawText: String(d.rawText || ''),
        });
      }

      if (typeof onProgress === 'function') onProgress('Đang đọc chữ bằng ML Kit offline...');
      global.addEventListener('tempo-ocr-result', handler);
      try {
        global.TempoNative.ocrTimetableImage(dataUrl);
      } catch (err) {
        settled = true;
        clearTimeout(timer);
        global.removeEventListener('tempo-ocr-result', handler);
        reject(err);
      }
    });
  }

  async function scanOffline(fileOrDataUrl, bells, onProgress) {
    const progress = typeof onProgress === 'function' ? onProgress : function () {};
    progress('Đang chuẩn bị ảnh...');
    const dataUrl = await resizeImageToDataUrl(fileOrDataUrl, 1600, 0.88);
    const opts = {
      bells: bells,
      today: global.TempoStore ? global.TempoStore.getState().today : undefined,
    };

    if (global.TempoNative && typeof global.TempoNative.ocrTimetableImage === 'function') {
      const nativeRes = await runNativeAndroidOcr(dataUrl, progress);
      const input = nativeRes.lines.length ? nativeRes.lines : nativeRes.rawText;
      const courses = global.TempoTluExtractor.extractFromOcrLines(input, bells, opts);
      return {
        courses: normalizeExtractedCourses(courses, bells, opts),
        rawText: nativeRes.rawText || nativeRes.lines.map(function (l) { return l.text || ''; }).join('\n'),
        engine: 'mlkit-android',
      };
    }

    progress('Đang tải bộ OCR Tiếng Việt (chỉ lần đầu)...');
    const Tesseract = await ensureTesseractLoaded();
    const res = await Tesseract.recognize(dataUrl, 'vie+eng', {
      logger: function (m) {
        if (m && m.status && typeof m.progress === 'number') {
          const pct = Math.round(m.progress * 100);
          progress('Đang nhận diện (' + pct + '%)...');
        }
      },
    });
    const data = (res && res.data) || {};
    const boxes = Array.isArray(data.lines)
      ? data.lines.map(function (l) {
        const bb = l.bbox || {};
        return {
          text: l.text || '',
          x: Number(bb.x0) || 0,
          y: Number(bb.y0) || 0,
          w: Math.max(0, (Number(bb.x1) || 0) - (Number(bb.x0) || 0)),
          h: Math.max(0, (Number(bb.y1) || 0) - (Number(bb.y0) || 0)),
        };
      }).filter(function (b) { return b.text.trim().length > 0; })
      : [];
    const rawText = String(data.text || '');
    const extracted = global.TempoTluExtractor.extractFromOcrLines(boxes.length ? boxes : rawText, bells, opts);
    return {
      courses: normalizeExtractedCourses(extracted, bells, opts),
      rawText: rawText,
      engine: 'tesseract-web',
    };
  }

  function extractJsonPayload(text) {
    const raw = String(text || '').trim();
    const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
    const body = fenced ? fenced[1].trim() : raw;
    try {
      return JSON.parse(body);
    } catch (_) {
      const start = body.indexOf('{');
      const end = body.lastIndexOf('}');
      if (start >= 0 && end > start) {
        return JSON.parse(body.slice(start, end + 1));
      }
      const aStart = body.indexOf('[');
      const aEnd = body.lastIndexOf(']');
      if (aStart >= 0 && aEnd > aStart) {
        return JSON.parse(body.slice(aStart, aEnd + 1));
      }
      throw new Error('Phản hồi AI không phải JSON hợp lệ.');
    }
  }

  async function scanWithByok(fileOrDataUrl, bells, onProgress, customFetch) {
    const key = getByokKey();
    if (!key) {
      throw new Error('Chưa nhập Gemini API Key. Hãy lưu key cá nhân của bạn hoặc chọn chế độ Offline.');
    }
    const progress = typeof onProgress === 'function' ? onProgress : function () {};
    progress('Đang nén ảnh cục bộ...');
    const dataUrl = await resizeImageToDataUrl(fileOrDataUrl, 1280, 0.82);
    const parts = String(dataUrl || '').match(/^data:([^;]+);base64,(.+)$/);
    if (!parts) {
      throw new Error('Định dạng ảnh base64 không hợp lệ.');
    }
    const mimeType = parts[1];
    const base64Data = parts[2];
    const model = getByokModel();
    const endpoint = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent';
    const prompt = [
      'Hãy đọc ảnh thời khóa biểu này và trả về DUY NHẤT JSON hợp lệ theo mẫu:',
      '{"courses":[{"name":"Tên môn","code":"MÃ MÔN nếu có","weekday":1,"startPeriod":1,"endPeriod":3,"startTime":"07:00","endTime":"09:40","room":"Phòng nếu có","startDate":"","endDate":""}]}',
      'Quy ước: weekday 1 = Thứ 2, 2 = Thứ 3, 3 = Thứ 4, 4 = Thứ 5, 5 = Thứ 6, 6 = Thứ 7, 7 = Chủ nhật.',
      'Nếu ảnh chỉ có giờ (không ghi số tiết), để startPeriod/endPeriod = 0 và điền startTime/endTime dạng HH:mm.',
      'Nếu ảnh chỉ ghi số tiết, điền startPeriod/endPeriod (1..15). Không thêm bất kỳ chữ giải thích nào ngoài JSON.',
    ].join('\n');

    progress('Đang gửi ảnh trực tiếp tới Gemini Vision...');
    const fetchFn = customFetch || global.fetch;
    if (typeof fetchFn !== 'function') {
      throw new Error('Trình duyệt không hỗ trợ fetch.');
    }
    const resp = await fetchFn(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': key,
      },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: prompt },
              { inline_data: { mime_type: mimeType, data: base64Data } },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: 'application/json',
        },
      }),
    });

    if (!resp.ok) {
      let msg = 'Gemini API lỗi HTTP ' + resp.status;
      try {
        const errBody = await resp.json();
        if (errBody && errBody.error && errBody.error.message) msg += ': ' + errBody.error.message;
      } catch (_) {}
      if (resp.status === 404 || /not found|deprecated|no longer/i.test(msg)) {
        msg += ' — Model "' + model + '" không khả dụng. Hãy chọn model khác hoặc bấm "Tải DS model" trong mục AI Vision (BYOK).';
      }
      throw new Error(msg);
    }

    const json = await resp.json();
    const candidateText = json &&
      json.candidates &&
      json.candidates[0] &&
      json.candidates[0].content &&
      json.candidates[0].content.parts &&
      json.candidates[0].content.parts[0]
      ? String(json.candidates[0].content.parts[0].text || '')
      : '';

    const parsed = extractJsonPayload(candidateText);
    const list = Array.isArray(parsed) ? parsed : (parsed && Array.isArray(parsed.courses) ? parsed.courses : []);
    const opts = {
      bells: bells,
      today: global.TempoStore ? global.TempoStore.getState().today : undefined,
    };
    return {
      courses: normalizeExtractedCourses(list, bells, opts),
      rawText: candidateText,
      engine: 'gemini-byok',
    };
  }

  global.TempoTimetableOcr = {
    BYOK_KEY_STORAGE: BYOK_KEY_STORAGE,
    BYOK_MODEL_STORAGE: BYOK_MODEL_STORAGE,
    DEFAULT_BYOK_MODEL: DEFAULT_BYOK_MODEL,
    RECOMMENDED_BYOK_MODELS: RECOMMENDED_BYOK_MODELS,
    getByokKey: getByokKey,
    setByokKey: setByokKey,
    clearByokKey: clearByokKey,
    hasByokKey: hasByokKey,
    getByokModel: getByokModel,
    setByokModel: setByokModel,
    fetchAvailableByokModels: fetchAvailableByokModels,
    normalizeExtractedCourses: normalizeExtractedCourses,
    scanOffline: scanOffline,
    scanWithByok: scanWithByok,
  };
})(typeof window !== 'undefined' ? window : globalThis);
