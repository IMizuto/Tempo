(function (global) {
  'use strict';

  const SYNC_STORAGE_KEY = 'tempo_family_sync_v1';
  const DEFAULT_SYNC_ENDPOINT = 'https://tempo-family-sync.hoangtheanh398.workers.dev';
  const CHANNEL_ID_RE = /^[a-f0-9]{32}$/;
  const TOKEN_HEX_RE = /^[a-f0-9]{64}$/;
  const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;
  const AUTO_SYNC_DEBOUNCE_MS = 1800;

  let memoryConfig = null;
  let autoSyncTimer = null;
  let inFlightPromise = null;
  const statusListeners = new Set();
  const runtimeStatus = { syncing: false, lastError: '' };

  function defaultConfig() {
    return {
      enabled: false,
      autoSync: true,
      endpoint: DEFAULT_SYNC_ENDPOINT,
      channelId: '',
      writeToken: '',
      readToken: '',
      lastVersion: 0,
      lastSyncedAt: '',
      lastSyncedHash: '',
      lastError: '',
      pendingSync: false,
    };
  }

  function normalizeEndpoint(raw) {
    const text = String(raw || '').trim().replace(/\/+$/, '');
    if (!text) return DEFAULT_SYNC_ENDPOINT;
    let u;
    try {
      u = new URL(text);
    } catch (_) {
      throw new Error('Địa chỉ máy chủ đồng bộ không hợp lệ.');
    }
    const isLocal = u.hostname === '127.0.0.1' || u.hostname === 'localhost';
    if (u.protocol !== 'https:' && !(u.protocol === 'http:' && isLocal)) {
      throw new Error('Máy chủ đồng bộ bắt buộc dùng HTTPS.');
    }
    if (u.username || u.password || u.search || u.hash) {
      throw new Error('Địa chỉ máy chủ đồng bộ không được chứa tham số hoặc thông tin đăng nhập.');
    }
    return (u.origin + u.pathname).replace(/\/+$/, '');
  }

  function readStorageRaw() {
    try {
      if (typeof localStorage !== 'undefined' && localStorage) {
        return localStorage.getItem(SYNC_STORAGE_KEY);
      }
    } catch (_) {}
    return memoryConfig;
  }

  function writeStorageRaw(val) {
    memoryConfig = val;
    try {
      if (typeof localStorage !== 'undefined' && localStorage) {
        if (val === null) localStorage.removeItem(SYNC_STORAGE_KEY);
        else localStorage.setItem(SYNC_STORAGE_KEY, val);
      }
    } catch (_) {}
  }

  function getConfig() {
    const raw = readStorageRaw();
    const base = defaultConfig();
    if (!raw) return base;
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return base;
      let endpoint = DEFAULT_SYNC_ENDPOINT;
      try { endpoint = normalizeEndpoint(parsed.endpoint || DEFAULT_SYNC_ENDPOINT); } catch (_) {}
      return {
        enabled: Boolean(parsed.enabled),
        autoSync: parsed.autoSync !== false,
        endpoint: endpoint,
        channelId: CHANNEL_ID_RE.test(String(parsed.channelId || '')) ? String(parsed.channelId).toLowerCase() : '',
        writeToken: TOKEN_HEX_RE.test(String(parsed.writeToken || '')) ? String(parsed.writeToken).toLowerCase() : '',
        readToken: TOKEN_HEX_RE.test(String(parsed.readToken || '')) ? String(parsed.readToken).toLowerCase() : '',
        lastVersion: Math.max(0, Math.round(Number(parsed.lastVersion) || 0)),
        lastSyncedAt: typeof parsed.lastSyncedAt === 'string' ? parsed.lastSyncedAt : '',
        lastSyncedHash: typeof parsed.lastSyncedHash === 'string' ? parsed.lastSyncedHash : '',
        lastError: typeof parsed.lastError === 'string' ? parsed.lastError : '',
        pendingSync: Boolean(parsed.pendingSync),
      };
    } catch (_) {
      return base;
    }
  }

  function emitStatus() {
    const snap = getStatus();
    statusListeners.forEach(function (fn) {
      try { fn(snap); } catch (_) {}
    });
  }

  function saveConfig(partial) {
    const next = Object.assign({}, getConfig(), partial || {});
    writeStorageRaw(JSON.stringify(next));
    emitStatus();
    return next;
  }

  function clearConfig() {
    if (autoSyncTimer) {
      clearTimeout(autoSyncTimer);
      autoSyncTimer = null;
    }
    runtimeStatus.syncing = false;
    runtimeStatus.lastError = '';
    writeStorageRaw(null);
    emitStatus();
  }

  function getStatus() {
    const cfg = getConfig();
    return {
      enabled: cfg.enabled,
      autoSync: cfg.autoSync,
      endpoint: cfg.endpoint,
      lastVersion: cfg.lastVersion,
      lastSyncedAt: cfg.lastSyncedAt,
      pendingSync: cfg.pendingSync,
      syncing: runtimeStatus.syncing,
      lastError: runtimeStatus.lastError || cfg.lastError || '',
    };
  }

  function subscribeStatus(fn) {
    if (typeof fn !== 'function') return function () {};
    statusListeners.add(fn);
    return function () { statusListeners.delete(fn); };
  }

  function generateRandomHex(byteLen) {
    const len = Math.max(8, Math.round(Number(byteLen) || 32));
    const c = (typeof global !== 'undefined' && global.crypto) || (typeof crypto !== 'undefined' ? crypto : null);
    if (!c || typeof c.getRandomValues !== 'function') {
      throw new Error('Thiết bị không hỗ trợ sinh mã bảo mật ngẫu nhiên (CSPRNG).');
    }
    const buf = new Uint8Array(len);
    c.getRandomValues(buf);
    let out = '';
    for (let i = 0; i < buf.length; i += 1) {
      out += buf[i].toString(16).padStart(2, '0');
    }
    return out;
  }

  function cleanDateList(arr) {
    if (!Array.isArray(arr)) return [];
    const set = new Set();
    arr.forEach(function (d) {
      const s = String(d || '').trim();
      if (YMD_RE.test(s)) set.add(s);
    });
    return Array.from(set).sort();
  }

  function cleanNotesMap(obj) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return {};
    const out = {};
    Object.keys(obj).sort().forEach(function (k) {
      if (!YMD_RE.test(k)) return;
      const v = String(obj[k] || '').trim().slice(0, 200);
      if (v) out[k] = v;
    });
    return out;
  }

  function buildFamilySchedulePayload(state) {
    const st = state && typeof state === 'object' ? state : {};
    const bellSchedule = (Array.isArray(st.bellSchedule) ? st.bellSchedule : [])
      .slice(0, 20)
      .map(function (b) {
        return {
          period: Math.round(Number(b.period) || 0),
          startMin: Math.round(Number(b.startMin) || 0),
          endMin: Math.round(Number(b.endMin) || 0),
        };
      })
      .filter(function (b) {
        return b.period >= 1 && b.period <= 20 && b.endMin > b.startMin && b.endMin <= 1440;
      });

    const courses = (Array.isArray(st.courses) ? st.courses : [])
      .filter(function (c) { return c && !c.hideFromFamily && YMD_RE.test(String(c.startDate || '')) && YMD_RE.test(String(c.endDate || '')); })
      .slice(0, 120)
      .map(function (c) {
        return {
          id: String(c.id || '').trim().slice(0, 64),
          name: String(c.name || '').trim().slice(0, 120),
          code: String(c.code || '').trim().slice(0, 40),
          weekday: Math.min(7, Math.max(1, Math.round(Number(c.weekday) || 1))),
          startPeriod: Math.min(15, Math.max(1, Math.round(Number(c.startPeriod) || 1))),
          endPeriod: Math.min(15, Math.max(1, Math.round(Number(c.endPeriod) || 1))),
          room: String(c.room || '').trim().slice(0, 80),
          startDate: String(c.startDate).trim(),
          endDate: String(c.endDate).trim(),
          excludedDates: cleanDateList(c.excludedDates),
          sessionNotes: cleanNotesMap(c.sessionNotes),
        };
      })
      .filter(function (c) { return Boolean(c.name) && c.endDate >= c.startDate; });

    const customEvents = (Array.isArray(st.customEvents) ? st.customEvents : [])
      .filter(function (ev) { return ev && !ev.hideFromFamily && YMD_RE.test(String(ev.date || '')); })
      .slice(0, 200)
      .map(function (ev) {
        const allDay = Boolean(ev.allDay);
        const startMin = allDay ? 0 : Math.min(1439, Math.max(0, Math.round(Number(ev.startMin) || 0)));
        const endMin = allDay ? 0 : Math.min(1440, Math.max(startMin, Math.round(Number(ev.endMin) || startMin + 60)));
        const rawEnd = ev.endDate ? String(ev.endDate).trim() : '';
        const endDate = YMD_RE.test(rawEnd) && rawEnd >= String(ev.date).trim() ? rawEnd : null;
        const wds = Array.isArray(ev.weekdays)
          ? Array.from(new Set(ev.weekdays.map(function (w) { return Math.round(Number(w)); }).filter(function (w) { return w >= 1 && w <= 7; }))).sort(function (a, b) { return a - b; })
          : [];
        return {
          id: String(ev.id || '').trim().slice(0, 64),
          title: String(ev.title || '').trim().slice(0, 120),
          category: String(ev.category || 'personal').trim().slice(0, 32),
          date: String(ev.date).trim(),
          endDate: endDate,
          repeat: (ev.repeat === 'weekly' || ev.repeat === 'monthly') ? ev.repeat : 'none',
          weekdays: wds,
          allDay: allDay,
          startMin: startMin,
          endMin: endMin,
          location: String(ev.location || '').trim().slice(0, 120),
          note: String(ev.note || '').trim().slice(0, 200),
          excludedDates: cleanDateList(ev.excludedDates),
          sessionNotes: cleanNotesMap(ev.sessionNotes),
        };
      })
      .filter(function (ev) { return Boolean(ev.title); });

    return {
      schemaVersion: 1,
      timezone: 'Asia/Ho_Chi_Minh',
      updatedAt: new Date().toISOString(),
      bellSchedule: bellSchedule,
      courses: courses,
      customEvents: customEvents,
    };
  }

  function computePayloadFingerprint(payload) {
    const p = payload && typeof payload === 'object' ? payload : {};
    return JSON.stringify({
      schemaVersion: p.schemaVersion || 1,
      timezone: p.timezone || 'Asia/Ho_Chi_Minh',
      bellSchedule: p.bellSchedule || [],
      courses: p.courses || [],
      customEvents: p.customEvents || [],
    });
  }

  function getShareSummary(state) {
    const courses = Array.isArray(state && state.courses) ? state.courses : [];
    const events = Array.isArray(state && state.customEvents) ? state.customEvents : [];
    let hiddenCourses = 0;
    let hiddenEvents = 0;
    courses.forEach(function (c) { if (c && c.hideFromFamily) hiddenCourses += 1; });
    events.forEach(function (e) { if (e && e.hideFromFamily) hiddenEvents += 1; });
    return {
      sharedCourses: courses.length - hiddenCourses,
      hiddenCourses: hiddenCourses,
      sharedEvents: events.length - hiddenEvents,
      hiddenEvents: hiddenEvents,
    };
  }

  function buildPairingCode(cfg) {
    const c = cfg || getConfig();
    if (!c.endpoint || !CHANNEL_ID_RE.test(c.channelId || '') || !TOKEN_HEX_RE.test(c.readToken || '')) {
      return '';
    }
    return 'TF1|' + normalizeEndpoint(c.endpoint) + '|' + c.channelId + '|' + c.readToken;
  }

  function parsePairingCode(raw) {
    const parts = String(raw || '').trim().split('|');
    if (parts.length !== 4 || parts[0] !== 'TF1') return null;
    let endpoint;
    try {
      endpoint = normalizeEndpoint(parts[1]);
    } catch (_) {
      return null;
    }
    const channelId = parts[2].trim().toLowerCase();
    const readToken = parts[3].trim().toLowerCase();
    if (!CHANNEL_ID_RE.test(channelId) || !TOKEN_HEX_RE.test(readToken)) return null;
    return { endpoint: endpoint, channelId: channelId, readToken: readToken };
  }

  async function parseResponseError(res, fallback) {
    try {
      const data = await res.json();
      if (data && data.error) return data.error + ' (HTTP ' + res.status + ')';
    } catch (_) {}
    return fallback + ' (HTTP ' + res.status + ')';
  }

  async function putScheduleRequest(endpoint, channelId, writeToken, readTokenHeader, payload) {
    const headers = {
      'Content-Type': 'application/json',
      'X-Tempo-Write-Token': writeToken,
    };
    if (readTokenHeader) headers['X-Tempo-Read-Token'] = readTokenHeader;
    const res = await fetch(endpoint + '/v1/schedule/' + channelId, {
      method: 'PUT',
      headers: headers,
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      throw new Error(await parseResponseError(res, 'Đồng bộ lên máy chủ thất bại'));
    }
    return await res.json();
  }

  async function enableAndSync(state, customEndpoint) {
    const endpoint = normalizeEndpoint(customEndpoint || getConfig().endpoint || DEFAULT_SYNC_ENDPOINT);
    const channelId = generateRandomHex(16);
    const writeToken = generateRandomHex(32);
    const readToken = generateRandomHex(32);
    const payload = buildFamilySchedulePayload(state);
    const fp = computePayloadFingerprint(payload);

    runtimeStatus.syncing = true;
    runtimeStatus.lastError = '';
    emitStatus();
    try {
      const resData = await putScheduleRequest(endpoint, channelId, writeToken, readToken, payload);
      const saved = saveConfig({
        enabled: true,
        autoSync: true,
        endpoint: endpoint,
        channelId: channelId,
        writeToken: writeToken,
        readToken: readToken,
        lastVersion: Number(resData.version) || 1,
        lastSyncedAt: resData.updatedAt || new Date().toISOString(),
        lastSyncedHash: fp,
        lastError: '',
        pendingSync: false,
      });
      return saved;
    } catch (err) {
      runtimeStatus.lastError = err && err.message ? err.message : 'Không thể bật đồng bộ.';
      throw err;
    } finally {
      runtimeStatus.syncing = false;
      emitStatus();
    }
  }

  async function syncNow(state, opts) {
    const o = opts || {};
    const cfg = getConfig();
    if (!cfg.enabled || !cfg.channelId || !cfg.writeToken) {
      return { skipped: true, reason: 'disabled' };
    }
    const payload = buildFamilySchedulePayload(state);
    const fp = computePayloadFingerprint(payload);
    if (!o.force && fp === cfg.lastSyncedHash && cfg.lastVersion > 0) {
      if (cfg.pendingSync) saveConfig({ pendingSync: false, lastError: '' });
      return { skipped: true, reason: 'unchanged', version: cfg.lastVersion };
    }
    if (inFlightPromise) return inFlightPromise;

    runtimeStatus.syncing = true;
    runtimeStatus.lastError = '';
    emitStatus();

    inFlightPromise = (async function () {
      try {
        const resData = await putScheduleRequest(cfg.endpoint, cfg.channelId, cfg.writeToken, '', payload);
        saveConfig({
          lastVersion: Number(resData.version) || (cfg.lastVersion + 1),
          lastSyncedAt: resData.updatedAt || new Date().toISOString(),
          lastSyncedHash: fp,
          lastError: '',
          pendingSync: false,
        });
        return { ok: true, version: Number(resData.version) || 1, counts: resData.counts || null };
      } catch (err) {
        const msg = err && err.message ? err.message : 'Lỗi mạng khi đồng bộ.';
        runtimeStatus.lastError = msg;
        saveConfig({ pendingSync: true, lastError: msg });
        if (o.rethrow) throw err;
        return { ok: false, error: msg };
      } finally {
        runtimeStatus.syncing = false;
        inFlightPromise = null;
        emitStatus();
      }
    })();

    return inFlightPromise;
  }

  async function rotateReadToken(state) {
    const cfg = getConfig();
    if (!cfg.enabled || !cfg.channelId || !cfg.writeToken) {
      throw new Error('Chưa bật đồng bộ lịch học.');
    }
    const newReadToken = generateRandomHex(32);
    const payload = buildFamilySchedulePayload(state);
    const fp = computePayloadFingerprint(payload);

    runtimeStatus.syncing = true;
    runtimeStatus.lastError = '';
    emitStatus();
    try {
      const resData = await putScheduleRequest(cfg.endpoint, cfg.channelId, cfg.writeToken, newReadToken, payload);
      return saveConfig({
        readToken: newReadToken,
        lastVersion: Number(resData.version) || (cfg.lastVersion + 1),
        lastSyncedAt: resData.updatedAt || new Date().toISOString(),
        lastSyncedHash: fp,
        lastError: '',
        pendingSync: false,
      });
    } catch (err) {
      runtimeStatus.lastError = err && err.message ? err.message : 'Không thể đổi mã QR mới.';
      throw err;
    } finally {
      runtimeStatus.syncing = false;
      emitStatus();
    }
  }

  async function unlinkAndDelete() {
    const cfg = getConfig();
    let remoteDeleted = false;
    if (cfg.endpoint && cfg.channelId && cfg.writeToken) {
      const res = await fetch(cfg.endpoint + '/v1/schedule/' + cfg.channelId, {
        method: 'DELETE',
        headers: { 'X-Tempo-Write-Token': cfg.writeToken },
      });
      if (!res.ok && res.status !== 404) {
        throw new Error(await parseResponseError(res, 'Không thể xóa dữ liệu trên đám mây'));
      }
      remoteDeleted = res.ok;
    }
    clearConfig();
    return { ok: true, remoteDeleted: remoteDeleted };
  }

  function scheduleAutoSync(state) {
    const cfg = getConfig();
    if (!cfg.enabled || !cfg.autoSync) return;
    const payload = buildFamilySchedulePayload(state);
    const fp = computePayloadFingerprint(payload);
    if (fp === cfg.lastSyncedHash && !cfg.pendingSync) return;

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      if (!cfg.pendingSync) saveConfig({ pendingSync: true });
      return;
    }
    if (autoSyncTimer) clearTimeout(autoSyncTimer);
    autoSyncTimer = setTimeout(function () {
      autoSyncTimer = null;
      syncNow(state, { force: false, rethrow: false });
    }, AUTO_SYNC_DEBOUNCE_MS);
  }

  function retryPendingIfNeeded(state) {
    const cfg = getConfig();
    if (!cfg.enabled || !cfg.pendingSync) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    syncNow(state, { force: true, rethrow: false });
  }

  global.TempoFamilySync = {
    SYNC_STORAGE_KEY: SYNC_STORAGE_KEY,
    DEFAULT_SYNC_ENDPOINT: DEFAULT_SYNC_ENDPOINT,
    getConfig: getConfig,
    saveConfig: saveConfig,
    clearConfig: clearConfig,
    getStatus: getStatus,
    subscribeStatus: subscribeStatus,
    normalizeEndpoint: normalizeEndpoint,
    generateRandomHex: generateRandomHex,
    buildFamilySchedulePayload: buildFamilySchedulePayload,
    computePayloadFingerprint: computePayloadFingerprint,
    getShareSummary: getShareSummary,
    buildPairingCode: buildPairingCode,
    parsePairingCode: parsePairingCode,
    enableAndSync: enableAndSync,
    syncNow: syncNow,
    rotateReadToken: rotateReadToken,
    unlinkAndDelete: unlinkAndDelete,
    scheduleAutoSync: scheduleAutoSync,
    retryPendingIfNeeded: retryPendingIfNeeded,
  };
})(typeof window !== 'undefined' ? window : globalThis);
