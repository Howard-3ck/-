/* ==========================================================================
   generator.js - A4 向量字帖核心排版與多頁自動分頁渲染引擎
   ========================================================================== */

window.WorksheetGenerator = (() => {
  const SVG_NS = 'http://www.w3.org/2000/svg';

  // A4 內部版心像素估算 (96dpi 下 184mm 寬 ≈ 694px，總內高 276mm ≈ 1043px)
  const INNER_WIDTH_PX = 692;
  const TOTAL_INNER_HEIGHT_PX = 1040;

  const CELL_SIZE_MAP = {
    xl: 102, // 約 2.7cm (2-4歲初學特大格)
    lg: 84,  // 約 2.2cm (4-5歲推薦大格)
    md: 68,  // 約 1.8cm (5-6歲幼小銜接)
    sm: 54   // 約 1.4cm (精緻多行格)
  };

  function escapeXml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /**
   * 產生格線背景 SVG 內容 (viewBox 0 0 W H)
   */
  function buildGridLinesMarkup(gridType, w = 100, h = 100) {
    if (gridType === 'none') return '';

    if (gridType === 'fourline') {
      // 標準英文四線三格：頂線18, 中虛線43, 粉紅基線68, 底線88
      return `
        <line x1="0" y1="18" x2="${w}" y2="18" stroke="#93c5fd" stroke-width="1.1" />
        <line x1="0" y1="43" x2="${w}" y2="43" stroke="#94a3b8" stroke-width="1" stroke-dasharray="4 3" />
        <line x1="0" y1="68" x2="${w}" y2="68" stroke="#fda4af" stroke-width="1.5" />
        <line x1="0" y1="88" x2="${w}" y2="88" stroke="#93c5fd" stroke-width="1.1" />
      `;
    }

    if (gridType === 'box') return '';

    const mx = w / 2;
    const my = h / 2;
    let lines = `
      <line x1="${mx}" y1="0" x2="${mx}" y2="${h}" stroke="#cbd5e1" stroke-width="1" stroke-dasharray="3.5 3" />
      <line x1="0" y1="${my}" x2="${w}" y2="${my}" stroke="#cbd5e1" stroke-width="1" stroke-dasharray="3.5 3" />
    `;
    if (gridType === 'mi') {
      lines += `
        <line x1="0" y1="0" x2="${w}" y2="${h}" stroke="#e2e8f0" stroke-width="0.9" stroke-dasharray="3.5 3.5" />
        <line x1="${w}" y1="0" x2="0" y2="${h}" stroke="#e2e8f0" stroke-width="0.9" stroke-dasharray="3.5 3.5" />
      `;
    }
    return lines;
  }

  /**
   * 產生起筆紅點與方向小箭頭標記 SVG
   */
  function buildStartDotMarkup(sx, sy, angleDeg = 0, stepNumber = null, scale = 1) {
    const r = (3.4 * scale).toFixed(1);
    const arrowLen = (8.5 * scale).toFixed(1);
    const tipSize = (3.2 * scale).toFixed(1);
    let badge = '';
    if (stepNumber !== null) {
      badge = `<text x="${sx}" y="${(sy + 1.2 * scale).toFixed(1)}" text-anchor="middle" dominant-baseline="central" fill="#ffffff" font-size="${(4.6 * scale).toFixed(1)}" font-family="Nunito, sans-serif" font-weight="800">${stepNumber}</text>`;
    }
    return `
      <g class="start-guide">
        <g transform="translate(${sx}, ${sy}) rotate(${angleDeg})">
          <line x1="0" y1="0" x2="${arrowLen}" y2="0" stroke="#ef4444" stroke-width="${(1.5 * scale).toFixed(1)}" stroke-linecap="round" opacity="0.85" />
          <polygon points="${arrowLen},0 ${(arrowLen - tipSize).toFixed(1)},-${(tipSize * 0.75).toFixed(1)} ${(arrowLen - tipSize).toFixed(1)},${(tipSize * 0.75).toFixed(1)}" fill="#ef4444" opacity="0.9" />
        </g>
        <circle cx="${sx}" cy="${sy}" r="${r}" fill="#ef4444" stroke="#ffffff" stroke-width="0.8" />
        ${badge}
      </g>
    `;
  }

  /**
   * 渲染單一國字 SVG (支援 HanziWriter 精準筆畫與中心虛線 + 離線楷體備援)
   */
  function buildChineseCellSvg(char, cellPx, config, stateOpts) {
    const { isModel, isTraced } = stateOpts;
    const { gridType, traceStyle, traceOpacity, showStartDot, showStrokeOrder } = config;
    const grid = gridType === 'auto' ? 'mi' : gridType;
    const gridMarkup = buildGridLinesMarkup(grid, 100, 100);

    if (!char || (!isModel && !isTraced)) {
      return `<svg class="main-cell-svg" width="${cellPx}" height="${cellPx}" viewBox="0 0 100 100" xmlns="${SVG_NS}">${gridMarkup}</svg>`;
    }

    const hanziData = window.StrokeLibrary.getHanziData(char);
    let glyphMarkup = '';
    let guideMarkup = '';

    if (hanziData && hanziData.strokes && hanziData.strokes.length > 0) {
      // HanziWriter 原始座標為 0..1024 (y 頂點 900)，精準對齊 medianToSvg100 的 (7 + 900 * 86/1024 = 82.59)
      const transformAttr = 'translate(7, 82.59) scale(0.083984, -0.083984)';

      if (isModel) {
        const paths = hanziData.strokes.map((d, idx) => {
          const fill = showStartDot && idx === 0 ? '#dc2626' : '#1e293b';
          return `<path d="${d}" fill="${fill}" />`;
        }).join('');
        glyphMarkup = `<g transform="${transformAttr}">${paths}</g>`;
      } else {
        const op = traceOpacity;
        if (traceStyle === 'solid') {
          const paths = hanziData.strokes.map((d) => `<path d="${d}" fill="rgba(100, 116, 139, ${op})" />`).join('');
          glyphMarkup = `<g transform="${transformAttr}">${paths}</g>`;
        } else if (traceStyle === 'hollow') {
          const strokeOp = Math.min(0.85, op + 0.2);
          const paths = hanziData.strokes.map((d) => `<path d="${d}" fill="#ffffff" stroke="rgba(71, 85, 105, ${strokeOp})" stroke-width="18" stroke-linejoin="round" />`).join('');
          glyphMarkup = `<g transform="${transformAttr}">${paths}</g>`;
        } else {
          // dashed: 超淺灰字形輪廓襯底 + 精準中心虛線運筆軌跡
          const bgOp = (op * 0.34).toFixed(2);
          const lineOp = Math.min(0.88, op + 0.25).toFixed(2);
          const outlines = hanziData.strokes.map((d) => `<path d="${d}" fill="rgba(148, 163, 184, ${bgOp})" />`).join('');
          const medians = (hanziData.medians || []).map((med) => {
            const m = window.StrokeLibrary.medianToSvg100(med);
            return m ? `<path d="${m.d}" fill="none" stroke="rgba(71, 85, 105, ${lineOp})" stroke-width="2.1" stroke-dasharray="3.6 3.4" stroke-linecap="round" stroke-linejoin="round" />` : '';
          }).join('');
          glyphMarkup = `<g transform="${transformAttr}">${outlines}</g>${medians}`;
        }

        // 起筆紅點與第一筆方向提示
        if (showStartDot && hanziData.medians && hanziData.medians[0]) {
          const m0 = window.StrokeLibrary.medianToSvg100(hanziData.medians[0]);
          if (m0) {
            guideMarkup = buildStartDotMarkup(m0.sx, m0.sy, m0.ang, showStrokeOrder ? 1 : null, 0.95);
          }
        }
      }
    } else {
      // 離線或尚未載入完成時的標準楷體備援
      const fontFamily = "'Klee One', 'DFKai-SB', '標楷體', serif";
      if (isModel) {
        glyphMarkup = `<text x="50" y="54" text-anchor="middle" dominant-baseline="central" font-family="${fontFamily}" font-size="74" font-weight="600" fill="#1e293b">${escapeXml(char)}</text>`;
      } else if (traceStyle === 'hollow') {
        glyphMarkup = `<text x="50" y="54" text-anchor="middle" dominant-baseline="central" font-family="${fontFamily}" font-size="74" font-weight="600" fill="#ffffff" stroke="rgba(71,85,105,${Math.min(0.85, traceOpacity + 0.2)})" stroke-width="1.6">${escapeXml(char)}</text>`;
      } else if (traceStyle === 'dashed') {
        glyphMarkup = `<text x="50" y="54" text-anchor="middle" dominant-baseline="central" font-family="${fontFamily}" font-size="74" font-weight="600" fill="rgba(148,163,184,${(traceOpacity * 0.35).toFixed(2)})" stroke="rgba(71,85,105,${Math.min(0.85, traceOpacity + 0.2)})" stroke-width="1.3" stroke-dasharray="3 2.5">${escapeXml(char)}</text>`;
      } else {
        glyphMarkup = `<text x="50" y="54" text-anchor="middle" dominant-baseline="central" font-family="${fontFamily}" font-size="74" font-weight="600" fill="rgba(100,116,139,${traceOpacity})">${escapeXml(char)}</text>`;
      }
    }

    return `<svg class="main-cell-svg" width="${cellPx}" height="${cellPx}" viewBox="0 0 100 100" xmlns="${SVG_NS}">${gridMarkup}${glyphMarkup}${guideMarkup}</svg>`;
  }

  /**
   * 產生國字分步筆順分解列 HTML (顯示第1畫、第2畫...，當前新增筆畫以紅橘色凸顯)
   */
  function buildChineseStrokeStepsHtml(char) {
    const hanziData = window.StrokeLibrary.getHanziData(char);
    if (!hanziData || !hanziData.strokes || hanziData.strokes.length === 0) {
      return '';
    }
    const maxSteps = Math.min(hanziData.strokes.length, 22);
    const transformAttr = 'translate(6, 83.4) scale(0.086, -0.086)';
    let boxes = '';

    for (let step = 0; step < maxSteps; step++) {
      let paths = '';
      for (let k = 0; k <= step; k++) {
        const color = k === step ? '#ef4444' : '#94a3b8';
        paths += `<path d="${hanziData.strokes[k]}" fill="${color}" />`;
      }
      boxes += `
        <svg class="stroke-step-mini" viewBox="0 0 100 100" xmlns="${SVG_NS}">
          <g transform="${transformAttr}">${paths}</g>
        </svg>
      `;
    }

    return `
      <div class="stroke-steps-bar">
        <span class="stroke-steps-label">筆順（共 ${hanziData.strokes.length} 畫）：</span>
        ${boxes}
      </div>
    `;
  }

  /**
   * 產生國字右側台灣直式注音輔助格 HTML
   */
  function buildZhuyinSideBoxHtml(zhuyinStr, sideWidthPx, cellPx, isTracedStyle) {
    const { neutral, symbols, tone } = window.WorksheetData.parseZhuyinParts(zhuyinStr);
    const fontSize = Math.max(10, Math.round(cellPx * 0.195));
    const cls = isTracedStyle ? 'zhuyin-side-box traced-zhuyin' : 'zhuyin-side-box';

    if (symbols.length === 0) {
      return `<div class="${cls}" style="width:${sideWidthPx}px; font-size:${fontSize}px;"></div>`;
    }

    const neutralHtml = neutral ? `<span class="zhuyin-neutral-dot">˙</span>` : '';
    const symsHtml = symbols.map((s) => `<span>${escapeXml(s)}</span>`).join('');
    const toneHtml = tone ? `<span class="zhuyin-tone">${escapeXml(tone)}</span>` : '';

    return `
      <div class="${cls}" style="width:${sideWidthPx}px; font-size:${fontSize}px;">
        ${neutralHtml}
        <div class="zhuyin-phonetic-wrap">
          <div class="zhuyin-symbols">${symsHtml}</div>
          ${toneHtml}
        </div>
      </div>
    `;
  }

  /**
   * 渲染單一注音符號格 SVG (標準楷體 + 教育部起筆紅點與筆順數字)
   */
  function buildZhuyinCellSvg(sym, cellPx, config, stateOpts) {
    const { isModel, isTraced } = stateOpts;
    const { gridType, traceStyle, traceOpacity, showStartDot, showStrokeOrder } = config;
    const grid = gridType === 'auto' ? 'mi' : gridType;
    const gridMarkup = buildGridLinesMarkup(grid, 100, 100);

    if (!sym || (!isModel && !isTraced)) {
      return `<svg class="main-cell-svg" width="${cellPx}" height="${cellPx}" viewBox="0 0 100 100" xmlns="${SVG_NS}">${gridMarkup}</svg>`;
    }

    const fontFamily = "'Klee One', 'DFKai-SB', '標楷體', serif";
    let glyphMarkup = '';
    if (isModel) {
      glyphMarkup = `<text x="50" y="53" text-anchor="middle" dominant-baseline="central" font-family="${fontFamily}" font-size="68" font-weight="600" fill="#1e293b">${escapeXml(sym)}</text>`;
    } else if (traceStyle === 'hollow') {
      glyphMarkup = `<text x="50" y="53" text-anchor="middle" dominant-baseline="central" font-family="${fontFamily}" font-size="68" font-weight="600" fill="#ffffff" stroke="rgba(71,85,105,${Math.min(0.85, traceOpacity + 0.2)})" stroke-width="1.8">${escapeXml(sym)}</text>`;
    } else if (traceStyle === 'dashed') {
      glyphMarkup = `<text x="50" y="53" text-anchor="middle" dominant-baseline="central" font-family="${fontFamily}" font-size="68" font-weight="600" fill="rgba(148,163,184,${(traceOpacity * 0.35).toFixed(2)})" stroke="rgba(71,85,105,${Math.min(0.85, traceOpacity + 0.22)})" stroke-width="1.4" stroke-dasharray="3.2 2.6">${escapeXml(sym)}</text>`;
    } else {
      glyphMarkup = `<text x="50" y="53" text-anchor="middle" dominant-baseline="central" font-family="${fontFamily}" font-size="68" font-weight="600" fill="rgba(100,116,139,${traceOpacity})">${escapeXml(sym)}</text>`;
    }

    let guidesMarkup = '';
    const guides = window.StrokeLibrary.ZHUYIN_STROKE_GUIDES[sym] || [];
    if (!isModel && guides.length > 0) {
      if (showStrokeOrder) {
        guidesMarkup = guides.map((g, idx) => {
          if (idx === 0 && showStartDot) {
            return buildStartDotMarkup(g.x, g.y, g.ang, 1, 0.92);
          }
          return `
            <g class="stroke-num-tag">
              <circle cx="${g.x}" cy="${g.y}" r="3.2" fill="#3b82f6" opacity="0.88" />
              <text x="${g.x}" y="${g.y + 0.4}" text-anchor="middle" dominant-baseline="central" fill="#fff" font-size="4.4" font-family="Nunito, sans-serif" font-weight="800">${idx + 1}</text>
            </g>
          `;
        }).join('');
      } else if (showStartDot) {
        guidesMarkup = buildStartDotMarkup(guides[0].x, guides[0].y, guides[0].ang, null, 0.92);
      }
    }

    return `<svg class="main-cell-svg" width="${cellPx}" height="${cellPx}" viewBox="0 0 100 100" xmlns="${SVG_NS}">${gridMarkup}${glyphMarkup}${guidesMarkup}</svg>`;
  }

  /**
   * 渲染單線向量筆畫群組 (共用邏輯：支援數字 0-9 與英文字母 A-Z, a-z)
   */
  function renderVectorStrokesGroup(strokes, config, isModel, offsetX = 0) {
    if (!strokes || strokes.length === 0) return '';
    const { traceStyle, traceOpacity, showStartDot, showStrokeOrder } = config;

    let pathsHtml = '';
    let guidesHtml = '';

    strokes.forEach((st, idx) => {
      if (isModel) {
        const strokeColor = showStartDot && idx === 0 ? '#dc2626' : '#1e293b';
        pathsHtml += `<path d="${st.d}" transform="translate(${offsetX}, 0)" fill="none" stroke="${strokeColor}" stroke-width="6.2" stroke-linecap="round" stroke-linejoin="round" />`;
      } else {
        const op = traceOpacity;
        if (traceStyle === 'solid') {
          pathsHtml += `<path d="${st.d}" transform="translate(${offsetX}, 0)" fill="none" stroke="rgba(100, 116, 139, ${op})" stroke-width="6.2" stroke-linecap="round" stroke-linejoin="round" />`;
        } else if (traceStyle === 'hollow') {
          const bOp = Math.min(0.85, op + 0.22);
          pathsHtml += `
            <path d="${st.d}" transform="translate(${offsetX}, 0)" fill="none" stroke="rgba(71, 85, 105, ${bOp})" stroke-width="8.6" stroke-linecap="round" stroke-linejoin="round" />
            <path d="${st.d}" transform="translate(${offsetX}, 0)" fill="none" stroke="#ffffff" stroke-width="5.2" stroke-linecap="round" stroke-linejoin="round" />
          `;
        } else {
          // 單線圓點虛線運筆 (最適合學齡前描寫！)
          const lineOp = Math.min(0.88, op + 0.25);
          pathsHtml += `<path d="${st.d}" transform="translate(${offsetX}, 0)" fill="none" stroke="rgba(71, 85, 105, ${lineOp})" stroke-width="4.2" stroke-dasharray="5 5.2" stroke-linecap="round" stroke-linejoin="round" />`;
        }

        // 起筆紅點與筆畫順序編號
        const gx = st.sx + offsetX;
        const gy = st.sy;
        if (idx === 0 && showStartDot) {
          guidesHtml += buildStartDotMarkup(gx, gy, st.ang, showStrokeOrder ? 1 : null, 0.92);
        } else if (idx > 0 && showStrokeOrder) {
          guidesHtml += `
            <g class="stroke-num-tag">
              <circle cx="${gx}" cy="${gy}" r="3.2" fill="#3b82f6" opacity="0.9" />
              <text x="${gx}" y="${gy + 0.4}" text-anchor="middle" dominant-baseline="central" fill="#fff" font-size="4.4" font-family="Nunito, sans-serif" font-weight="800">${idx + 1}</text>
            </g>
          `;
        }
      }
    });

    return `<g>${pathsHtml}${guidesHtml}</g>`;
  }

  /**
   * 渲染數字單元格 SVG (支援單一數字 0-9 或雙位數如 10, 12, 20)
   */
  function buildNumberCellSvg(tokenStr, widthPx, heightPx, config, stateOpts) {
    const { isModel, isTraced } = stateOpts;
    const digits = Array.from(String(tokenStr)).filter((d) => /\d/.test(d));
    const count = Math.max(1, digits.length);
    const vbW = count * 82 + 18;
    const grid = config.gridType === 'auto' ? 'tian' : config.gridType;
    const gridMarkup = buildGridLinesMarkup(grid, vbW, 100);

    if (digits.length === 0 || (!isModel && !isTraced)) {
      return `<svg class="main-cell-svg" width="${widthPx}" height="${heightPx}" viewBox="0 0 ${vbW} 100" xmlns="${SVG_NS}">${gridMarkup}</svg>`;
    }

    let content = '';
    digits.forEach((d, idx) => {
      const strokes = window.StrokeLibrary.NUMBER_STROKES[d];
      const offsetX = count === 1 ? 0 : idx * 72 + 4;
      content += renderVectorStrokesGroup(strokes, config, isModel, offsetX);
    });

    return `<svg class="main-cell-svg" width="${widthPx}" height="${heightPx}" viewBox="0 0 ${vbW} 100" xmlns="${SVG_NS}">${gridMarkup}${content}</svg>`;
  }

  /**
   * 渲染英文字母或單字格 SVG (對齊標準四線三格)
   */
  function buildEnglishTokenSvg(tokenStr, widthPx, heightPx, config, stateOpts) {
    const { isModel, isTraced } = stateOpts;
    const chars = Array.from(String(tokenStr)).filter((c) => /[A-Za-z]/.test(c));
    const count = Math.max(1, chars.length);
    const charStep = 66;
    const vbW = count * charStep + 18;
    const grid = config.gridType === 'auto' ? 'fourline' : config.gridType;
    const gridMarkup = buildGridLinesMarkup(grid, vbW, 100);

    if (chars.length === 0 || (!isModel && !isTraced)) {
      return `<svg class="main-cell-svg" width="${widthPx}" height="${heightPx}" viewBox="0 0 ${vbW} 100" xmlns="${SVG_NS}">${gridMarkup}</svg>`;
    }

    let content = '';
    chars.forEach((ch, idx) => {
      const strokes = window.StrokeLibrary.ENGLISH_STROKES[ch];
      const offsetX = idx * charStep + 5;
      content += renderVectorStrokesGroup(strokes, config, isModel, offsetX);
    });

    return `<svg class="main-cell-svg" width="${widthPx}" height="${heightPx}" viewBox="0 0 ${vbW} 100" xmlns="${SVG_NS}">${gridMarkup}${content}</svg>`;
  }

  /**
   * 渲染學齡前基礎運筆線條列 HTML
   */
  function buildPrewritingRowBlock(pattern, rowHeightPx, config) {
    const svgW = 610;
    const svgH = Math.max(52, rowHeightPx - 6);
    const segments = pattern.build(svgW, svgH);
    const lineOp = Math.min(0.88, config.traceOpacity + 0.25);

    let pathsHtml = '';
    segments.forEach((seg) => {
      if (config.traceStyle === 'solid') {
        pathsHtml += `<path d="${seg.d}" fill="none" stroke="rgba(100, 116, 139, ${config.traceOpacity})" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round" />`;
      } else if (config.traceStyle === 'hollow') {
        pathsHtml += `
          <path d="${seg.d}" fill="none" stroke="rgba(71, 85, 105, ${lineOp})" stroke-width="8.5" stroke-linecap="round" stroke-linejoin="round" />
          <path d="${seg.d}" fill="none" stroke="#ffffff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" />
        `;
      } else {
        pathsHtml += `<path d="${seg.d}" fill="none" stroke="rgba(71, 85, 105, ${lineOp})" stroke-width="4" stroke-dasharray="7 6" stroke-linecap="round" stroke-linejoin="round" />`;
      }
      if (config.showStartDot) {
        pathsHtml += buildStartDotMarkup(seg.startX, seg.startY, seg.angle, null, 1.15);
      }
    });

    const html = `
      <div class="practice-row-block">
        <div class="prewriting-row" style="height:${rowHeightPx}px;">
          <span class="prewriting-icon" title="起點">${pattern.startIcon}</span>
          <svg class="prewriting-svg" width="${svgW}" height="${svgH}" viewBox="0 0 ${svgW} ${svgH}" xmlns="${SVG_NS}">
            ${pathsHtml}
          </svg>
          <span class="prewriting-icon" title="終點">${pattern.endIcon}</span>
        </div>
      </div>
    `;
    return { html, height: rowHeightPx + 11 };
  }

  /**
   * 產生單行國字/注音重複或序列練習列
   */
  function buildChineseOrZhuyinRowBlock(rowItems, kind, baseCellPx, config) {
    // rowItems: [{ char, zhuyin, isSurname }, ...]
    const showZhuyinSide = kind === 'chinese' && config.showZhuyin;
    const rawSideW = showZhuyinSide ? Math.round(baseCellPx * 0.34) : 0;
    const rawUnitW = baseCellPx + rawSideW;
    const cols = Math.max(3, Math.floor(INNER_WIDTH_PX / rawUnitW));

    // 等比微調使整列完美填滿 692px 版心寬度
    const unitW = Math.floor(INNER_WIDTH_PX / cols);
    const sideW = showZhuyinSide ? Math.round(unitW * 0.255) : 0;
    const cellPx = unitW - sideW;

    // 判斷是否為單字重複列，若是且為國字可顯示分步筆順分解列
    const isUniformChar = rowItems.length === 1;
    let strokeBarHtml = '';
    let extraBarH = 0;

    if (kind === 'chinese' && config.showStrokeOrder && isUniformChar && rowItems[0].char) {
      strokeBarHtml = buildChineseStrokeStepsHtml(rowItems[0].char);
      if (strokeBarHtml) extraBarH = 24;
    }

    const groupSize = rowItems.isGroupRepeat ? (rowItems.groupLen || 1) : 1;
    const modelOffset = rowItems.isGroupRepeat && config.firstSolid ? groupSize : 0;
    const traceQuota = config.traceCount >= 10
      ? cols
      : Math.min(cols, rowItems.isGroupRepeat ? modelOffset + config.traceCount * groupSize : config.traceCount);

    let cellsHtml = '';
    for (let c = 0; c < cols; c++) {
      const item = isUniformChar ? rowItems[0] : (rowItems[c] || { char: '', zhuyin: '' });
      const hasChar = Boolean(item && item.char);

      // 若是連續序列（如連寫名字「王小美 王小美」），按整組或按格數計算範字與描紅
      const isModel = hasChar && config.firstSolid && (isUniformChar ? c === 0 : c < rowItems.length && rowItems.isGroupRepeat && c < rowItems.groupLen);
      const isTraced = hasChar && !isModel && c < traceQuota;

      let svgHtml = '';
      if (kind === 'chinese') {
        svgHtml = buildChineseCellSvg(item.char, cellPx, config, { isModel, isTraced });
      } else {
        svgHtml = buildZhuyinCellSvg(item.char, cellPx, config, { isModel, isTraced });
      }

      const sideHtml = showZhuyinSide
        ? buildZhuyinSideBoxHtml(isModel || isTraced ? item.zhuyin : '', sideW, cellPx, !isModel)
        : '';

      const clickAttr = hasChar && kind === 'chinese'
        ? `data-hanzi="${escapeXml(item.char)}" data-zhuyin="${escapeXml(item.zhuyin || '')}" title="點擊查看「${escapeXml(item.char)}」筆順動畫與發音"`
        : (hasChar ? `data-speak="${escapeXml(item.char)}" title="點擊聽發音"` : '');
      const demoCls = hasChar ? 'practice-unit clickable-demo' : 'practice-unit';

      cellsHtml += `
        <div class="${demoCls}" ${clickAttr}>
          ${svgHtml}
          ${sideHtml}
        </div>
      `;
    }

    const html = `
      <div class="practice-row-block">
        ${strokeBarHtml}
        <div class="cells-row">${cellsHtml}</div>
      </div>
    `;
    return { html, height: cellPx + extraBarH + 11 };
  }

  /**
   * 產生英文四線三格練習列
   */
  function buildEnglishRowBlock(tokens, baseCellPx, config) {
    const isSingleRepeat = tokens.length === 1;
    const sampleLen = Math.max(1, ...tokens.map((t) => t.length));
    const rawUnitW = Math.round(baseCellPx * (0.72 * sampleLen + 0.25));
    const cols = Math.max(2, Math.floor(INNER_WIDTH_PX / rawUnitW));
    const unitW = Math.floor(INNER_WIDTH_PX / cols);
    const traceQuota = config.traceCount >= 10 ? cols : Math.min(cols, config.traceCount);

    let cellsHtml = '';
    for (let c = 0; c < cols; c++) {
      const token = isSingleRepeat ? tokens[0] : (tokens[c % tokens.length] || '');
      const showToken = isSingleRepeat ? true : (c < tokens.length || config.rowFillMode === 'repeat');
      const actualToken = showToken ? token : '';
      const isModel = Boolean(actualToken) && config.firstSolid && c === 0;
      const isTraced = Boolean(actualToken) && !isModel && c < traceQuota;

      const svgHtml = buildEnglishTokenSvg(actualToken, unitW, baseCellPx, config, { isModel, isTraced });
      const speakAttr = actualToken ? `data-speak="${escapeXml(actualToken)}" title="點擊聽英語發音"` : '';
      cellsHtml += `<div class="practice-unit clickable-demo" ${speakAttr}>${svgHtml}</div>`;
    }

    return {
      html: `<div class="practice-row-block"><div class="cells-row">${cellsHtml}</div></div>`,
      height: baseCellPx + 11
    };
  }

  /**
   * 產生數字與數量點點練習列
   */
  function buildNumberRowBlock(tokens, baseCellPx, config) {
    const isSingleRepeat = tokens.length === 1;
    const maxDigits = Math.max(1, ...tokens.map((t) => String(t).length));
    const rawUnitW = Math.round(baseCellPx * (0.78 * maxDigits + 0.22));
    const cols = Math.max(3, Math.floor(INNER_WIDTH_PX / (maxDigits === 1 ? baseCellPx : rawUnitW)));
    const unitW = Math.floor(INNER_WIDTH_PX / cols);
    const traceQuota = config.traceCount >= 10 ? cols : Math.min(cols, config.traceCount);

    let dotsBarHtml = '';
    let extraH = 0;
    if (isSingleRepeat && config.showCountDots) {
      const numVal = parseInt(tokens[0], 10);
      if (!Number.isNaN(numVal) && numVal >= 0 && numVal <= 10) {
        let dots = '';
        for (let i = 0; i < numVal; i++) {
          dots += `<span class="count-dot" title="塗色數一數 ${i + 1}"></span>`;
        }
        if (numVal === 0) {
          dots = `<span style="font-size:0.76rem;color:#64748b;">（0 代表沒有點點喔！）</span>`;
        }
        dotsBarHtml = `
          <div class="number-dots-header">
            <span>🔢 數字 <strong>${numVal}</strong>｜一邊數一邊把圓圈塗滿顏色吧：</span>
            <div class="count-dots-wrap">${dots}</div>
          </div>
        `;
        extraH = 24;
      }
    }

    let cellsHtml = '';
    for (let c = 0; c < cols; c++) {
      const token = isSingleRepeat ? tokens[0] : (tokens[c] || '');
      const isModel = Boolean(token) && config.firstSolid && c === 0;
      const isTraced = Boolean(token) && !isModel && c < traceQuota;
      const svgHtml = buildNumberCellSvg(token, unitW, baseCellPx, config, { isModel, isTraced });
      const speakAttr = token !== '' ? `data-speak="${escapeXml(token)}" title="點擊聽數字發音"` : '';
      cellsHtml += `<div class="practice-unit clickable-demo" ${speakAttr}>${svgHtml}</div>`;
    }

    return {
      html: `<div class="practice-row-block">${dotsBarHtml}<div class="cells-row">${cellsHtml}</div></div>`,
      height: baseCellPx + extraH + 11
    };
  }

  /**
   * 產生頁首 HTML（支援右上角「姓名欄直接變成描紅格子」！）
   */
  function buildSheetHeaderHtml(config, pageIdx, totalPages) {
    const pageSuffix = totalPages > 1 ? ` (${pageIdx + 1}/${totalPages})` : '';
    const titleText = escapeXml((config.sheetTitle || '快樂運筆練習單') + pageSuffix);

    // 姓名欄處理
    let nameFieldInner = '';
    const cleanHeaderName = (config.headerName || '').trim();
    if (!cleanHeaderName) {
      nameFieldInner = `<span class="meta-line"></span>`;
    } else if (config.traceHeaderName) {
      const chars = Array.from(cleanHeaderName).filter((c) => c.trim() !== '');
      const miniBoxes = chars.map((ch) => {
        if (window.WorksheetData.isChineseChar(ch)) {
          const miniSvg = buildChineseCellSvg(ch, 32, {
            gridType: 'tian',
            traceStyle: config.traceStyle,
            traceOpacity: config.traceOpacity,
            showStartDot: config.showStartDot,
            showStrokeOrder: false
          }, { isModel: false, isTraced: true });
          return `<span class="header-name-cell">${miniSvg}</span>`;
        }
        return `<span class="header-name-cell" style="display:inline-grid;place-items:center;color:rgba(100,116,139,${config.traceOpacity + 0.15});font-family:var(--font-en);font-weight:700;">${escapeXml(ch)}</span>`;
      }).join('');
      nameFieldInner = `<span class="header-name-boxes">${miniBoxes}</span>`;
    } else {
      nameFieldInner = `<span class="meta-line" style="font-family:var(--font-kaiti);font-size:1.15rem;">${escapeXml(cleanHeaderName)}</span>`;
    }

    // 日期欄處理
    let dateFieldHtml = '';
    if (config.showDate) {
      const now = new Date();
      const datePlaceholder = `${now.getFullYear()} / ___ / ___`;
      dateFieldHtml = `
        <div class="meta-field">
          <span>日期：</span>
          <span class="meta-line meta-date-line">${datePlaceholder}</span>
        </div>
      `;
    }

    return `
      <header class="sheet-header">
        <div class="sheet-title-wrap">
          <span class="sheet-title-icon">🌈</span>
          <h2 class="sheet-title">${titleText}</h2>
        </div>
        <div class="sheet-meta">
          ${dateFieldHtml}
          <div class="meta-field">
            <span>姓名：</span>
            ${nameFieldInner}
          </div>
        </div>
      </header>
    `;
  }

  /**
   * 產生頁尾互動塗色與好棒蓋章獎勵區 HTML
   */
  function buildSheetFooterHtml(config) {
    if (config.rewardType === 'none') return '';

    let leftContent = '';
    if (config.rewardType === 'stars') {
      let stars = '';
      for (let i = 0; i < 5; i++) {
        stars += `
          <svg class="reward-star-svg" viewBox="0 0 24 24" xmlns="${SVG_NS}" title="完成後塗滿星星或點一下點亮！">
            <path d="M12 2.4l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.3l-5.9 3.1 1.2-6.5-4.8-4.6 6.6-.9L12 2.4z" fill="#ffffff" stroke="#475569" stroke-width="1.6" stroke-linejoin="round" />
          </svg>
        `;
      }
      leftContent = `
        <div class="reward-box">
          <span>🌟 完成後幫星星塗上顏色（或點一下點亮）：</span>
          <div class="reward-items">${stars}</div>
        </div>
      `;
    } else if (config.rewardType === 'animals') {
      leftContent = `
        <div class="reward-box">
          <span>🦁 小動物為你加油！完成一項圈起來：</span>
          <div class="reward-items" style="font-size:1.35rem; letter-spacing:4px;">🐣 🐰 🐻 🐘 🦄</div>
        </div>
      `;
    } else if (config.rewardType === 'mood') {
      leftContent = `
        <div class="reward-box">
          <span>😊 今天練習的心情（圈起來）：</span>
          <div class="reward-items" style="font-size:0.9rem; gap:12px;">
            <span>😄 超開心</span>
            <span>🙂 很認真</span>
            <span>💪 繼續加油</span>
          </div>
        </div>
      `;
    }

    return `
      <footer class="sheet-footer">
        ${leftContent}
        <div class="stamp-box">
          <span>好棒蓋章區：</span>
          <div class="stamp-circle" title="點擊蓋好棒章">蓋章</div>
        </div>
      </footer>
    `;
  }

  /**
   * 根據目前設定產生所有練習列區塊陣列 [{ html, height }, ...]
   */
  function generateAllRowBlocks(config) {
    const baseCellPx = CELL_SIZE_MAP[config.cellSize] || 84;
    const headerH = 62;
    const footerH = config.rewardType === 'none' ? 0 : 62;
    const availBodyH = TOTAL_INNER_HEIGHT_PX - headerH - footerH;

    const blocks = [];

    // 模式 1：基礎運筆線條
    if (config.mode === 'prewriting') {
      const selectedPatterns = window.StrokeLibrary.PREWRITING_PATTERNS.filter((p) =>
        config.selectedPrewritingIds.includes(p.id)
      );
      const list = selectedPatterns.length > 0 ? selectedPatterns : [window.StrokeLibrary.PREWRITING_PATTERNS[0]];

      // 自動填滿整張 A4 練習頁，讓小朋友練得過癮
      const estRowH = baseCellPx + 11;
      const targetRows = Math.max(list.length, Math.floor(availBodyH / estRowH));
      for (let i = 0; i < targetRows; i++) {
        const pat = list[i % list.length];
        blocks.push(buildPrewritingRowBlock(pat, baseCellPx, config));
      }
      return { blocks, availBodyH };
    }

    // 模式 2：專屬「練習寫自己的名字」
    if (config.mode === 'name') {
      const rawName = (config.childName || '王小美').trim();
      const cnChars = Array.from(rawName).filter((ch) => window.WorksheetData.isChineseChar(ch));
      const enFromMain = rawName.replace(/[\u4e00-\u9fff\u3400-\u4dbf\s]/g, '');
      const enName = (config.englishNickname || enFromMain || '').trim();

      const cnItems = cnChars.map((ch, idx) => ({
        char: ch,
        isSurname: idx === 0,
        zhuyin: window.WorksheetData.getCharZhuyin(ch, {
          isSurname: idx === 0,
          overrides: config.zhuyinOverrides
        })
      }));

      // 輔助函式：產生「整組完整名字連寫列」（如：王小美 王小美）
      const buildFullNameComboBlock = () => {
        const showZhuyinSide = config.showZhuyin;
        const rawSideW = showZhuyinSide ? Math.round(baseCellPx * 0.34) : 0;
        const cols = Math.max(cnItems.length, Math.floor(INNER_WIDTH_PX / (baseCellPx + rawSideW)));
        const seq = [];
        const groupsFit = Math.max(1, Math.floor(cols / cnItems.length));
        for (let g = 0; g < groupsFit; g++) {
          cnItems.forEach((it) => seq.push(it));
        }
        seq.isGroupRepeat = true;
        seq.groupLen = cnItems.length;
        return buildChineseOrZhuyinRowBlock(seq, 'chinese', baseCellPx, config);
      };

      if (cnItems.length > 0) {
        if (config.nameLayout === 'char_then_full') {
          // 先逐字各練 1～2 行（附分步筆順），最後 2 行完整連寫名字
          const repeatPerChar = cnItems.length <= 2 ? 2 : 1;
          cnItems.forEach((it) => {
            for (let r = 0; r < repeatPerChar; r++) {
              blocks.push(buildChineseOrZhuyinRowBlock([it], 'chinese', baseCellPx, config));
            }
          });
          // 補滿剩餘空間為「完整名字連寫列」（若有英文小名則預留 2 行給英文四線格）
          const reserveForEn = enName ? (baseCellPx + 11) * 2 : 0;
          let usedH = blocks.reduce((acc, b) => acc + b.height, 0);
          let comboAdded = 0;
          while (comboAdded < 2 || usedH + (baseCellPx + 11) <= availBodyH - reserveForEn) {
            const blk = buildFullNameComboBlock();
            if (comboAdded >= 1 && usedH + blk.height > availBodyH - reserveForEn) break;
            blocks.push(blk);
            usedH += blk.height;
            comboAdded++;
            if (comboAdded > 10) break;
          }
        } else if (config.nameLayout === 'full_repeat') {
          const reserveForEn = enName ? (baseCellPx + 11) * 2 : 0;
          let usedH = 0;
          while (usedH + (baseCellPx + 11) <= availBodyH - reserveForEn) {
            const blk = buildFullNameComboBlock();
            blocks.push(blk);
            usedH += blk.height;
            if (blocks.length > 14) break;
          }
        } else {
          // char_only: 每個字放大練習 2 行
          cnItems.forEach((it) => {
            blocks.push(buildChineseOrZhuyinRowBlock([it], 'chinese', baseCellPx, config));
            blocks.push(buildChineseOrZhuyinRowBlock([it], 'chinese', baseCellPx, config));
          });
        }
      }

      // 若有填寫英文小名 (如 Amy / Leo)，自動在下方加上英文四線格！
      if (enName) {
        blocks.push(buildEnglishRowBlock([enName], baseCellPx, config));
        blocks.push(buildEnglishRowBlock([enName], baseCellPx, config));
      }

      return { blocks, availBodyH };
    }

    // 模式 3：注音符號練習
    if (config.mode === 'zhuyin') {
      const syms = Array.from(config.zhuyinText || 'ㄅㄆㄇㄈ').filter((ch) =>
        window.WorksheetData.isZhuyinChar(ch)
      );
      const items = (syms.length > 0 ? syms : ['ㄅ', 'ㄆ', 'ㄇ', 'ㄈ']).map((ch) => ({ char: ch, zhuyin: '' }));

      if (config.rowFillMode === 'repeat') {
        items.forEach((it) => {
          blocks.push(buildChineseOrZhuyinRowBlock([it], 'zhuyin', baseCellPx, config));
        });
      } else {
        const cols = Math.max(3, Math.floor(INNER_WIDTH_PX / baseCellPx));
        for (let i = 0; i < items.length; i += cols) {
          blocks.push(buildChineseOrZhuyinRowBlock(items.slice(i, i + cols), 'zhuyin', baseCellPx, config));
        }
      }
      return { blocks, availBodyH };
    }

    // 模式 4：國字練習
    if (config.mode === 'chinese') {
      const chars = Array.from(config.chineseText || '一二三').filter((ch) => ch.trim() !== '');
      const items = (chars.length > 0 ? chars : ['一', '二', '三']).map((ch) => ({
        char: ch,
        zhuyin: window.WorksheetData.getCharZhuyin(ch, { overrides: config.zhuyinOverrides })
      }));

      if (config.rowFillMode === 'repeat') {
        items.forEach((it) => {
          blocks.push(buildChineseOrZhuyinRowBlock([it], 'chinese', baseCellPx, config));
        });
      } else {
        const rawSideW = config.showZhuyin ? Math.round(baseCellPx * 0.34) : 0;
        const cols = Math.max(3, Math.floor(INNER_WIDTH_PX / (baseCellPx + rawSideW)));
        for (let i = 0; i < items.length; i += cols) {
          blocks.push(buildChineseOrZhuyinRowBlock(items.slice(i, i + cols), 'chinese', baseCellPx, config));
        }
      }
      return { blocks, availBodyH };
    }

    // 模式 5：英文字母與單字四線格
    if (config.mode === 'english') {
      const raw = (config.englishText || 'ABCDEFGH').trim();
      let tokens = [];
      if (raw.includes(' ')) {
        tokens = raw.split(/\s+/).map((t) => t.replace(/[^A-Za-z]/g, '')).filter(Boolean);
      } else {
        tokens = Array.from(raw).filter((c) => /[A-Za-z]/.test(c));
      }
      if (tokens.length === 0) tokens = ['A', 'B', 'C'];

      if (config.rowFillMode === 'repeat') {
        tokens.forEach((tk) => {
          blocks.push(buildEnglishRowBlock([tk], baseCellPx, config));
        });
      } else {
        const sampleLen = Math.max(1, ...tokens.map((t) => t.length));
        const rawUnitW = Math.round(baseCellPx * (0.72 * sampleLen + 0.25));
        const cols = Math.max(2, Math.floor(INNER_WIDTH_PX / rawUnitW));
        for (let i = 0; i < tokens.length; i += cols) {
          blocks.push(buildEnglishRowBlock(tokens.slice(i, i + cols), baseCellPx, config));
        }
      }
      return { blocks, availBodyH };
    }

    // 模式 6：數字與數量點點練習
    if (config.mode === 'number') {
      const raw = (config.numberText || '1 2 3 4 5').trim();
      let tokens = [];
      if (raw.includes(' ')) {
        tokens = raw.split(/\s+/).map((t) => t.replace(/[^\d]/g, '')).filter(Boolean);
      } else {
        tokens = Array.from(raw).filter((c) => /\d/.test(c));
      }
      if (tokens.length === 0) tokens = ['1', '2', '3', '4', '5'];

      if (config.rowFillMode === 'repeat') {
        tokens.forEach((tk) => {
          blocks.push(buildNumberRowBlock([tk], baseCellPx, config));
        });
      } else {
        const maxDigits = Math.max(1, ...tokens.map((t) => t.length));
        const rawUnitW = Math.round(baseCellPx * (maxDigits === 1 ? 1 : 0.78 * maxDigits + 0.22));
        const cols = Math.max(3, Math.floor(INNER_WIDTH_PX / rawUnitW));
        for (let i = 0; i < tokens.length; i += cols) {
          blocks.push(buildNumberRowBlock(tokens.slice(i, i + cols), baseCellPx, config));
        }
      }
      return { blocks, availBodyH };
    }

    return { blocks, availBodyH };
  }

  /**
   * 將所有練習列自動分頁並渲染至容器
   */
  function renderSheets(containerEl, config) {
    const { blocks, availBodyH } = generateAllRowBlocks(config);

    // 依每頁可用高度自動分頁
    const pages = [];
    let currentPage = [];
    let currentH = 0;

    blocks.forEach((blk) => {
      if (currentPage.length > 0 && currentH + blk.height > availBodyH) {
        pages.push(currentPage);
        currentPage = [blk];
        currentH = blk.height;
      } else {
        currentPage.push(blk);
        currentH += blk.height;
      }
    });
    if (currentPage.length > 0 || pages.length === 0) {
      pages.push(currentPage);
    }

    const footerHtml = buildSheetFooterHtml(config);
    const sheetsHtml = pages.map((pageBlocks, idx) => {
      const headerHtml = buildSheetHeaderHtml(config, idx, pages.length);
      const bodyHtml = pageBlocks.map((b) => b.html).join('');
      return `
        <article class="a4-sheet" data-page="${idx + 1}">
          <canvas class="drawing-canvas"></canvas>
          ${headerHtml}
          <div class="sheet-body">${bodyHtml}</div>
          ${footerHtml}
        </article>
      `;
    }).join('');

    containerEl.innerHTML = sheetsHtml;
    return pages.length;
  }

  return {
    renderSheets
  };
})();
