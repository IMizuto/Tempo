(function (global) {
  'use strict';

  const encoder = new TextEncoder();
  const decoder = new TextDecoder('utf-8');

  let exportsObj = null;
  let ready = false;
  let lastError = null;

  async function init(wasmUrl) {
    const url = wasmUrl || 'assets/tempo-core.wasm';
    try {
      if (typeof window !== 'undefined' && window.location && window.location.protocol === 'file:') {
        throw new Error('Hãy mở Tempo qua localhost (node serve.js) hoặc trong APK để tải WebAssembly.');
      }
      const resp = await fetch(url, { cache: 'no-cache' });
      if (!resp.ok) {
        throw new Error('Không tải được tempo-core.wasm (HTTP ' + resp.status + ')');
      }
      const bytes = await resp.arrayBuffer();
      const { instance } = await WebAssembly.instantiate(bytes, {});
      exportsObj = instance.exports;
      ready = true;
      lastError = null;
      return { ok: true, sizeBytes: bytes.byteLength };
    } catch (err) {
      ready = false;
      lastError = err instanceof Error ? err.message : String(err);
      return { ok: false, error: lastError };
    }
  }

  function callJsonFn(fnName, strA, strB) {
    if (!ready || !exportsObj) {
      throw new Error(lastError || 'Nhân Rust WebAssembly chưa sẵn sàng.');
    }
    const bytesA = encoder.encode(strA);
    const ptrA = exportsObj.alloc(bytesA.length);
    new Uint8Array(exportsObj.memory.buffer, ptrA, bytesA.length).set(bytesA);

    let outLen = 0;
    if (typeof strB === 'string') {
      const bytesB = encoder.encode(strB);
      const ptrB = exportsObj.alloc(bytesB.length);
      new Uint8Array(exportsObj.memory.buffer, ptrB, bytesB.length).set(bytesB);
      outLen = exportsObj[fnName](ptrA, bytesA.length, ptrB, bytesB.length);
      exportsObj.dealloc(ptrB, bytesB.length);
    } else {
      outLen = exportsObj[fnName](ptrA, bytesA.length);
    }

    exportsObj.dealloc(ptrA, bytesA.length);
    const outPtr = exportsObj.last_result_ptr();
    const outSlice = new Uint8Array(exportsObj.memory.buffer, outPtr, outLen);
    const parsed = JSON.parse(decoder.decode(outSlice));
    if (parsed && typeof parsed.error === 'string') {
      throw new Error(parsed.error);
    }
    return parsed;
  }

  function evaluate(stateObj) {
    return callJsonFn('evaluate_state_wasm', JSON.stringify(stateObj));
  }

  function parseTimetable(rawStr, bells) {
    return callJsonFn('parse_timetable_wasm', String(rawStr || ''), JSON.stringify(bells || []));
  }

  global.TempoWasm = {
    init: init,
    isReady: function () { return ready; },
    getError: function () { return lastError; },
    evaluate: evaluate,
    parseTimetable: parseTimetable,
  };
})(typeof window !== 'undefined' ? window : globalThis);
