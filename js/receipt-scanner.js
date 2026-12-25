(function (global) {
  'use strict';

  function hasAnyTransparency(canvas) {
    try {
      const ctx = canvas.getContext('2d');
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      for (let i = 3; i < data.length; i += 16) {
        if (data[i] < 250) return true;
      }
    } catch (_) {
      return false;
    }
    return false;
  }

  function encodeCanvasCompact(canvas, preserveAlpha) {
    const keepAlpha = preserveAlpha !== false && hasAnyTransparency(canvas);
    if (keepAlpha) {
      const webp = canvas.toDataURL('image/webp', 0.84);
      if (webp && webp.indexOf('data:image/webp') === 0) return webp;
      return canvas.toDataURL('image/png');
    }
    const webpOpaque = canvas.toDataURL('image/webp', 0.80);
    if (webpOpaque && webpOpaque.indexOf('data:image/webp') === 0) return webpOpaque;
    return canvas.toDataURL('image/jpeg', 0.80);
  }

  function trimTransparentCanvas(srcCanvas, paddingPx) {
    const pad = Math.max(0, Number(paddingPx) || 0);
    const w = srcCanvas.width;
    const h = srcCanvas.height;
    if (!w || !h) return srcCanvas;
    let imgData;
    try {
      imgData = srcCanvas.getContext('2d').getImageData(0, 0, w, h).data;
    } catch (_) {
      return srcCanvas;
    }

    let minX = w;
    let minY = h;
    let maxX = -1;
    let maxY = -1;
    let hasTransparent = false;

    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const a = imgData[(y * w + x) * 4 + 3];
        if (a < 250) hasTransparent = true;
        if (a > 16) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (!hasTransparent || maxX < minX || maxY < minY) {
      return srcCanvas;
    }

    const left = Math.max(0, minX - pad);
    const top = Math.max(0, minY - pad);
    const right = Math.min(w, maxX + pad + 1);
    const bottom = Math.min(h, maxY + pad + 1);
    const cw = Math.max(1, right - left);
    const ch = Math.max(1, bottom - top);

    const out = document.createElement('canvas');
    out.width = cw;
    out.height = ch;
    out.getContext('2d').drawImage(srcCanvas, left, top, cw, ch, 0, 0, cw, ch);
    return out;
  }

  function compressImageSrc(imageSrc, maxEdge) {
    const limit = Math.max(128, Number(maxEdge) || 512);
    return new Promise(function (resolve, reject) {
      const img = new Image();
      img.onload = function () {
        const maxDim = Math.max(img.naturalWidth || 1, img.naturalHeight || 1);
        const scale = Math.min(1, limit / maxDim);
        const w = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
        const h = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        const trimmed = trimTransparentCanvas(canvas, 6);
        const dataUrl = encodeCanvasCompact(trimmed, true);
        resolve({ dataUrl: dataUrl, width: trimmed.width, height: trimmed.height });
      };
      img.onerror = function () {
        reject(new Error('Không tải được dữ liệu ảnh.'));
      };
      img.src = imageSrc;
    });
  }

  function openCropModal(opts) {
    const o = opts || {};
    const imageSrc = o.imageSrc;
    const openModal = o.openModal;
    const closeModal = o.closeModal;
    const onConfirm = o.onConfirm;
    const onCancel = o.onCancel;
    const onRepick = o.onRepick;
    const maxEdge = Math.max(128, Number(o.maxEdge) || 512);
    const opaque = Boolean(o.opaque);

    const img = new Image();
    img.onload = function () {
      let rotation = 0;
      let crop = { x: 0.04, y: 0.04, w: 0.92, h: 0.92 };
      let dragState = null;
      let displayBox = { x: 0, y: 0, w: 1, h: 1, cw: 300, ch: 300 };

      const html =
        '<p class="card-sub" style="margin:0 0 8px">Kéo 4 góc hoặc khung sáng để cắt gọn món đồ rồi bấm <strong>Áp dụng</strong>.</p>' +
        '<div class="crop-stage crop-checker">' +
        '<canvas id="rcpt-crop-canvas" class="crop-canvas"></canvas>' +
        '</div>' +
        '<div class="pill-row" style="margin:10px 0">' +
        '<button type="button" class="chip-pill chip-xs" id="btn-crop-rotate">Xoay 90°</button>' +
        '<button type="button" class="chip-pill chip-xs" id="btn-crop-full">Chọn toàn ảnh</button>' +
        (typeof onRepick === 'function'
          ? '<button type="button" class="chip-pill chip-xs" id="btn-crop-repick">Chọn ảnh khác</button>'
          : '') +
        '</div>' +
        '<div class="btn-row-2">' +
        '<button type="button" class="btn-soft" id="btn-crop-cancel">Hủy</button>' +
        '<button type="button" class="btn-primary" id="btn-crop-apply">Áp dụng</button>' +
        '</div>';

      openModal(o.title || 'Cắt & Xoay ảnh', html, function (body) {
        const canvas = body.querySelector('#rcpt-crop-canvas');
        const ctx = canvas.getContext('2d');

        function rotatedDims() {
          const odd = rotation === 90 || rotation === 270;
          return {
            w: odd ? img.naturalHeight : img.naturalWidth,
            h: odd ? img.naturalWidth : img.naturalHeight,
          };
        }

        function drawStage() {
          const wrapW = Math.max(260, Math.min(430, (canvas.parentElement && canvas.parentElement.clientWidth) || 340));
          const maxH = Math.min(380, Math.round((typeof window !== 'undefined' ? window.innerHeight : 760) * 0.46));
          const rDim = rotatedDims();
          const scale = Math.min(wrapW / rDim.w, maxH / rDim.h);
          const dw = Math.max(80, Math.round(rDim.w * scale));
          const dh = Math.max(80, Math.round(rDim.h * scale));

          canvas.width = wrapW;
          canvas.height = dh + 16;
          const ox = Math.round((wrapW - dw) / 2);
          const oy = 8;
          displayBox = { x: ox, y: oy, w: dw, h: dh, cw: canvas.width, ch: canvas.height };

          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.save();
          ctx.translate(ox + dw / 2, oy + dh / 2);
          ctx.rotate((rotation * Math.PI) / 180);
          const drawW = (rotation === 90 || rotation === 270) ? dh : dw;
          const drawH = (rotation === 90 || rotation === 270) ? dw : dh;
          ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
          ctx.restore();

          const cx = ox + crop.x * dw;
          const cy = oy + crop.y * dh;
          const cw = crop.w * dw;
          const ch = crop.h * dh;

          ctx.fillStyle = 'rgba(15, 23, 42, 0.56)';
          ctx.fillRect(ox, oy, dw, cy - oy);
          ctx.fillRect(ox, cy + ch, dw, oy + dh - (cy + ch));
          ctx.fillRect(ox, cy, cx - ox, ch);
          ctx.fillRect(cx + cw, cy, ox + dw - (cx + cw), ch);

          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2;
          ctx.strokeRect(cx, cy, cw, ch);

          ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(cx + cw / 3, cy);
          ctx.lineTo(cx + cw / 3, cy + ch);
          ctx.moveTo(cx + (2 * cw) / 3, cy);
          ctx.lineTo(cx + (2 * cw) / 3, cy + ch);
          ctx.moveTo(cx, cy + ch / 3);
          ctx.lineTo(cx + cw, cy + ch / 3);
          ctx.moveTo(cx, cy + (2 * ch) / 3);
          ctx.lineTo(cx + cw, cy + (2 * ch) / 3);
          ctx.stroke();

          [
            [cx, cy],
            [cx + cw, cy],
            [cx, cy + ch],
            [cx + cw, cy + ch],
          ].forEach(function (pt) {
            ctx.fillStyle = '#2563eb';
            ctx.beginPath();
            ctx.arc(pt[0], pt[1], 8, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2;
            ctx.stroke();
          });
        }

        function pointerCoords(ev) {
          const rect = canvas.getBoundingClientRect();
          const sx = canvas.width / Math.max(1, rect.width);
          const sy = canvas.height / Math.max(1, rect.height);
          return {
            px: (ev.clientX - rect.left) * sx,
            py: (ev.clientY - rect.top) * sy,
          };
        }

        function hitTest(px, py) {
          const cx = displayBox.x + crop.x * displayBox.w;
          const cy = displayBox.y + crop.y * displayBox.h;
          const cw = crop.w * displayBox.w;
          const ch = crop.h * displayBox.h;
          const r = 24;
          if (Math.hypot(px - cx, py - cy) <= r) return 'tl';
          if (Math.hypot(px - (cx + cw), py - cy) <= r) return 'tr';
          if (Math.hypot(px - cx, py - (cy + ch)) <= r) return 'bl';
          if (Math.hypot(px - (cx + cw), py - (cy + ch)) <= r) return 'br';
          if (px >= cx && px <= cx + cw && py >= cy && py <= cy + ch) return 'move';
          return null;
        }

        canvas.addEventListener('pointerdown', function (ev) {
          const pt = pointerCoords(ev);
          const mode = hitTest(pt.px, pt.py);
          if (!mode) return;
          canvas.setPointerCapture(ev.pointerId);
          dragState = {
            mode: mode,
            startX: pt.px,
            startY: pt.py,
            startCrop: Object.assign({}, crop),
          };
        });

        canvas.addEventListener('pointermove', function (ev) {
          if (!dragState) return;
          const pt = pointerCoords(ev);
          const dx = (pt.px - dragState.startX) / displayBox.w;
          const dy = (pt.py - dragState.startY) / displayBox.h;
          const sc = dragState.startCrop;
          const minSize = 0.14;

          if (dragState.mode === 'move') {
            crop.x = Math.max(0, Math.min(1 - sc.w, sc.x + dx));
            crop.y = Math.max(0, Math.min(1 - sc.h, sc.y + dy));
          } else if (dragState.mode === 'tl') {
            const nx = Math.max(0, Math.min(sc.x + sc.w - minSize, sc.x + dx));
            const ny = Math.max(0, Math.min(sc.y + sc.h - minSize, sc.y + dy));
            crop.w = sc.x + sc.w - nx;
            crop.h = sc.y + sc.h - ny;
            crop.x = nx;
            crop.y = ny;
          } else if (dragState.mode === 'tr') {
            const ny = Math.max(0, Math.min(sc.y + sc.h - minSize, sc.y + dy));
            const nw = Math.max(minSize, Math.min(1 - sc.x, sc.w + dx));
            crop.w = nw;
            crop.h = sc.y + sc.h - ny;
            crop.y = ny;
          } else if (dragState.mode === 'bl') {
            const nx = Math.max(0, Math.min(sc.x + sc.w - minSize, sc.x + dx));
            const nh = Math.max(minSize, Math.min(1 - sc.y, sc.h + dy));
            crop.w = sc.x + sc.w - nx;
            crop.x = nx;
            crop.h = nh;
          } else if (dragState.mode === 'br') {
            crop.w = Math.max(minSize, Math.min(1 - sc.x, sc.w + dx));
            crop.h = Math.max(minSize, Math.min(1 - sc.y, sc.h + dy));
          }
          drawStage();
        });

        function stopDrag() { dragState = null; }
        canvas.addEventListener('pointerup', stopDrag);
        canvas.addEventListener('pointercancel', stopDrag);

        body.querySelector('#btn-crop-rotate').addEventListener('click', function () {
          rotation = (rotation + 90) % 360;
          crop = { x: 0.04, y: 0.04, w: 0.92, h: 0.92 };
          drawStage();
        });

        body.querySelector('#btn-crop-full').addEventListener('click', function () {
          crop = { x: 0, y: 0, w: 1, h: 1 };
          drawStage();
        });

        const repickBtn = body.querySelector('#btn-crop-repick');
        if (repickBtn && typeof onRepick === 'function') {
          repickBtn.addEventListener('click', function () {
            closeModal();
            onRepick();
          });
        }

        body.querySelector('#btn-crop-cancel').addEventListener('click', function () {
          closeModal();
          if (typeof onCancel === 'function') onCancel();
        });

        body.querySelector('#btn-crop-apply').addEventListener('click', function () {
          const rDim = rotatedDims();
          const fullCanvas = document.createElement('canvas');
          fullCanvas.width = rDim.w;
          fullCanvas.height = rDim.h;
          const fCtx = fullCanvas.getContext('2d');
          fCtx.translate(rDim.w / 2, rDim.h / 2);
          fCtx.rotate((rotation * Math.PI) / 180);
          fCtx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);

          const sx = Math.max(0, Math.round(crop.x * rDim.w));
          const sy = Math.max(0, Math.round(crop.y * rDim.h));
          const sw = Math.max(24, Math.min(rDim.w - sx, Math.round(crop.w * rDim.w)));
          const sh = Math.max(24, Math.min(rDim.h - sy, Math.round(crop.h * rDim.h)));

          const outScale = Math.min(1, maxEdge / Math.max(sw, sh));
          const outW = Math.max(24, Math.round(sw * outScale));
          const outH = Math.max(24, Math.round(sh * outScale));

          const outCanvas = document.createElement('canvas');
          outCanvas.width = outW;
          outCanvas.height = outH;
          const oCtx = outCanvas.getContext('2d');
          if (opaque) {
            oCtx.fillStyle = '#ffffff';
            oCtx.fillRect(0, 0, outW, outH);
          }
          oCtx.drawImage(fullCanvas, sx, sy, sw, sh, 0, 0, outW, outH);

          const finalCanvas = opaque ? outCanvas : trimTransparentCanvas(outCanvas, 6);
          const dataUrl = encodeCanvasCompact(finalCanvas, !opaque);
          closeModal();
          if (typeof onConfirm === 'function') {
            onConfirm({
              dataUrl: dataUrl,
              width: finalCanvas.width,
              height: finalCanvas.height,
            });
          }
        });

        requestAnimationFrame(drawStage);
      });
    };
    img.onerror = function () {
      if (typeof onCancel === 'function') onCancel();
    };
    img.src = imageSrc;
  }

  global.TempoReceiptScanner = {
    openCropModal: openCropModal,
    compressImageSrc: compressImageSrc,
    trimTransparentCanvas: trimTransparentCanvas,
    encodeCanvasCompact: encodeCanvasCompact,
  };
})(typeof window !== 'undefined' ? window : globalThis);
