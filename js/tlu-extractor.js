(function (global) {
  'use strict';

  const SCHOOL_PRESETS = [
    { id: 'tlu', name: 'ĐH Thủy Lợi (TLU)', url: 'https://sinhvien1.tlu.edu.vn', bellPresetId: 'vn-uni-50-0700' },
    { id: 'ptit', name: 'HV CNBCVT (PTIT · Edusoft)', url: 'https://qldt.ptit.edu.vn', bellPresetId: 'vn-uni-50-0700' },
    { id: 'hutech', name: 'ĐH Công nghệ TP.HCM (HUTECH)', url: 'https://daotao.hutech.edu.vn', bellPresetId: 'vn-uni-50-0645' },
    { id: 'iuh', name: 'ĐH Công nghiệp TP.HCM (IUH)', url: 'https://sv.iuh.edu.vn', bellPresetId: 'vn-uni-50-0645' },
    { id: 'uit', name: 'ĐH CNTT (UIT · ĐHQG)', url: 'https://student.uit.edu.vn', bellPresetId: 'vn-uni-50-0730' },
    { id: 'vnu', name: 'ĐH Quốc gia (VNU)', url: 'https://daotao.vnu.edu.vn', bellPresetId: 'vn-uni-50-0700' },
    { id: 'custom', name: 'Trường khác (Tự nhập URL)', url: '', bellPresetId: '' },
  ];

  function addDaysYmd(ymd, delta) {
    const p = String(ymd || '').split('-').map(Number);
    const base = (p.length === 3 && p[0] > 1970)
      ? new Date(p[0], p[1] - 1, p[2] + delta)
      : new Date(Date.now() + delta * 86400000);
    return (
      base.getFullYear() +
      '-' +
      String(base.getMonth() + 1).padStart(2, '0') +
      '-' +
      String(base.getDate()).padStart(2, '0')
    );
  }

  function defaultDateRange(todayYmd) {
    let start = todayYmd;
    if (!start || !/^\d{4}-\d{2}-\d{2}$/.test(String(start))) {
      const now = new Date();
      start = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
    }
    return {
      startDate: start,
      endDate: addDaysYmd(start, 112),
    };
  }

  function parseDmyToYmd(dmy) {
    const m = String(dmy || '').match(/(\d{2})\/(\d{2})\/(\d{4})/);
    if (!m) return null;
    return m[3] + '-' + m[2] + '-' + m[1];
  }

  function parseAnyDateInText(str) {
    const s = String(str || '');
    const ymd = s.match(/(\d{4})-(\d{2})-(\d{2})/);
    if (ymd) return ymd[0];
    const dmy = s.match(/(\d{2})\/(\d{2})\/(\d{4})/);
    if (dmy) return dmy[3] + '-' + dmy[2] + '-' + dmy[1];
    return null;
  }

  function normalizeOcrVietnamese(text) {
    return String(text || '')
      .replace(/\r/g, '')
      .replace(/\bT[iíìỉĩị][eêếềểễệ]t\b/gi, 'Tiết')
      .replace(/\bTh[uưứừửữự]\s*([2-7])\b/gi, 'Thứ $1')
      .replace(/\bPh[oỏòóõọôốồổỗộ]ng\s*:/gi, 'Phòng:')
      .replace(/\bO(\d:\d{2})/g, '0$1')
      .replace(/(\d{2}):(\d{2})\s*[—–−]\s*(\d{2}):(\d{2})/g, '$1:$2-$3:$4');
  }

  function parseWeekdayToken(str) {
    const low = String(str || '').trim().toLowerCase();
    if (!low) return null;
    if (/chủ\s*nhật|chu\s*nhat|\bcn\b|\bsun(?:day)?\b/.test(low)) return 7;
    const vi = low.match(/(?:thứ|thu|t)\s*([2-7])\b/);
    if (vi) return Number(vi[1]) - 1;
    if (/\bmon(?:day)?\b/.test(low)) return 1;
    if (/\btue(?:sday)?\b/.test(low)) return 2;
    if (/\bwed(?:nesday)?\b/.test(low)) return 3;
    if (/\bthu(?:rsday)?\b/.test(low)) return 4;
    if (/\bfri(?:day)?\b/.test(low)) return 5;
    if (/\bsat(?:urday)?\b/.test(low)) return 6;
    if (/^[2-8]$/.test(low)) return Number(low) - 1;
    return null;
  }

  function parseHmToMinutes(hm) {
    const m = String(hm || '').trim().match(/^(\d{1,2}):(\d{2})$/);
    if (!m) return null;
    const h = Number(m[1]);
    const mm = Number(m[2]);
    if (h < 0 || h > 23 || mm < 0 || mm > 59) return null;
    return h * 60 + mm;
  }

  function findPeriodByMinutes(bells, mins, isEnd) {
    const list = Array.isArray(bells) && bells.length ? bells : null;
    if (!list) {
      if (mins < 12 * 60) {
        return Math.min(6, Math.max(1, Math.round((mins - 420) / 55) + 1));
      }
      return Math.min(15, Math.max(7, Math.round((mins - 775) / 55) + 7));
    }
    let bestP = 1;
    let bestDiff = Infinity;
    for (let i = 0; i < list.length; i += 1) {
      const slot = list[i];
      const target = isEnd ? Number(slot.endMin) : Number(slot.startMin);
      const diff = Math.abs(target - mins);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestP = Number(slot.period) || 1;
      }
    }
    return bestP;
  }

  function parsePeriodOrTime(str, bells) {
    const s = String(str || '').trim();
    if (!s) return null;

    // 1. Time range HH:mm - HH:mm
    const tm = s.match(/(\d{1,2}:\d{2})\s*[-–—~]\s*(\d{1,2}:\d{2})/);
    if (tm) {
      const sm = parseHmToMinutes(tm[1]);
      const em = parseHmToMinutes(tm[2]);
      if (sm != null && em != null && em >= sm) {
        const sp = findPeriodByMinutes(bells, sm, false);
        const ep = Math.max(sp, findPeriodByMinutes(bells, em, true));
        return { startPeriod: sp, endPeriod: ep, startMin: sm, endMin: em };
      }
    }

    // 2. Period range: Tiết 7-9 / T7-9 / 7-9 / Tiết 1,2,3
    const pWithLabel = s.match(/ti[eếê]t\s*([0-9][0-9\s,\-–—]*)/i);
    const target = pWithLabel ? pWithLabel[1] : s;
    const nums = (target.match(/\d{1,2}/g) || []).map(Number).filter(function (n) {
      return n >= 1 && n <= 15;
    });
    if (nums.length && (pWithLabel || /^[\d\s,\-–—]+$/.test(s))) {
      return {
        startPeriod: Math.min.apply(null, nums),
        endPeriod: Math.max.apply(null, nums),
      };
    }
    return null;
  }

  function stripHtmlTags(str) {
    return String(str || '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(?:p|div|li)>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;/gi, "'")
      .replace(/[ \t]+/g, ' ')
      .trim();
  }

  function extractFromDomText(plainText, opts) {
    const o = opts || {};
    const bells = o.bells || null;
    const lines = normalizeOcrVietnamese(plainText)
      .split('\n')
      .map(function (l) { return l.trim(); })
      .filter(Boolean);
    const out = [];
    let currentName = 'Môn học';
    let currentCode = '';
    let currentRangeStart = o.startDate || '';
    let currentRangeEnd = o.endDate || '';
    let pendingWeekday = null;
    let pendingStartP = 0;
    let pendingEndP = 0;
    let pendingRoom = '';
    let seq = 1;

    function flushPending() {
      if (pendingWeekday !== null) {
        out.push({
          id: 'tlu-dom-' + seq,
          name: currentName,
          code: currentCode,
          weekday: pendingWeekday,
          startPeriod: pendingStartP || 1,
          endPeriod: Math.max(pendingStartP || 1, pendingEndP || pendingStartP || 1),
          room: pendingRoom,
          startDate: currentRangeStart,
          endDate: currentRangeEnd,
        });
        seq += 1;
        pendingWeekday = null;
        pendingStartP = 0;
        pendingEndP = 0;
        pendingRoom = '';
      }
    }

    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];

      const codeMatch = line.match(/^#\s*([A-Z0-9_-]{3,14})$/i);
      if (codeMatch) {
        currentCode = codeMatch[1].toUpperCase();
        continue;
      }

      const rangeMatch = line.match(/(\d{2}\/\d{2}\/\d{4})\s*[-–]\s*(\d{2}\/\d{2}\/\d{4})/);
      if (rangeMatch && !/^Thứ|^Chủ nhật/i.test(line)) {
        const s = parseDmyToYmd(rangeMatch[1]);
        const e = parseDmyToYmd(rangeMatch[2]);
        if (s && e) {
          currentRangeStart = s;
          currentRangeEnd = e;
          if (pendingWeekday !== null) flushPending();
        }
        continue;
      }

      const wdMatch = line.match(/^(?:Thứ\s*([2-7])|Chủ\s*nhật)/i);
      if (wdMatch) {
        flushPending();
        pendingWeekday = wdMatch[1] ? Number(wdMatch[1]) - 1 : 7;
        pendingStartP = 0;
        pendingEndP = 0;
      }

      if (pendingWeekday !== null && (/Tiết\s*\d+/i.test(line) || /\d{1,2}:\d{2}\s*[-–]\s*\d{1,2}:\d{2}/.test(line))) {
        const pr = parsePeriodOrTime(line, bells);
        if (pr) {
          pendingStartP = pr.startPeriod;
          pendingEndP = pr.endPeriod;
        }
        const inlineRoom = line.match(/(?:^|[\s,|;])(?:[Pp]hòng\s*[:.]?\s*|P(?:\.|\s*:)\s*)([A-Za-z0-9._-]{2,20})/);
        if (inlineRoom && !pendingRoom) pendingRoom = inlineRoom[1].trim();
        continue;
      }

      if (wdMatch) {
        if (pendingStartP === 0) {
          pendingStartP = 1;
          pendingEndP = 1;
        }
        continue;
      }

      const roomMatch = line.match(/^(?:[Pp]hòng\s*[:.]?\s*|P(?:\.|\s*:)\s*)(.+)$/);
      if (roomMatch && pendingWeekday !== null) {
        pendingRoom = roomMatch[1].trim();
        continue;
      }

      if (
        line.length >= 6 &&
        line.length <= 90 &&
        !/^(Bắt đầu|Kết thúc|Lịch học|Tòa nhà|Thời gian|\d{2}\/\d{2}\/\d{4}|Trang chủ|Chức năng|Thông báo|Cá nhân)/i.test(line) &&
        !/^\d+$/.test(line) &&
        /\(\d+/.test(line)
      ) {
        flushPending();
        currentName = line;
        currentCode = '';
      }
    }
    flushPending();
    return out;
  }

  function splitCsvLine(line, delim) {
    const cells = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i += 1;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === delim && !inQuotes) {
        cells.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    cells.push(cur.trim());
    return cells;
  }

  function extractFromCsvTsv(text, bells, opts) {
    const o = opts || {};
    const raw = normalizeOcrVietnamese(text);
    const lines = raw.split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
    if (!lines.length) return [];

    let delim = '\t';
    if (!raw.includes('\t')) {
      if (lines[0].includes(';')) delim = ';';
      else if (raw.includes(',')) delim = ',';
      else return [];
    }

    const out = [];
    let seq = 1;

    for (let i = 0; i < lines.length; i += 1) {
      const cells = splitCsvLine(lines[i], delim);
      if (cells.length < 3) continue;

      const joinedLow = cells.join(' ').toLowerCase();
      if (/tên môn|ten mon|môn học|subject/.test(joinedLow) && parseWeekdayToken(cells.join(' ')) == null) {
        continue;
      }

      let wdIdx = -1;
      let weekday = null;
      for (let c = 0; c < cells.length; c += 1) {
        const w = parseWeekdayToken(cells[c]);
        if (w != null && cells[c].length <= 16) {
          wdIdx = c;
          weekday = w;
          break;
        }
      }
      if (weekday == null) continue;

      let pIdx = -1;
      let pr = null;
      for (let c = 0; c < cells.length; c += 1) {
        if (c === wdIdx) continue;
        const val = cells[c];
        if (/ti[eếê]t|\d{1,2}:\d{2}\s*[-–]/i.test(val) || /^[\d\s,\-–—]{1,9}$/.test(val)) {
          const parsedP = parsePeriodOrTime(val, bells);
          if (parsedP) {
            pIdx = c;
            pr = parsedP;
            break;
          }
        }
      }
      if (!pr) continue;

      let code = '';
      let name = '';
      let room = '';
      const dates = [];
      for (let c = 0; c < cells.length; c += 1) {
        if (c === wdIdx || c === pIdx || !cells[c]) continue;
        const dt = parseAnyDateInText(cells[c]);
        if (dt && cells[c].length <= 24) {
          dates.push(dt);
          continue;
        }
        if (!name && !code && /^[A-Z0-9_-]{3,14}$/i.test(cells[c]) && /\d/.test(cells[c])) {
          code = cells[c].toUpperCase();
          continue;
        }
        if (!name) name = cells[c];
        else if (!room) room = cells[c];
      }

      if (!name && code) name = code;
      if (!name) continue;

      out.push({
        id: 'csv-' + seq,
        name: name,
        code: code,
        weekday: weekday,
        startPeriod: pr.startPeriod,
        endPeriod: pr.endPeriod,
        room: room,
        startDate: dates[0] || o.startDate || '',
        endDate: dates[1] || dates[0] || o.endDate || '',
      });
      seq += 1;
    }
    return out;
  }

  function extractFromHtmlTable(htmlText, bells, opts) {
    const o = opts || {};
    const html = String(htmlText || '');
    if (!/<tr\b/i.test(html) || !/<t[dh]\b/i.test(html)) return [];

    const rows = [];
    const trMatches = html.match(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi) || [];
    for (let i = 0; i < trMatches.length; i += 1) {
      const cellMatches = trMatches[i].match(/<t[dh]\b[^>]*>[\s\S]*?<\/t[dh]>/gi) || [];
      if (!cellMatches.length) continue;
      rows.push(cellMatches.map(stripHtmlTags));
    }
    if (!rows.length) return [];

    const out = [];
    let seq = 1;

    // Detect weekly grid table (header row has >= 3 weekday columns)
    let gridHeaderRow = -1;
    const colWeekday = {};
    for (let r = 0; r < Math.min(3, rows.length); r += 1) {
      let count = 0;
      const tmpMap = {};
      for (let c = 0; c < rows[r].length; c += 1) {
        const w = parseWeekdayToken(rows[r][c]);
        if (w != null && rows[r][c].length <= 16) {
          tmpMap[c] = w;
          count += 1;
        }
      }
      if (count >= 3) {
        gridHeaderRow = r;
        Object.assign(colWeekday, tmpMap);
        break;
      }
    }

    if (gridHeaderRow >= 0) {
      for (let r = gridHeaderRow + 1; r < rows.length; r += 1) {
        const row = rows[r];
        let rowPeriod = null;
        for (let c = 0; c < row.length; c += 1) {
          if (colWeekday[c] == null && /ti[eếê]t|\d{1,2}:\d{2}|^\d{1,2}$/i.test(row[c])) {
            rowPeriod = parsePeriodOrTime(row[c], bells);
            if (rowPeriod) break;
          }
        }
        for (let c = 0; c < row.length; c += 1) {
          const wd = colWeekday[c];
          if (wd == null) continue;
          const cellText = String(row[c] || '').trim();
          if (!cellText || cellText.length < 3) continue;
          const normCell = normalizeOcrVietnamese(cellText);
          const pr = parsePeriodOrTime(normCell, bells) || rowPeriod || { startPeriod: 1, endPeriod: 1 };
          const roomM = normCell.match(/(?:^|[\s,|;])(?:[Pp]hòng\s*[:.]?\s*|P(?:\.|\s*:)\s*)([^\n,|;]{2,20})/);
          const codeM = normCell.match(/\b([A-Z]{2,5}\s?\d{3,4}[A-Z]?)\b/);
          const lines = normCell.split('\n').map(function (x) { return x.trim(); }).filter(Boolean);
          let name = lines[0] || cellText;
          name = name.replace(/Tiết\s*\d+\s*[-–]\s*\d+/i, '').replace(/[Pp]hòng\s*:\s*\S+/, '').replace(/\d{1,2}:\d{2}\s*[-–]\s*\d{1,2}:\d{2}/, '').trim();
          if (!name || name.length < 2) continue;
          out.push({
            id: 'grid-' + seq,
            name: name.slice(0, 80),
            code: codeM ? codeM[1].replace(/\s+/g, '') : '',
            weekday: wd,
            startPeriod: pr.startPeriod,
            endPeriod: pr.endPeriod,
            room: roomM ? roomM[1].trim() : '',
            startDate: o.startDate || '',
            endDate: o.endDate || '',
          });
          seq += 1;
        }
      }
      if (out.length) return out;
    }

    // Fallback: list table (one course per row) -> feed TSV into extractFromCsvTsv
    const tsv = rows.map(function (r) {
      return r.map(function (cell) { return cell.replace(/\n/g, ' ').replace(/\t/g, ' '); }).join('\t');
    }).join('\n');
    return extractFromCsvTsv(tsv, bells, opts);
  }

  function parseSingleOcrLine(line, bells, opts, seq) {
    const o = opts || {};
    const norm = normalizeOcrVietnamese(line);
    const wdM = norm.match(/\b(Thứ\s*[2-7]|T[2-7]|Chủ\s*nhật|CN)\b/i);
    if (!wdM) return null;
    const weekday = parseWeekdayToken(wdM[1]);
    if (weekday == null) return null;
    const pr = parsePeriodOrTime(norm, bells);
    if (!pr) return null;

    const roomM = norm.match(/(?:^|[\s,|;])(?:[Pp]hòng\s*[:.]?\s*|P(?:\.|\s*:)\s*)([A-Za-z0-9._-]{2,20})/);
    const codeM = norm.match(/\b([A-Z]{2,5}\d{3,4}[A-Z]?)\b/);
    let name = norm
      .replace(wdM[0], ' ')
      .replace(/Tiết\s*[\d,\s\-–—]+/gi, ' ')
      .replace(/\d{1,2}:\d{2}\s*[-–]\s*\d{1,2}:\d{2}/g, ' ')
      .replace(/(?:^|[\s,|;])(?:[Pp]hòng\s*[:.]?\s*|P(?:\.|\s*:)\s*)[A-Za-z0-9._-]{2,20}/g, ' ')
      .replace(codeM ? codeM[0] : '', ' ')
      .replace(/[|·•,;]+/g, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim();
    if (!name || name.length < 2) return null;

    return {
      id: 'ocr-' + seq,
      name: name.slice(0, 80),
      code: codeM ? codeM[1] : '',
      weekday: weekday,
      startPeriod: pr.startPeriod,
      endPeriod: pr.endPeriod,
      room: roomM ? roomM[1].trim() : '',
      startDate: o.startDate || '',
      endDate: o.endDate || '',
    };
  }

  function extractFromOcrLines(linesOrText, bells, opts) {
    const o = opts || {};

    // Case 1: Array of positioned OCR boxes { text, x, y, w, h }
    if (Array.isArray(linesOrText) && linesOrText.length && typeof linesOrText[0] === 'object' && linesOrText[0] !== null) {
      const boxes = linesOrText
        .map(function (b) {
          return {
            text: normalizeOcrVietnamese(b.text || '').trim(),
            x: Number(b.x) || 0,
            y: Number(b.y) || 0,
            w: Number(b.w) || 0,
            h: Number(b.h) || 0,
          };
        })
        .filter(function (b) { return b.text.length > 0; });

      // Detect column header row (>= 3 weekday headers at similar y)
      const wdBoxes = [];
      for (let i = 0; i < boxes.length; i += 1) {
        const w = parseWeekdayToken(boxes[i].text);
        if (w != null && boxes[i].text.length <= 16) {
          wdBoxes.push({ wd: w, box: boxes[i], cx: boxes[i].x + boxes[i].w / 2 });
        }
      }
      let bestRow = [];
      for (let i = 0; i < wdBoxes.length; i += 1) {
        const baseY = wdBoxes[i].box.y;
        const tol = Math.max(24, (wdBoxes[i].box.h || 18) * 1.4);
        const cluster = wdBoxes.filter(function (item) {
          return Math.abs(item.box.y - baseY) <= tol;
        });
        if (cluster.length > bestRow.length) bestRow = cluster;
      }

      if (bestRow.length >= 3) {
        bestRow.sort(function (a, b) { return a.cx - b.cx; });
        const headerBottom = Math.max.apply(null, bestRow.map(function (c) { return c.box.y + Math.max(c.box.h, 16); }));
        const colItems = bestRow.map(function () { return []; });

        const bodyBoxes = boxes
          .filter(function (b) { return b.y >= headerBottom - 6; })
          .sort(function (a, b) { return a.y - b.y || a.x - b.x; });

        bodyBoxes.forEach(function (b) {
          const cx = b.x + b.w / 2;
          let bestIdx = 0;
          let bestDist = Infinity;
          for (let k = 0; k < bestRow.length; k += 1) {
            const dist = Math.abs(cx - bestRow[k].cx);
            if (dist < bestDist) {
              bestDist = dist;
              bestIdx = k;
            }
          }
          colItems[bestIdx].push(b);
        });

        const gridOut = [];
        let seq = 1;
        for (let k = 0; k < bestRow.length; k += 1) {
          const wd = bestRow[k].wd;
          const items = colItems[k].sort(function (a, b) { return a.y - b.y; });
          const groups = [];
          items.forEach(function (b) {
            const last = groups[groups.length - 1];
            const gapThresh = Math.max(28, (b.h || 16) * 2.1);
            if (last && b.y - last.bottom <= gapThresh) {
              last.boxes.push(b);
              last.bottom = Math.max(last.bottom, b.y + Math.max(b.h, 14));
            } else {
              groups.push({ boxes: [b], bottom: b.y + Math.max(b.h, 14) });
            }
          });
          groups.forEach(function (g) {
            const combined = g.boxes.map(function (b) { return b.text; }).join('\n');
            const pr = parsePeriodOrTime(combined, bells);
            const roomM = combined.match(/(?:^|[\s,|;])(?:[Pp]hòng\s*[:.]?\s*|P(?:\.|\s*:)\s*)([^\n,;]{2,20})/);
            const codeM = combined.match(/\b([A-Z]{2,5}\d{3,4}[A-Z]?)\b/);
            const firstLine = g.boxes[0].text
              .replace(/Tiết\s*[\d,\s\-–—]+/gi, '')
              .replace(/\d{1,2}:\d{2}\s*[-–]\s*\d{1,2}:\d{2}/g, '')
              .replace(/(?:^|[\s,|;])(?:[Pp]hòng\s*[:.]?\s*|P(?:\.|\s*:)\s*)\S+/g, '')
              .trim();
            if (!firstLine || firstLine.length < 2) return;
            gridOut.push({
              id: 'ocr-grid-' + seq,
              name: firstLine.slice(0, 80),
              code: codeM ? codeM[1] : '',
              weekday: wd,
              startPeriod: pr ? pr.startPeriod : 1,
              endPeriod: pr ? pr.endPeriod : 1,
              room: roomM ? roomM[1].trim() : '',
              startDate: o.startDate || '',
              endDate: o.endDate || '',
            });
            seq += 1;
          });
        }
        if (gridOut.length) return gridOut;
      }

      // Fallback: join boxes sorted into visual lines
      boxes.sort(function (a, b) { return a.y - b.y || a.x - b.x; });
      const mergedLines = [];
      boxes.forEach(function (b) {
        const last = mergedLines[mergedLines.length - 1];
        const tol = Math.max(12, Math.min(last ? last.h : 16, b.h || 16) * 0.65);
        if (last && Math.abs(b.y - last.y) <= tol) {
          last.text += ' ' + b.text;
        } else {
          mergedLines.push({ y: b.y, h: b.h || 16, text: b.text });
        }
      });
      return extractFromOcrLines(mergedLines.map(function (l) { return l.text; }).join('\n'), bells, opts);
    }

    // Case 2: Plain OCR text (string or string[])
    const rawText = Array.isArray(linesOrText) ? linesOrText.join('\n') : String(linesOrText || '');
    const normText = normalizeOcrVietnamese(rawText);
    const lines = normText.split('\n').map(function (l) { return l.trim(); }).filter(Boolean);

    const singleOut = [];
    for (let i = 0; i < lines.length; i += 1) {
      const parsed = parseSingleOcrLine(lines[i], bells, opts, singleOut.length + 1);
      if (parsed) singleOut.push(parsed);
    }
    if (singleOut.length) return singleOut;

    const csvOut = extractFromCsvTsv(normText, bells, opts);
    if (csvOut.length) return csvOut;

    return extractFromDomText(normText, opts);
  }

  global.TempoTluExtractor = {
    SCHOOL_PRESETS: SCHOOL_PRESETS,
    defaultDateRange: defaultDateRange,
    parseWeekdayToken: parseWeekdayToken,
    findPeriodByMinutes: findPeriodByMinutes,
    parsePeriodOrTime: parsePeriodOrTime,
    extractFromDomText: extractFromDomText,
    extractFromHtmlTable: extractFromHtmlTable,
    extractFromCsvTsv: extractFromCsvTsv,
    extractFromOcrLines: extractFromOcrLines,
  };
})(typeof window !== 'undefined' ? window : globalThis);
