/* ==========================================================================
   app.js - 應用程式狀態管理、事件綁定、語音朗讀、動態筆順教室與獎勵特效
   ========================================================================== */

(() => {
  const state = {
    mode: 'prewriting', // prewriting | name | zhuyin | chinese | english | number
    selectedPrewritingIds: window.StrokeLibrary.PREWRITING_PATTERNS.map((p) => p.id),
    childName: '王小美',
    nameLayout: 'char_then_full',
    englishNickname: '',
    zhuyinText: 'ㄅㄆㄇㄈㄉㄊㄋㄌㄍㄎㄏ',
    chineseText: '一二三四五六七八九十',
    englishText: 'ABCDEFGH',
    numberText: '1 2 3 4 5',
    showCountDots: true,

    cellSize: 'lg',
    gridType: 'auto',
    rowFillMode: 'repeat',
    traceStyle: 'dashed',
    traceCount: 10,
    traceOpacity: 0.35,
    showStartDot: true,
    showStrokeOrder: true,
    showZhuyin: true,
    firstSolid: true,

    sheetTitle: '快樂運筆練習單',
    headerName: '王小美',
    traceHeaderName: true,
    showDate: true,
    rewardType: 'stars',

    zhuyinOverrides: {},
    touchMode: false
  };

  // DOM 參照
  const sheetsContainer = document.getElementById('sheetsContainer');
  const pageCountHint = document.getElementById('pageCountHint');
  const touchToolbar = document.getElementById('touchToolbar');
  const btnToggleTouchMode = document.getElementById('btnToggleTouchMode');
  const touchModeLabel = document.getElementById('touchModeLabel');

  let activeWriterInstance = null;
  let currentModalChar = '';
  let renderTimer = null;

  /* ---------- 初始化子元件 ---------- */
  function initPrewritingChecklist() {
    const box = document.getElementById('prewritingCheckboxes');
    if (!box) return;
    box.innerHTML = window.StrokeLibrary.PREWRITING_PATTERNS.map((p) => {
      const checked = state.selectedPrewritingIds.includes(p.id) ? 'checked' : '';
      return `
        <label class="pattern-item">
          <input type="checkbox" value="${p.id}" ${checked} />
          <span>${p.startIcon} ${p.name}</span>
        </label>
      `;
    }).join('');

    box.addEventListener('change', () => {
      const checkedIds = Array.from(box.querySelectorAll('input[type="checkbox"]:checked')).map((el) => el.value);
      state.selectedPrewritingIds = checkedIds;
      scheduleRender();
    });
  }

  function initZhuyinQuickPicker() {
    const picker = document.getElementById('zhuyinQuickPicker');
    const zhuyinInput = document.getElementById('zhuyinInput');
    if (!picker || !zhuyinInput) return;

    picker.innerHTML = Array.from(window.WorksheetData.ALL_ZHUYIN)
      .map((sym) => `<button type="button" class="char-key" data-sym="${sym}" title="加入 ${sym}">${sym}</button>`)
      .join('');

    picker.addEventListener('click', (e) => {
      const btn = e.target.closest('.char-key');
      if (!btn) return;
      const sym = btn.dataset.sym;
      zhuyinInput.value += sym;
      state.zhuyinText = zhuyinInput.value;
      speakText(window.WorksheetData.ZHUYIN_SPEECH[sym] || sym, 'zh-TW');
      scheduleRender();
    });
  }

  /**
   * 動態更新國字/姓名的「破音字注音微調欄位」
   */
  function refreshZhuyinOverrideEditor(targetBoxId, rawText, treatFirstAsSurname) {
    const box = document.getElementById(targetBoxId);
    if (!box) return;

    const chars = Array.from(rawText || '').filter((ch) => window.WorksheetData.isChineseChar(ch));
    const uniqueChars = [];
    chars.forEach((ch, idx) => {
      if (!uniqueChars.some((u) => u.char === ch)) {
        uniqueChars.push({ char: ch, isSurname: treatFirstAsSurname && idx === 0 });
      }
    });

    if (uniqueChars.length === 0) {
      box.innerHTML = `<p class="zhuyin-override-title">輸入中文字後，此處可手動微調破音字注音。</p>`;
      return;
    }

    const pills = uniqueChars.slice(0, 14).map(({ char, isSurname }) => {
      const zy = window.WorksheetData.getCharZhuyin(char, {
        isSurname,
        overrides: state.zhuyinOverrides
      });
      return `
        <div class="zhuyin-edit-item">
          <span class="zhuyin-edit-char">${char}</span>
          <input type="text" class="zhuyin-edit-input" data-char="${char}" value="${zy}" placeholder="注音" title="可手動修改「${char}」的注音（含聲調 ˊ ˇ ˋ ˙）" />
        </div>
      `;
    }).join('');

    box.innerHTML = `
      <div class="zhuyin-override-title">💡 自動配對注音（遇到破音姓氏或特殊讀音可直接點擊修改）：</div>
      <div class="zhuyin-pills">${pills}</div>
    `;

    box.querySelectorAll('.zhuyin-edit-input').forEach((inp) => {
      inp.addEventListener('input', () => {
        const ch = inp.dataset.char;
        const val = inp.value.trim();
        if (val) {
          state.zhuyinOverrides[ch] = val;
        } else {
          delete state.zhuyinOverrides[ch];
        }
        scheduleRender();
      });
    });
  }

  /* ---------- 渲染排程 ---------- */
  function scheduleRender() {
    if (renderTimer) cancelAnimationFrame(renderTimer);
    renderTimer = requestAnimationFrame(() => {
      const totalPages = window.WorksheetGenerator.renderSheets(sheetsContainer, state);
      window.DrawingManager.initCanvases(sheetsContainer);
      pageCountHint.textContent = `📄 目前共 ${totalPages} 頁 A4 標準字帖（列印時請確認邊界設為「無」並勾選「背景圖形」）`;
    });
  }

  /* ---------- 模式切換與預設標題同步 ---------- */
  const MODE_DEFAULT_TITLES = {
    prewriting: '快樂運筆練習單',
    name: '練習寫我的名字',
    zhuyin: 'ㄅㄆㄇ注音練習單',
    chinese: '幼幼國字描紅練習',
    english: 'ABC 英文四線格練習',
    number: '123 數字與數量練習'
  };

  function switchMode(newMode) {
    const prevDefaultTitle = MODE_DEFAULT_TITLES[state.mode];
    state.mode = newMode;

    document.querySelectorAll('.mode-tab').forEach((btn) => {
      const active = btn.dataset.mode === newMode;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });

    document.querySelectorAll('.mode-panel').forEach((panel) => {
      panel.classList.toggle('hidden', panel.id !== `panel-${newMode}`);
    });

    const titleInput = document.getElementById('sheetTitleInput');
    if (titleInput && (titleInput.value === prevDefaultTitle || !titleInput.value.trim())) {
      titleInput.value = MODE_DEFAULT_TITLES[newMode];
      state.sheetTitle = titleInput.value;
    }

    if (newMode === 'name') {
      refreshZhuyinOverrideEditor('nameZhuyinEditor', state.childName, true);
    } else if (newMode === 'chinese') {
      refreshZhuyinOverrideEditor('chineseZhuyinEditor', state.chineseText, false);
    }

    scheduleRender();
  }

  /* ---------- 語音朗讀 (Web Speech API) ---------- */
  function speakText(text, lang = 'zh-TW') {
    if (!('speechSynthesis' in window) || !text) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = lang;
    utter.rate = 0.85; // 放慢語速適合學齡前幼兒跟讀
    utter.pitch = 1.08;
    window.speechSynthesis.speak(utter);
  }

  function speakCurrentSheetSummary() {
    if (state.mode === 'name') {
      speakText(`小朋友好，我們一起來練習寫你的名字：${state.childName}`, 'zh-TW');
    } else if (state.mode === 'prewriting') {
      speakText('跟著紅色的起點圓點，慢慢把線條描起來吧！', 'zh-TW');
    } else if (state.mode === 'zhuyin') {
      const syms = Array.from(state.zhuyinText).filter((s) => window.WorksheetData.isZhuyinChar(s)).slice(0, 12);
      const phonetic = syms.map((s) => window.WorksheetData.ZHUYIN_SPEECH[s] || s).join('，');
      speakText(phonetic, 'zh-TW');
    } else if (state.mode === 'chinese') {
      speakText(state.chineseText.slice(0, 16).split('').join('，'), 'zh-TW');
    } else if (state.mode === 'english') {
      speakText(state.englishText.slice(0, 26).split('').join(', '), 'en-US');
    } else if (state.mode === 'number') {
      speakText(state.numberText, 'zh-TW');
    }
  }

  /* ---------- 國字筆順動畫與互動描寫彈窗 ---------- */
  function openStrokeModal(char, zhuyin) {
    currentModalChar = char;
    const modal = document.getElementById('strokeModal');
    const titleEl = document.getElementById('modalCharTitle');
    const zyEl = document.getElementById('modalZhuyinBadge');
    const metaEl = document.getElementById('modalStrokeCount');
    const feedbackEl = document.getElementById('modalQuizFeedback');
    const target = document.getElementById('hanziWriterTarget');

    modal.classList.remove('hidden');
    titleEl.textContent = `「${char}」筆順動畫小教室`;
    zyEl.textContent = zhuyin ? `注音：${zhuyin}` : '';
    feedbackEl.textContent = '';
    target.innerHTML = '';

    speakText(char, 'zh-TW');

    if (window.HanziWriter && typeof window.HanziWriter.create === 'function') {
      const data = window.StrokeLibrary.getHanziData(char);
      metaEl.textContent = data && data.strokes ? `總筆畫：共 ${data.strokes.length} 畫` : '載入筆順動畫中...';

      activeWriterInstance = window.HanziWriter.create(target, char, {
        width: 200,
        height: 200,
        padding: 12,
        showOutline: true,
        strokeAnimationSpeed: 0.9,
        delayBetweenStrokes: 260,
        strokeColor: '#1e293b',
        radicalColor: '#ea580c',
        outlineColor: '#cbd5e1',
        drawingWidth: 22,
        onLoadCharDataSuccess(loadedData) {
          metaEl.textContent = `總筆畫：共 ${loadedData.strokes.length} 畫`;
          activeWriterInstance.animateCharacter();
        }
      });
    } else {
      target.innerHTML = `<span style="font-family:var(--font-kaiti);font-size:130px;color:#1e293b;">${char}</span>`;
      metaEl.textContent = '目前為離線模式，顯示標準楷體字形';
    }
  }

  /* ---------- 完成練習慶祝紙花與蓋好棒章 ---------- */
  function triggerCelebration() {
    // 自動點亮所有星星並蓋上「超棒！」紅印章
    document.querySelectorAll('.reward-star-svg').forEach((el) => el.classList.add('colored'));
    document.querySelectorAll('.stamp-circle').forEach((el) => {
      el.classList.add('stamped');
      el.textContent = '超棒👍';
    });

    speakText('哇！你寫得好認真，超級棒喔！', 'zh-TW');

    const container = document.getElementById('confettiContainer');
    if (!container) return;
    const colors = ['#ef4444', '#f59e0b', '#10b981', '#3b82f6', '#8b5cf6', '#ec4899'];
    for (let i = 0; i < 48; i++) {
      const piece = document.createElement('div');
      piece.className = 'confetti-piece';
      piece.style.left = `${Math.random() * 100}vw`;
      piece.style.background = colors[i % colors.length];
      piece.style.animationDelay = `${(Math.random() * 0.6).toFixed(2)}s`;
      piece.style.animationDuration = `${(1.8 + Math.random() * 1.1).toFixed(2)}s`;
      container.appendChild(piece);
      setTimeout(() => piece.remove(), 3200);
    }
  }

  /* ---------- 切換螢幕描寫模式 ---------- */
  function toggleTouchMode(forceState) {
    state.touchMode = typeof forceState === 'boolean' ? forceState : !state.touchMode;
    document.body.classList.toggle('touch-mode-active', state.touchMode);
    touchToolbar.classList.toggle('hidden', !state.touchMode);
    btnToggleTouchMode.classList.toggle('active-mode', state.touchMode);
    touchModeLabel.textContent = state.touchMode ? '返回字帖設定' : '進入螢幕描寫模式';

    // 版面寬度改變後重新校準畫布座標
    setTimeout(() => {
      window.DrawingManager.initCanvases(sheetsContainer);
    }, 60);
  }

  /* ---------- 綁定所有 UI 控制事件 ---------- */
  function bindEvents() {
    // 1. 模式切換 Tabs
    document.querySelectorAll('.mode-tab').forEach((tab) => {
      tab.addEventListener('click', () => switchMode(tab.dataset.mode));
    });

    // 2. 運筆線條快速分類按鈕
    document.querySelectorAll('[data-prewriting-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-prewriting-preset]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        const group = btn.dataset.prewritingPreset;
        state.selectedPrewritingIds = window.StrokeLibrary.PREWRITING_PATTERNS
          .filter((p) => p.groups.includes(group))
          .map((p) => p.id);

        document.querySelectorAll('#prewritingCheckboxes input[type="checkbox"]').forEach((chk) => {
          chk.checked = state.selectedPrewritingIds.includes(chk.value);
        });
        scheduleRender();
      });
    });

    // 3. 通用範本 Chip 按鈕
    document.querySelectorAll('[data-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const parent = btn.closest('.preset-row');
        if (parent) parent.querySelectorAll('.chip-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');

        const key = btn.dataset.preset;
        const val = window.WorksheetData.PRESETS[key] || '';

        if (key.startsWith('zhuyin_')) {
          document.getElementById('zhuyinInput').value = val;
          state.zhuyinText = val;
        } else if (key.startsWith('cn_')) {
          document.getElementById('chineseInput').value = val;
          state.chineseText = val;
          refreshZhuyinOverrideEditor('chineseZhuyinEditor', val, false);
        } else if (key.startsWith('en_')) {
          document.getElementById('englishInput').value = val;
          state.englishText = val;
        } else if (key.startsWith('num_')) {
          document.getElementById('numberInput').value = val;
          state.numberText = val;
        }
        scheduleRender();
      });
    });

    // 4. 各文字輸入框即時連動
    const childNameInput = document.getElementById('childNameInput');
    const headerNameInput = document.getElementById('headerNameInput');

    childNameInput.addEventListener('input', () => {
      state.childName = childNameInput.value;
      // 貼心同步至右上角姓名欄
      headerNameInput.value = childNameInput.value;
      state.headerName = childNameInput.value;
      refreshZhuyinOverrideEditor('nameZhuyinEditor', state.childName, true);
      scheduleRender();
    });

    document.getElementById('btnSpeakName').addEventListener('click', () => {
      speakText(state.childName || '小朋友', 'zh-TW');
    });

    document.getElementById('namePracticeLayout').addEventListener('change', (e) => {
      state.nameLayout = e.target.value;
      scheduleRender();
    });

    document.getElementById('englishNicknameInput').addEventListener('input', (e) => {
      state.englishNickname = e.target.value;
      scheduleRender();
    });

    document.getElementById('zhuyinInput').addEventListener('input', (e) => {
      state.zhuyinText = e.target.value;
      scheduleRender();
    });

    document.getElementById('chineseInput').addEventListener('input', (e) => {
      state.chineseText = e.target.value;
      refreshZhuyinOverrideEditor('chineseZhuyinEditor', state.chineseText, false);
      scheduleRender();
    });

    document.getElementById('englishInput').addEventListener('input', (e) => {
      state.englishText = e.target.value;
      scheduleRender();
    });

    document.getElementById('numberInput').addEventListener('input', (e) => {
      state.numberText = e.target.value;
      scheduleRender();
    });

    document.getElementById('chkShowCountDots').addEventListener('change', (e) => {
      state.showCountDots = e.target.checked;
      scheduleRender();
    });

    // 5. 格線、描紅比例與輔助設定
    document.getElementById('cellSizeSelect').addEventListener('change', (e) => {
      state.cellSize = e.target.value;
      scheduleRender();
    });

    document.getElementById('gridTypeSelect').addEventListener('change', (e) => {
      state.gridType = e.target.value;
      scheduleRender();
    });

    document.getElementById('rowFillMode').addEventListener('change', (e) => {
      state.rowFillMode = e.target.value;
      scheduleRender();
    });

    document.getElementById('traceStyleSelect').addEventListener('change', (e) => {
      state.traceStyle = e.target.value;
      scheduleRender();
    });

    const traceCountRange = document.getElementById('traceCountRange');
    const traceCountBadge = document.getElementById('traceCountBadge');
    traceCountRange.addEventListener('input', () => {
      const v = Number(traceCountRange.value);
      state.traceCount = v;
      traceCountBadge.textContent = v >= 10 ? '全部描紅（學齡前推薦）' : `前 ${v} 格描紅＋後空白練習`;
      scheduleRender();
    });

    const traceOpacityRange = document.getElementById('traceOpacityRange');
    const traceOpacityBadge = document.getElementById('traceOpacityBadge');
    traceOpacityRange.addEventListener('input', () => {
      const pct = Number(traceOpacityRange.value);
      state.traceOpacity = pct / 100;
      const desc = pct <= 25 ? '極淺' : pct <= 45 ? '適中' : '明顯';
      traceOpacityBadge.textContent = `${pct}% ${desc}`;
      scheduleRender();
    });

    document.getElementById('chkStartDot').addEventListener('change', (e) => {
      state.showStartDot = e.target.checked;
      scheduleRender();
    });
    document.getElementById('chkStrokeOrder').addEventListener('change', (e) => {
      state.showStrokeOrder = e.target.checked;
      scheduleRender();
    });
    document.getElementById('chkShowZhuyin').addEventListener('change', (e) => {
      state.showZhuyin = e.target.checked;
      scheduleRender();
    });
    document.getElementById('chkFirstSolid').addEventListener('change', (e) => {
      state.firstSolid = e.target.checked;
      scheduleRender();
    });

    // 6. 頁首與獎勵區
    document.getElementById('sheetTitleInput').addEventListener('input', (e) => {
      state.sheetTitle = e.target.value;
      scheduleRender();
    });
    headerNameInput.addEventListener('input', (e) => {
      state.headerName = e.target.value;
      scheduleRender();
    });
    document.getElementById('chkTraceHeaderName').addEventListener('change', (e) => {
      state.traceHeaderName = e.target.checked;
      scheduleRender();
    });
    document.getElementById('chkShowDate').addEventListener('change', (e) => {
      state.showDate = e.target.checked;
      scheduleRender();
    });
    document.getElementById('rewardTypeSelect').addEventListener('change', (e) => {
      state.rewardType = e.target.value;
      scheduleRender();
    });

    // 7. 頂部列印、存圖與螢幕描寫切換
    document.getElementById('btnPrint').addEventListener('click', () => {
      window.print();
    });

    document.getElementById('btnDownloadImage').addEventListener('click', () => {
      const firstSheet = sheetsContainer.querySelector('.a4-sheet');
      const safeTitle = (state.sheetTitle || '幼幼字帖').replace(/[\\/:*?"<>|]/g, '');
      window.DrawingManager.exportFirstSheetAsPng(firstSheet, `${safeTitle}.png`);
    });

    btnToggleTouchMode.addEventListener('click', () => toggleTouchMode());
    document.getElementById('btnExitTouch').addEventListener('click', () => toggleTouchMode(false));

    // 8. 觸控描寫畫筆工具列事件
    document.querySelectorAll('.color-swatch').forEach((sw) => {
      sw.addEventListener('click', () => {
        document.querySelectorAll('.color-swatch').forEach((s) => s.classList.remove('active'));
        document.getElementById('btnEraser').classList.remove('active');
        sw.classList.add('active');
        window.DrawingManager.setColor(sw.dataset.color);
      });
    });

    document.querySelectorAll('.size-btn').forEach((sb) => {
      sb.addEventListener('click', () => {
        document.querySelectorAll('.size-btn').forEach((b) => b.classList.remove('active'));
        sb.classList.add('active');
        window.DrawingManager.setSize(sb.dataset.size);
      });
    });

    const btnEraser = document.getElementById('btnEraser');
    btnEraser.addEventListener('click', () => {
      const next = !btnEraser.classList.contains('active');
      btnEraser.classList.toggle('active', next);
      if (next) {
        document.querySelectorAll('.color-swatch').forEach((s) => s.classList.remove('active'));
      }
      window.DrawingManager.setEraser(next);
    });

    document.getElementById('btnUndo').addEventListener('click', () => {
      window.DrawingManager.undoLast();
    });

    document.getElementById('btnClearCanvas').addEventListener('click', () => {
      window.DrawingManager.clearAll();
    });

    document.getElementById('btnSpeakSheet').addEventListener('click', speakCurrentSheetSummary);
    document.getElementById('btnCelebrate').addEventListener('click', triggerCelebration);

    // 9. 字帖內部互動點擊（在非畫筆模式下：點國字開筆順動畫、點英數唸發音、點星星塗色）
    sheetsContainer.addEventListener('click', (e) => {
      if (state.touchMode) return;

      const star = e.target.closest('.reward-star-svg');
      if (star) {
        star.classList.toggle('colored');
        return;
      }

      const stamp = e.target.closest('.stamp-circle');
      if (stamp) {
        stamp.classList.toggle('stamped');
        stamp.textContent = stamp.classList.contains('stamped') ? '超棒👍' : '蓋章';
        return;
      }

      const unit = e.target.closest('.practice-unit');
      if (!unit) return;
      if (unit.dataset.hanzi) {
        openStrokeModal(unit.dataset.hanzi, unit.dataset.zhuyin || '');
      } else if (unit.dataset.speak) {
        const txt = unit.dataset.speak;
        if (/[A-Za-z]/.test(txt)) {
          speakText(txt, 'en-US');
        } else if (window.WorksheetData.isZhuyinChar(txt)) {
          speakText(window.WorksheetData.ZHUYIN_SPEECH[txt] || txt, 'zh-TW');
        } else {
          speakText(txt, 'zh-TW');
        }
      }
    });

    // 10. 筆順彈窗按鈕
    const modal = document.getElementById('strokeModal');
    const feedbackEl = document.getElementById('modalQuizFeedback');
    document.getElementById('btnCloseModal').addEventListener('click', () => modal.classList.add('hidden'));
    modal.addEventListener('click', (e) => {
      if (e.target === modal) modal.classList.add('hidden');
    });

    document.getElementById('btnReplayStroke').addEventListener('click', () => {
      feedbackEl.textContent = '';
      if (activeWriterInstance) activeWriterInstance.animateCharacter();
    });

    document.getElementById('btnQuizStroke').addEventListener('click', () => {
      if (!activeWriterInstance) return;
      feedbackEl.textContent = '請直接在左邊方框裡照著筆畫順序描寫看看喔！';
      activeWriterInstance.quiz({
        showHintAfterMisses: 2,
        highlightOnComplete: true,
        onComplete() {
          feedbackEl.textContent = '🎉 太棒了！筆順完全正確喔！';
          speakText('太棒了，筆順完全正確！', 'zh-TW');
        }
      });
    });

    document.getElementById('btnSpeakModalChar').addEventListener('click', () => {
      if (currentModalChar) speakText(currentModalChar, 'zh-TW');
    });
  }

  /* ---------- 啟動初始化 ---------- */
  function bootstrap() {
    initPrewritingChecklist();
    initZhuyinQuickPicker();
    bindEvents();

    // 當非同步漢字筆順載入完成時自動重繪字帖，補齊精準中心虛線與分步筆順
    window.StrokeLibrary.setOnHanziLoaded(() => {
      scheduleRender();
    });

    // 初次渲染 + 待外部 CDN 腳本 (defer) 就緒後再刷一次確保拼音與筆順完整套用
    scheduleRender();
    window.addEventListener('load', () => {
      scheduleRender();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
  } else {
    bootstrap();
  }
})();
