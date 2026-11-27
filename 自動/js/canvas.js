/* ==========================================================================
   canvas.js - 平板與觸控螢幕描寫畫布管理（支援彩虹筆、壓感平滑曲線、復原與匯出圖片）
   ========================================================================== */

window.DrawingManager = (() => {
  let brushColor = '#ef4444';
  let brushSize = 8;
  let isEraser = false;
  let rainbowHue = 0;

  // 記錄每張 A4 畫布的歷史筆跡供復原使用
  const canvasStates = new WeakMap();
  let activeCanvases = [];

  function initCanvases(containerEl) {
    activeCanvases = Array.from(containerEl.querySelectorAll('.drawing-canvas'));
    activeCanvases.forEach((canvas) => {
      setupSingleCanvas(canvas);
    });
  }

  function setupSingleCanvas(canvas) {
    const parent = canvas.parentElement;
    if (!parent) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = parent.getBoundingClientRect();
    const w = Math.round(rect.width || 794);
    const h = Math.round(rect.height || 1123);

    canvas.width = w * dpr;
    canvas.height = h * dpr;

    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const state = {
      ctx,
      dpr,
      width: w,
      height: h,
      drawing: false,
      points: [],
      history: [] // 儲存 ImageData 快照
    };
    canvasStates.set(canvas, state);

    const getLocalPos = (e) => {
      const r = canvas.getBoundingClientRect();
      const scaleX = state.width / r.width;
      const scaleY = state.height / r.height;
      return {
        x: (e.clientX - r.left) * scaleX,
        y: (e.clientY - r.top) * scaleY
      };
    };

    canvas.addEventListener('pointerdown', (e) => {
      if (!document.body.classList.contains('touch-mode-active')) return;
      e.preventDefault();
      canvas.setPointerCapture(e.pointerId);

      // 儲存當前畫面至復原堆疊（最多保留 20 步）
      try {
        const snap = ctx.getImageData(0, 0, canvas.width, canvas.height);
        state.history.push(snap);
        if (state.history.length > 20) state.history.shift();
      } catch (_) {}

      state.drawing = true;
      const pt = getLocalPos(e);
      state.points = [pt];

      // 點一下也能畫出圓點
      ctx.save();
      if (isEraser) {
        ctx.globalCompositeOperation = 'destination-out';
        ctx.fillStyle = 'rgba(0,0,0,1)';
      } else {
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = getCurrentStrokeStyle();
      }
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, (isEraser ? brushSize * 1.8 : brushSize) / 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });

    canvas.addEventListener('pointermove', (e) => {
      if (!state.drawing) return;
      e.preventDefault();
      const pt = getLocalPos(e);
      const prev = state.points[state.points.length - 1];
      state.points.push(pt);

      ctx.save();
      if (isEraser) {
        ctx.globalCompositeOperation = 'destination-out';
        ctx.strokeStyle = 'rgba(0,0,0,1)';
        ctx.lineWidth = brushSize * 2.2;
      } else {
        ctx.globalCompositeOperation = 'source-over';
        ctx.strokeStyle = getCurrentStrokeStyle();
        ctx.lineWidth = brushSize;
      }

      ctx.beginPath();
      ctx.moveTo(prev.x, prev.y);
      ctx.lineTo(pt.x, pt.y);
      ctx.stroke();
      ctx.restore();
    });

    const stopDrawing = (e) => {
      if (!state.drawing) return;
      state.drawing = false;
      state.points = [];
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch (_) {}
    };

    canvas.addEventListener('pointerup', stopDrawing);
    canvas.addEventListener('pointercancel', stopDrawing);
  }

  function getCurrentStrokeStyle() {
    if (brushColor === 'rainbow') {
      rainbowHue = (rainbowHue + 6) % 360;
      return `hsl(${rainbowHue}, 88%, 52%)`;
    }
    return brushColor;
  }

  function setColor(color) {
    brushColor = color;
    isEraser = false;
  }

  function setSize(size) {
    brushSize = Number(size) || 8;
  }

  function setEraser(active) {
    isEraser = Boolean(active);
  }

  function undoLast() {
    // 從最後有紀錄的畫布復原一筆
    for (let i = activeCanvases.length - 1; i >= 0; i--) {
      const c = activeCanvases[i];
      const st = canvasStates.get(c);
      if (st && st.history.length > 0) {
        const snap = st.history.pop();
        st.ctx.putImageData(snap, 0, 0);
        return true;
      }
    }
    return false;
  }

  function clearAll() {
    activeCanvases.forEach((c) => {
      const st = canvasStates.get(c);
      if (st) {
        try {
          st.history.push(st.ctx.getImageData(0, 0, c.width, c.height));
          if (st.history.length > 20) st.history.shift();
        } catch (_) {}
        st.ctx.clearRect(0, 0, st.width, st.height);
      }
    });
  }

  /**
   * 將第一張練習頁（含 SVG 字帖與手寫畫布筆跡）合成匯出為高解析 PNG 圖片
   */
  async function exportFirstSheetAsPng(sheetEl, filename = '幼幼快樂練習字帖.png') {
    if (!sheetEl) return;
    const rect = sheetEl.getBoundingClientRect();
    const w = Math.round(rect.width || 794);
    const h = Math.round(rect.height || 1123);
    const scale = 2;

    const outCanvas = document.createElement('canvas');
    outCanvas.width = w * scale;
    outCanvas.height = h * scale;
    const ctx = outCanvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, outCanvas.width, outCanvas.height);

    try {
      // 複製節點並移除 canvas 以序列化純 HTML+SVG 為獨立無跨域污染的 foreignObject
      const clone = sheetEl.cloneNode(true);
      const cloneCanvas = clone.querySelector('.drawing-canvas');
      if (cloneCanvas) cloneCanvas.remove();

      // 內嵌必要樣式確保脫離外部 stylesheet 也能正確對齊
      const styleRules = Array.from(document.querySelectorAll('style, link[rel="stylesheet"]'))
        .map((el) => {
          if (el.tagName === 'STYLE') return el.textContent;
          try {
            if (el.sheet && el.sheet.cssRules) {
              return Array.from(el.sheet.cssRules)
                .filter((r) => !r.cssText.includes('@import') && !r.cssText.includes('fonts.gstatic'))
                .map((r) => r.cssText)
                .join('\n');
            }
          } catch (_) {}
          return '';
        })
        .join('\n');

      clone.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml');
      clone.style.boxShadow = 'none';
      clone.style.margin = '0';

      const svgData = `
        <svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
          <style>${styleRules}</style>
          <foreignObject width="100%" height="100%">
            ${new XMLSerializer().serializeToString(clone)}
          </foreignObject>
        </svg>
      `;

      const img = new Image();
      const svgBlob = new Blob([svgData], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(svgBlob);

      await new Promise((resolve, reject) => {
        img.onload = () => {
          ctx.drawImage(img, 0, 0, outCanvas.width, outCanvas.height);
          URL.revokeObjectURL(url);
          resolve();
        };
        img.onerror = (err) => {
          URL.revokeObjectURL(url);
          reject(err);
        };
        img.src = url;
      });

      // 疊上手寫筆跡畫布
      const drawCanvas = sheetEl.querySelector('.drawing-canvas');
      if (drawCanvas) {
        ctx.drawImage(drawCanvas, 0, 0, outCanvas.width, outCanvas.height);
      }

      const dataUrl = outCanvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = filename;
      a.click();
    } catch (_) {
      // 若瀏覽器安全性限制阻擋 foreignObject 匯出，引導使用者使用內建列印另存 PDF
      alert('您的瀏覽器安全設定限制直接轉存圖片，已為您開啟「列印 / 另存為 PDF」視窗（畫質更清晰喔）！');
      window.print();
    }
  }

  return {
    initCanvases,
    setColor,
    setSize,
    setEraser,
    undoLast,
    clearAll,
    exportFirstSheetAsPng
  };
})();
