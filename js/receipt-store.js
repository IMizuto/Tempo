(function (global) {
  'use strict';

  const DB_NAME = 'tempo_receipts_v1';
  const DB_VERSION = 1;
  const STORE_NAME = 'receipts';
  const memFallback = new Map();
  let dbPromise = null;

  function hasIdb() {
    return typeof indexedDB !== 'undefined';
  }

  function openDb() {
    if (!hasIdb()) return Promise.resolve(null);
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve) {
      try {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = function () {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME, { keyPath: 'id' });
          }
        };
        req.onsuccess = function () { resolve(req.result); };
        req.onerror = function () { resolve(null); };
      } catch (_) {
        resolve(null);
      }
    });
    return dbPromise;
  }

  function makeReceiptId() {
    return 'rcpt-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6);
  }

  function estimateDataUrlBytes(dataUrl) {
    const s = String(dataUrl || '');
    const comma = s.indexOf(',');
    const b64 = comma >= 0 ? s.slice(comma + 1) : s;
    return Math.round((b64.length * 3) / 4);
  }

  async function putReceipt(opts) {
    const o = opts || {};
    const id = String(o.id || makeReceiptId());
    const dataUrl = String(o.dataUrl || '');
    if (!dataUrl) throw new Error('Không có dữ liệu ảnh món đồ.');
    const record = {
      id: id,
      dataUrl: dataUrl,
      bytes: estimateDataUrlBytes(dataUrl),
      width: Number(o.width) || 0,
      height: Number(o.height) || 0,
      createdAt: Number(o.createdAt) || Date.now(),
    };
    const db = await openDb();
    if (!db) {
      memFallback.set(id, record);
      return record;
    }
    return new Promise(function (resolve, reject) {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = function () { resolve(record); };
      tx.onerror = function () { reject(tx.error || new Error('Không lưu được ảnh món đồ.')); };
    });
  }

  async function getReceipt(id) {
    if (!id) return null;
    const db = await openDb();
    if (!db) return memFallback.get(id) || null;
    return new Promise(function (resolve) {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(String(id));
      req.onsuccess = function () { resolve(req.result || null); };
      req.onerror = function () { resolve(null); };
    });
  }

  async function getReceiptsMap(ids) {
    const list = Array.from(new Set((Array.isArray(ids) ? ids : []).map(function (x) { return String(x || ''); }).filter(Boolean)));
    const map = {};
    if (list.length === 0) return map;
    const db = await openDb();
    if (!db) {
      list.forEach(function (id) {
        const rec = memFallback.get(id);
        if (rec && rec.dataUrl) map[id] = rec.dataUrl;
      });
      return map;
    }
    return new Promise(function (resolve) {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      list.forEach(function (id) {
        const req = store.get(id);
        req.onsuccess = function () {
          if (req.result && req.result.dataUrl) {
            map[id] = req.result.dataUrl;
          }
        };
      });
      tx.oncomplete = function () { resolve(map); };
      tx.onerror = function () { resolve(map); };
    });
  }

  async function getAllMeta() {
    const db = await openDb();
    if (!db) {
      return Array.from(memFallback.values()).map(function (r) {
        return { id: r.id, bytes: r.bytes || 0, createdAt: r.createdAt || 0 };
      });
    }
    return new Promise(function (resolve) {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = function () {
        const rows = Array.isArray(req.result) ? req.result : [];
        resolve(rows.map(function (r) {
          return {
            id: r.id,
            bytes: Number(r.bytes) || estimateDataUrlBytes(r.dataUrl),
            createdAt: Number(r.createdAt) || 0,
          };
        }));
      };
      req.onerror = function () { resolve([]); };
    });
  }

  async function deleteReceipt(id) {
    if (!id) return;
    const db = await openDb();
    if (!db) {
      memFallback.delete(id);
      return;
    }
    return new Promise(function (resolve) {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(String(id));
      tx.oncomplete = function () { resolve(); };
      tx.onerror = function () { resolve(); };
    });
  }

  async function deleteReceipts(ids) {
    const list = Array.from(new Set((Array.isArray(ids) ? ids : []).filter(Boolean)));
    if (list.length === 0) return;
    const db = await openDb();
    if (!db) {
      list.forEach(function (id) { memFallback.delete(id); });
      return;
    }
    return new Promise(function (resolve) {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      list.forEach(function (id) { store.delete(String(id)); });
      tx.oncomplete = function () { resolve(); };
      tx.onerror = function () { resolve(); };
    });
  }

  async function clearAll() {
    const db = await openDb();
    if (!db) {
      memFallback.clear();
      return;
    }
    return new Promise(function (resolve) {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = function () { resolve(); };
      tx.onerror = function () { resolve(); };
    });
  }

  async function getStats() {
    const list = await getAllMeta();
    const totalBytes = list.reduce(function (s, r) { return s + (r.bytes || 0); }, 0);
    return {
      count: list.length,
      totalBytes: totalBytes,
    };
  }

  async function cleanupOlderThanDays(days, keepIds) {
    const list = await getAllMeta();
    const hasKeepFilter = keepIds instanceof Set || Array.isArray(keepIds);
    const keep = keepIds instanceof Set ? keepIds : new Set(Array.isArray(keepIds) ? keepIds : []);
    const cutoff = Date.now() - Math.max(0, Number(days) || 0) * 86400000;
    const toDelete = [];
    let freedBytes = 0;
    list.forEach(function (r) {
      const isOrphan = hasKeepFilter && !keep.has(r.id);
      const isOld = days <= 0 || (r.createdAt > 0 && r.createdAt < cutoff);
      if (isOrphan || isOld) {
        toDelete.push(r.id);
        freedBytes += r.bytes || 0;
      }
    });
    await deleteReceipts(toDelete);
    return {
      deletedCount: toDelete.length,
      deletedIds: toDelete,
      freedBytes: freedBytes,
    };
  }

  global.TempoReceiptStore = {
    putReceipt: putReceipt,
    getReceipt: getReceipt,
    getReceiptsMap: getReceiptsMap,
    deleteReceipt: deleteReceipt,
    deleteReceipts: deleteReceipts,
    clearAll: clearAll,
    getStats: getStats,
    cleanupOlderThanDays: cleanupOlderThanDays,
  };
})(typeof window !== 'undefined' ? window : globalThis);
