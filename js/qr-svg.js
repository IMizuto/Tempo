(function (global) {
  'use strict';

  // ISO 18004 Byte Mode, Error Correction Level L, Versions 1..10 (max 271 UTF-8 bytes)
  const RS_BLOCKS = [
    null,
    [[1, 19, 7]],                  // V1
    [[1, 34, 10]],                 // V2
    [[1, 55, 15]],                 // V3
    [[1, 80, 20]],                 // V4
    [[1, 108, 26]],                // V5
    [[2, 68, 18]],                 // V6
    [[2, 78, 20]],                 // V7
    [[2, 97, 24]],                 // V8
    [[2, 116, 30]],                // V9
    [[2, 68, 18], [2, 69, 18]],    // V10
  ];

  const ALIGN_POS = [
    null,
    [],
    [6, 18],
    [6, 22],
    [6, 26],
    [6, 30],
    [6, 34],
    [6, 22, 38],
    [6, 24, 42],
    [6, 26, 46],
    [6, 28, 50],
  ];

  const GF_EXP = new Uint8Array(512);
  const GF_LOG = new Uint8Array(256);
  (function initGf() {
    let x = 1;
    for (let i = 0; i < 255; i += 1) {
      GF_EXP[i] = x;
      GF_LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i += 1) {
      GF_EXP[i] = GF_EXP[i - 255];
    }
  })();

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return GF_EXP[GF_LOG[a] + GF_LOG[b]];
  }

  function rsGenerator(ecLen) {
    let poly = [1];
    for (let i = 0; i < ecLen; i += 1) {
      const next = new Array(poly.length + 1).fill(0);
      const factor = GF_EXP[i];
      for (let j = 0; j < poly.length; j += 1) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  }

  function rsComputeRemainder(data, ecLen) {
    const gen = rsGenerator(ecLen);
    const rem = new Uint8Array(ecLen);
    for (let i = 0; i < data.length; i += 1) {
      const factor = data[i] ^ rem[0];
      for (let j = 0; j < ecLen - 1; j += 1) {
        rem[j] = rem[j + 1] ^ gfMul(gen[j + 1], factor);
      }
      rem[ecLen - 1] = gfMul(gen[ecLen], factor);
    }
    return rem;
  }

  function bitLength(n) {
    let len = 0;
    let v = n >>> 0;
    while (v > 0) {
      len += 1;
      v >>>= 1;
    }
    return len;
  }

  function computeFormatBits(mask) {
    // EC Level L = 01
    const data = ((1 << 3) | (mask & 7)) << 10;
    let rem = data;
    while (bitLength(rem) >= 11) {
      rem ^= 0x537 << (bitLength(rem) - 11);
    }
    return (data | rem) ^ 0x5412;
  }

  function computeVersionBits(version) {
    let rem = version << 12;
    while (bitLength(rem) >= 13) {
      rem ^= 0x1f25 << (bitLength(rem) - 13);
    }
    return (version << 12) | rem;
  }

  function utf8Bytes(str) {
    if (typeof TextEncoder !== 'undefined') {
      return new TextEncoder().encode(String(str));
    }
    const out = [];
    const s = String(str);
    for (let i = 0; i < s.length; i += 1) {
      let c = s.charCodeAt(i);
      if (c < 0x80) {
        out.push(c);
      } else if (c < 0x800) {
        out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
      } else if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
        const c2 = s.charCodeAt(i + 1);
        const cp = 0x10000 + (((c & 0x3ff) << 10) | (c2 & 0x3ff));
        out.push(
          0xf0 | (cp >> 18),
          0x80 | ((cp >> 12) & 0x3f),
          0x80 | ((cp >> 6) & 0x3f),
          0x80 | (cp & 0x3f)
        );
        i += 1;
      } else {
        out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
      }
    }
    return new Uint8Array(out);
  }

  function totalDataCodewords(version) {
    return RS_BLOCKS[version].reduce(function (sum, grp) {
      return sum + grp[0] * grp[1];
    }, 0);
  }

  function chooseVersion(byteLen) {
    for (let v = 1; v <= 10; v += 1) {
      const countBits = v <= 9 ? 8 : 16;
      const capBits = totalDataCodewords(v) * 8;
      if (4 + countBits + byteLen * 8 <= capBits) {
        return v;
      }
    }
    throw new Error('Chuỗi quá dài cho mã QR (tối đa 271 byte UTF-8).');
  }

  function buildCodewords(bytes, version) {
    const dataTotal = totalDataCodewords(version);
    const bits = [];
    function pushBits(val, len) {
      for (let i = len - 1; i >= 0; i -= 1) {
        bits.push((val >>> i) & 1);
      }
    }

    // Mode indicator: Byte (0100)
    pushBits(0b0100, 4);
    pushBits(bytes.length, version <= 9 ? 8 : 16);
    for (let i = 0; i < bytes.length; i += 1) {
      pushBits(bytes[i], 8);
    }

    const maxBits = dataTotal * 8;
    const termLen = Math.min(4, maxBits - bits.length);
    pushBits(0, termLen);
    while (bits.length % 8 !== 0) bits.push(0);

    const dataCw = new Uint8Array(dataTotal);
    const byteCount = bits.length / 8;
    for (let i = 0; i < byteCount; i += 1) {
      let b = 0;
      for (let j = 0; j < 8; j += 1) {
        b = (b << 1) | bits[i * 8 + j];
      }
      dataCw[i] = b;
    }

    const pads = [0xec, 0x11];
    for (let i = byteCount; i < dataTotal; i += 1) {
      dataCw[i] = pads[(i - byteCount) & 1];
    }

    // Split into RS blocks & compute EC codewords
    const blocks = [];
    const ecBlocks = [];
    let offset = 0;
    let maxDataLen = 0;
    let maxEcLen = 0;
    const spec = RS_BLOCKS[version];
    for (let g = 0; g < spec.length; g += 1) {
      const count = spec[g][0];
      const dLen = spec[g][1];
      const eLen = spec[g][2];
      if (dLen > maxDataLen) maxDataLen = dLen;
      if (eLen > maxEcLen) maxEcLen = eLen;
      for (let b = 0; b < count; b += 1) {
        const slice = dataCw.slice(offset, offset + dLen);
        offset += dLen;
        blocks.push(slice);
        ecBlocks.push(rsComputeRemainder(slice, eLen));
      }
    }

    // Interleave data codewords, then EC codewords
    const finalCw = [];
    for (let i = 0; i < maxDataLen; i += 1) {
      for (let b = 0; b < blocks.length; b += 1) {
        if (i < blocks[b].length) finalCw.push(blocks[b][i]);
      }
    }
    for (let i = 0; i < maxEcLen; i += 1) {
      for (let b = 0; b < ecBlocks.length; b += 1) {
        if (i < ecBlocks[b].length) finalCw.push(ecBlocks[b][i]);
      }
    }
    return { codewords: new Uint8Array(finalCw), blocks: blocks, ecBlocks: ecBlocks };
  }

  function makeGrid(size) {
    const g = new Array(size);
    for (let r = 0; r < size; r += 1) {
      g[r] = new Uint8Array(size);
    }
    return g;
  }

  function setFunction(modules, isFn, r, c, dark) {
    modules[r][c] = dark ? 1 : 0;
    if (isFn) isFn[r][c] = 1;
  }

  function drawFinder(modules, isFn, size, top, left) {
    for (let dr = -1; dr <= 7; dr += 1) {
      for (let dc = -1; dc <= 7; dc += 1) {
        const r = top + dr;
        const c = left + dc;
        if (r < 0 || r >= size || c < 0 || c >= size) continue;
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const onBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const inCenter = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        setFunction(modules, isFn, r, c, inOuter && (onBorder || inCenter));
      }
    }
  }

  function drawAlignment(modules, isFn, centerR, centerC) {
    for (let dr = -2; dr <= 2; dr += 1) {
      for (let dc = -2; dc <= 2; dc += 1) {
        const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
        setFunction(modules, isFn, centerR + dr, centerC + dc, dark);
      }
    }
  }

  function drawFormatInfo(modules, isFn, size, mask) {
    const bits = computeFormatBits(mask);
    function bitAt(i) { return (bits >>> i) & 1; }

    // Top-left copy (MSB 14 down to LSB 0)
    for (let i = 0; i <= 5; i += 1) setFunction(modules, isFn, 8, i, bitAt(14 - i));
    setFunction(modules, isFn, 8, 7, bitAt(8));
    setFunction(modules, isFn, 8, 8, bitAt(7));
    setFunction(modules, isFn, 7, 8, bitAt(6));
    for (let i = 0; i <= 5; i += 1) setFunction(modules, isFn, 5 - i, 8, bitAt(5 - i));

    // Bottom-left & top-right copy
    for (let i = 0; i <= 6; i += 1) setFunction(modules, isFn, size - 1 - i, 8, bitAt(14 - i));
    for (let i = 0; i <= 7; i += 1) setFunction(modules, isFn, 8, size - 8 + i, bitAt(7 - i));
  }

  function drawVersionInfo(modules, isFn, size, version) {
    if (version < 7) return;
    const bits = computeVersionBits(version);
    for (let i = 0; i < 18; i += 1) {
      const dark = (bits >>> i) & 1;
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      setFunction(modules, isFn, a, b, dark);
      setFunction(modules, isFn, b, a, dark);
    }
  }

  function maskBit(mask, r, c) {
    switch (mask) {
      case 0: return (r + c) % 2 === 0;
      case 1: return r % 2 === 0;
      case 2: return c % 3 === 0;
      case 3: return (r + c) % 3 === 0;
      case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
      case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
      case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
      default: return false;
    }
  }

  function calcPenalty(modules, size) {
    let penalty = 0;

    // Rule 1: adjacent modules in row/col with same color
    for (let r = 0; r < size; r += 1) {
      let runLen = 1;
      for (let c = 1; c < size; c += 1) {
        if (modules[r][c] === modules[r][c - 1]) {
          runLen += 1;
        } else {
          if (runLen >= 5) penalty += 3 + (runLen - 5);
          runLen = 1;
        }
      }
      if (runLen >= 5) penalty += 3 + (runLen - 5);
    }
    for (let c = 0; c < size; c += 1) {
      let runLen = 1;
      for (let r = 1; r < size; r += 1) {
        if (modules[r][c] === modules[r - 1][c]) {
          runLen += 1;
        } else {
          if (runLen >= 5) penalty += 3 + (runLen - 5);
          runLen = 1;
        }
      }
      if (runLen >= 5) penalty += 3 + (runLen - 5);
    }

    // Rule 2: 2x2 blocks of same color
    for (let r = 0; r < size - 1; r += 1) {
      for (let c = 0; c < size - 1; c += 1) {
        const v = modules[r][c];
        if (v === modules[r][c + 1] && v === modules[r + 1][c] && v === modules[r + 1][c + 1]) {
          penalty += 3;
        }
      }
    }

    // Rule 3: finder-like patterns 1:1:3:1:1 with 4 white modules on either side
    function matchFinderRatio(getCell, idx) {
      function isPat(start, pat) {
        for (let k = 0; k < pat.length; k += 1) {
          if (getCell(start + k) !== pat[k]) return false;
        }
        return true;
      }
      const p1 = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0];
      const p2 = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1];
      return isPat(idx, p1) || isPat(idx, p2);
    }
    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c <= size - 11; c += 1) {
        if (matchFinderRatio(function (k) { return modules[r][k]; }, c)) penalty += 40;
      }
    }
    for (let c = 0; c < size; c += 1) {
      for (let r = 0; r <= size - 11; r += 1) {
        if (matchFinderRatio(function (k) { return modules[k][c]; }, r)) penalty += 40;
      }
    }

    // Rule 4: balance of dark modules
    let darkCount = 0;
    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) darkCount += modules[r][c];
    }
    const pct = (darkCount * 100) / (size * size);
    penalty += Math.floor(Math.abs(pct - 50) / 5) * 10;
    return penalty;
  }

  function cloneGrid(g) {
    return g.map(function (row) { return row.slice(); });
  }

  function encodeMatrix(text) {
    const bytes = utf8Bytes(text);
    const version = chooseVersion(bytes.length);
    const size = 21 + (version - 1) * 4;
    const modules = makeGrid(size);
    const isFn = makeGrid(size);

    drawFinder(modules, isFn, size, 0, 0);
    drawFinder(modules, isFn, size, 0, size - 7);
    drawFinder(modules, isFn, size, size - 7, 0);

    // Timing patterns
    for (let i = 8; i < size - 8; i += 1) {
      setFunction(modules, isFn, 6, i, i % 2 === 0);
      setFunction(modules, isFn, i, 6, i % 2 === 0);
    }

    // Alignment patterns (skip corners overlapping finder patterns)
    const pos = ALIGN_POS[version];
    for (let i = 0; i < pos.length; i += 1) {
      for (let j = 0; j < pos.length; j += 1) {
        const isTopLeft = i === 0 && j === 0;
        const isTopRight = i === 0 && j === pos.length - 1;
        const isBottomLeft = i === pos.length - 1 && j === 0;
        if (isTopLeft || isTopRight || isBottomLeft) continue;
        drawAlignment(modules, isFn, pos[i], pos[j]);
      }
    }

    // Dark module & reserve format/version areas
    setFunction(modules, isFn, 4 * version + 9, 8, 1);
    drawFormatInfo(modules, isFn, size, 0);
    drawVersionInfo(modules, isFn, size, version);

    // Place data & EC bits in zigzag columns right-to-left (skipping col 6)
    const built = buildCodewords(bytes, version);
    const cw = built.codewords;
    let bitIdx = 0;
    const totalBits = cw.length * 8;
    let upward = true;
    for (let col = size - 1; col >= 1; col -= 2) {
      if (col === 6) col = 5;
      for (let step = 0; step < size; step += 1) {
        const r = upward ? size - 1 - step : step;
        for (let dx = 0; dx < 2; dx += 1) {
          const c = col - dx;
          if (!isFn[r][c]) {
            let dark = 0;
            if (bitIdx < totalBits) {
              dark = (cw[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1;
              bitIdx += 1;
            }
            modules[r][c] = dark;
          }
        }
      }
      upward = !upward;
    }

    // Choose lowest penalty mask
    let bestMask = 0;
    let bestPenalty = Infinity;
    let bestModules = null;
    for (let m = 0; m < 8; m += 1) {
      const candidate = cloneGrid(modules);
      for (let r = 0; r < size; r += 1) {
        for (let c = 0; c < size; c += 1) {
          if (!isFn[r][c] && maskBit(m, r, c)) {
            candidate[r][c] ^= 1;
          }
        }
      }
      drawFormatInfo(candidate, null, size, m);
      drawVersionInfo(candidate, null, size, version);
      const p = calcPenalty(candidate, size);
      if (p < bestPenalty) {
        bestPenalty = p;
        bestMask = m;
        bestModules = candidate;
      }
    }

    return {
      version: version,
      size: size,
      mask: bestMask,
      modules: bestModules,
      blocks: built.blocks,
      ecBlocks: built.ecBlocks,
    };
  }

  function escapeAttr(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function renderSvg(text, opts) {
    const o = opts || {};
    const margin = Number.isFinite(o.margin) ? Math.max(2, Math.round(o.margin)) : 4;
    const label = o.label || 'Mã QR ghép nối lịch học cho gia đình';
    const qr = encodeMatrix(text);
    const total = qr.size + margin * 2;
    let d = '';
    for (let r = 0; r < qr.size; r += 1) {
      let c = 0;
      while (c < qr.size) {
        if (qr.modules[r][c]) {
          const start = c;
          while (c < qr.size && qr.modules[r][c]) c += 1;
          const w = c - start;
          d += 'M' + (start + margin) + ' ' + (r + margin) + 'h' + w + 'v1h-' + w + 'z';
        } else {
          c += 1;
        }
      }
    }
    return (
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + total + ' ' + total +
      '" shape-rendering="crispEdges" role="img" aria-label="' + escapeAttr(label) +
      '" data-qr-version="' + qr.version + '" data-qr-mask="' + qr.mask + '">' +
      '<rect width="' + total + '" height="' + total + '" fill="#FFFFFF"/>' +
      '<path d="' + d + '" fill="#111111"/>' +
      '</svg>'
    );
  }

  // Self-check helper for automated verification (RS syndrome + BCH values)
  function rsSyndromeZero(data, ec) {
    const full = new Uint8Array(data.length + ec.length);
    full.set(data, 0);
    full.set(ec, data.length);
    for (let i = 0; i < ec.length; i += 1) {
      const x = GF_EXP[i];
      let val = 0;
      for (let j = 0; j < full.length; j += 1) {
        val = gfMul(val, x) ^ full[j];
      }
      if (val !== 0) return false;
    }
    return true;
  }

  function verifySelf(sampleText) {
    const qr = encodeMatrix(sampleText || 'HELLO WORLD');
    let allOk = true;
    for (let i = 0; i < qr.blocks.length; i += 1) {
      if (!rsSyndromeZero(qr.blocks[i], qr.ecBlocks[i])) {
        allOk = false;
        break;
      }
    }
    return {
      ok: allOk,
      version: qr.version,
      size: qr.size,
      mask: qr.mask,
      formatMask0: computeFormatBits(0),
      version7Bits: computeVersionBits(7),
    };
  }

  global.TempoQrSvg = {
    encodeMatrix: encodeMatrix,
    renderSvg: renderSvg,
    verifySelf: verifySelf,
  };
})(typeof window !== 'undefined' ? window : globalThis);
