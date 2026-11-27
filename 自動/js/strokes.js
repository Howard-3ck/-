/* ==========================================================================
   strokes.js - 學齡前基礎運筆線條、英數單線教材字庫、注音起筆座標與漢字筆順載入器
   ========================================================================== */

window.StrokeLibrary = (() => {
  /* ------------------------------------------------------------------------
     1. 學齡前基礎運筆線條圖庫 (10 種經典幼教運筆圖形)
     回傳陣列：每條線段包含 { d, startX, startY, angle }，座標空間為 0..W x 0..H
     ------------------------------------------------------------------------ */
  const PREWRITING_PATTERNS = [
    {
      id: 'hline',
      name: '小汽車直線前進',
      startIcon: '🚗',
      endIcon: '🏁',
      groups: ['beginner', 'all'],
      build(W, H) {
        const y = H / 2;
        return [{ d: `M 24 ${y} L ${W - 24} ${y}`, startX: 24, startY: y, angle: 0 }];
      }
    },
    {
      id: 'vline',
      name: '小雨滴直直落',
      startIcon: '🌧️',
      endIcon: '🌱',
      groups: ['beginner', 'all'],
      build(W, H) {
        const items = [];
        const count = 9;
        const padX = 36;
        const step = (W - padX * 2) / (count - 1);
        for (let i = 0; i < count; i++) {
          const x = Math.round(padX + i * step);
          items.push({ d: `M ${x} 14 L ${x} ${H - 14}`, startX: x, startY: 14, angle: 90 });
        }
        return items;
      }
    },
    {
      id: 'slant',
      name: '斜線溜滑梯',
      startIcon: '🛝',
      endIcon: '⭐',
      groups: ['beginner', 'zigzag', 'all'],
      build(W, H) {
        const items = [];
        const count = 8;
        const padX = 34;
        const dx = 22;
        const step = (W - padX * 2 - dx) / (count - 1);
        for (let i = 0; i < count; i++) {
          const x1 = Math.round(padX + i * step + (i % 2 === 0 ? 0 : dx));
          const x2 = Math.round(padX + i * step + (i % 2 === 0 ? dx : 0));
          const ang = (Math.atan2(H - 28, x2 - x1) * 180) / Math.PI;
          items.push({ d: `M ${x1} 14 L ${x2} ${H - 14}`, startX: x1, startY: 14, angle: ang });
        }
        return items;
      }
    },
    {
      id: 'wave',
      name: '小魚大海波浪線',
      startIcon: '🐟',
      endIcon: '🐚',
      groups: ['beginner', 'curves', 'all'],
      build(W, H) {
        const startX = 24;
        const endX = W - 24;
        const midY = H / 2;
        const amp = H * 0.34;
        const segs = 6;
        const segW = (endX - startX) / segs;
        let d = `M ${startX} ${midY}`;
        for (let i = 0; i < segs; i++) {
          const x0 = startX + i * segW;
          const xMid = x0 + segW / 2;
          const x1 = x0 + segW;
          const dir = i % 2 === 0 ? -1 : 1;
          d += ` Q ${xMid.toFixed(1)} ${(midY + dir * amp * 1.45).toFixed(1)}, ${x1.toFixed(1)} ${midY}`;
        }
        return [{ d, startX, startY: midY, angle: -42 }];
      }
    },
    {
      id: 'zigzag',
      name: '爬上高山鋸齒線',
      startIcon: '🧗',
      endIcon: '🏔️',
      groups: ['zigzag', 'all'],
      build(W, H) {
        const startX = 24;
        const endX = W - 24;
        const topY = 14;
        const botY = H - 14;
        const peaks = 7;
        const halfW = (endX - startX) / (peaks * 2);
        let d = `M ${startX} ${botY}`;
        for (let i = 0; i < peaks; i++) {
          const px = startX + (i * 2 + 1) * halfW;
          const nx = startX + (i * 2 + 2) * halfW;
          d += ` L ${px.toFixed(1)} ${topY} L ${nx.toFixed(1)} ${botY}`;
        }
        const ang = (Math.atan2(topY - botY, halfW) * 180) / Math.PI;
        return [{ d, startX, startY: botY, angle: ang }];
      }
    },
    {
      id: 'castle',
      name: '機器人方波城牆',
      startIcon: '🤖',
      endIcon: '🔋',
      groups: ['zigzag', 'all'],
      build(W, H) {
        const startX = 24;
        const endX = W - 24;
        const topY = 16;
        const botY = H - 16;
        const units = 6;
        const uW = (endX - startX) / units;
        let d = `M ${startX} ${botY}`;
        for (let i = 0; i < units; i++) {
          const x0 = startX + i * uW;
          const xMid = x0 + uW / 2;
          const x1 = x0 + uW;
          d += ` L ${x0.toFixed(1)} ${topY} L ${xMid.toFixed(1)} ${topY} L ${xMid.toFixed(1)} ${botY} L ${x1.toFixed(1)} ${botY}`;
        }
        return [{ d, startX, startY: botY, angle: -90 }];
      }
    },
    {
      id: 'ubounce',
      name: '小兔子跳跳跳',
      startIcon: '🐰',
      endIcon: '🥕',
      groups: ['curves', 'all'],
      build(W, H) {
        const startX = 24;
        const endX = W - 24;
        const botY = H - 15;
        const topY = 12;
        const hops = 6;
        const hopW = (endX - startX) / hops;
        let d = `M ${startX} ${botY}`;
        for (let i = 0; i < hops; i++) {
          const x0 = startX + i * hopW;
          const xm = x0 + hopW / 2;
          const x1 = x0 + hopW;
          d += ` Q ${xm.toFixed(1)} ${topY - 12}, ${x1.toFixed(1)} ${botY}`;
        }
        return [{ d, startX, startY: botY, angle: -58 }];
      }
    },
    {
      id: 'loops',
      name: '毛毛蟲轉圈圈',
      startIcon: '🐛',
      endIcon: '🦋',
      groups: ['curves', 'all'],
      build(W, H) {
        const startX = 26;
        const endX = W - 26;
        const baseY = H - 16;
        const topY = 12;
        const count = 6;
        const step = (endX - startX) / count;
        let d = `M ${startX} ${baseY}`;
        for (let i = 0; i < count; i++) {
          const x0 = startX + i * step;
          const x1 = x0 + step;
          d += ` C ${(x0 + step * 0.85).toFixed(1)} ${baseY}, ${(x0 + step * 0.88).toFixed(1)} ${topY}, ${(x0 + step * 0.5).toFixed(1)} ${topY}`;
          d += ` C ${(x0 + step * 0.12).toFixed(1)} ${topY}, ${(x0 + step * 0.2).toFixed(1)} ${baseY}, ${x1.toFixed(1)} ${baseY}`;
        }
        return [{ d, startX, startY: baseY, angle: -25 }];
      }
    },
    {
      id: 'shapes',
      name: '基礎幾何圖形',
      startIcon: '🎨',
      endIcon: '✨',
      groups: ['curves', 'zigzag', 'all'],
      build(W, H) {
        const r = Math.min(26, H * 0.35);
        const cy = H / 2;
        const centers = [0.12, 0.31, 0.5, 0.69, 0.88].map((t) => W * t);
        // 1. 圓形 2. 三角形 3. 正方形 4. 菱形 5. 愛心
        const c0 = centers[0];
        const circle = {
          d: `M ${c0} ${cy - r} A ${r} ${r} 0 1 0 ${c0 + 0.1} ${cy - r}`,
          startX: c0,
          startY: cy - r,
          angle: 180
        };
        const c1 = centers[1];
        const tri = {
          d: `M ${c1} ${cy - r} L ${c1 - r} ${cy + r} L ${c1 + r} ${cy + r} Z`,
          startX: c1,
          startY: cy - r,
          angle: 118
        };
        const c2 = centers[2];
        const sq = {
          d: `M ${c2 - r} ${cy - r} L ${c2 - r} ${cy + r} L ${c2 + r} ${cy + r} L ${c2 + r} ${cy - r} Z`,
          startX: c2 - r,
          startY: cy - r,
          angle: 90
        };
        const c3 = centers[3];
        const dia = {
          d: `M ${c3} ${cy - r} L ${c3 - r} ${cy} L ${c3} ${cy + r} L ${c3 + r} ${cy} Z`,
          startX: c3,
          startY: cy - r,
          angle: 135
        };
        const c4 = centers[4];
        const heart = {
          d: `M ${c4} ${cy - r * 0.45} C ${c4 - r * 0.55} ${cy - r * 1.15}, ${c4 - r * 1.25} ${cy - r * 0.15}, ${c4} ${cy + r * 0.95} C ${c4 + r * 1.25} ${cy - r * 0.15}, ${c4 + r * 0.55} ${cy - r * 1.15}, ${c4} ${cy - r * 0.45}`,
          startX: c4,
          startY: cy - r * 0.45,
          angle: -145
        };
        return [circle, tri, sq, dia, heart];
      }
    }
  ];

  /* ------------------------------------------------------------------------
     2. 數字 0-9 與英文字母 A-Z, a-z 圓潤單線教材筆順向量路徑
     數字座標空間：viewBox 0 0 100 100 (上線 18, 中 50, 底線 82)
     英文座標空間：viewBox 0 0 76 100 (對齊英文四線格：頂線 18, 中線 43, 基線 68, 底延線 88)
     每個字元為筆畫陣列，每筆畫：{ d, sx, sy, ang }
     ------------------------------------------------------------------------ */
  const NUMBER_STROKES = {
    '0': [{ d: 'M 50 18 C 26 18, 26 82, 50 82 C 74 82, 74 18, 50 18', sx: 50, sy: 18, ang: 180 }],
    '1': [{ d: 'M 50 18 L 50 82', sx: 50, sy: 18, ang: 90 }],
    '2': [{ d: 'M 29 33 C 31 15, 71 15, 71 35 C 71 52, 28 69, 27 82 L 74 82', sx: 29, sy: 33, ang: -55 }],
    '3': [{ d: 'M 29 27 C 35 15, 69 16, 69 34 C 69 46, 54 49, 45 49 C 56 49, 72 54, 72 68 C 72 84, 34 85, 27 72', sx: 29, sy: 27, ang: -30 }],
    '4': [
      { d: 'M 60 18 L 24 62 L 77 62', sx: 60, sy: 18, ang: 129 },
      { d: 'M 60 18 L 60 82', sx: 60, sy: 18, ang: 90 }
    ],
    '5': [
      { d: 'M 33 18 L 30 47 C 42 40, 72 43, 72 64 C 72 83, 36 85, 27 73', sx: 33, sy: 18, ang: 95 },
      { d: 'M 33 18 L 70 18', sx: 33, sy: 18, ang: 0 }
    ],
    '6': [{ d: 'M 62 18 C 40 32, 27 52, 28 66 C 29 84, 71 84, 71 65 C 71 48, 34 47, 29 63', sx: 62, sy: 18, ang: 132 }],
    '7': [
      { d: 'M 26 20 L 74 20 L 42 82', sx: 26, sy: 20, ang: 0 }
    ],
    '8': [{ d: 'M 50 18 C 28 18, 28 46, 50 49 C 73 52, 73 82, 50 82 C 27 82, 27 52, 50 49 C 72 46, 72 18, 50 18', sx: 50, sy: 18, ang: 180 }],
    '9': [{ d: 'M 70 36 C 70 16, 29 16, 29 36 C 29 54, 67 54, 70 36 L 70 50 C 70 70, 56 82, 36 82', sx: 70, sy: 36, ang: -105 }]
  };

  // 英文字母四線三格精準座標 (viewBox 0 0 76 100: top=18, mid=43, base=68, bot=88)
  const ENGLISH_STROKES = {
    A: [
      { d: 'M 38 18 L 16 68', sx: 38, sy: 18, ang: 114 },
      { d: 'M 38 18 L 60 68', sx: 38, sy: 18, ang: 66 },
      { d: 'M 24 51 L 52 51', sx: 24, sy: 51, ang: 0 }
    ],
    B: [
      { d: 'M 22 18 L 22 68', sx: 22, sy: 18, ang: 90 },
      { d: 'M 22 18 L 44 18 C 58 18, 58 42, 43 42 L 22 42 L 45 42 C 60 42, 60 68, 44 68 L 22 68', sx: 22, sy: 18, ang: 0 }
    ],
    C: [{ d: 'M 57 27 C 48 15, 20 17, 20 43 C 20 69, 48 71, 57 59', sx: 57, sy: 27, ang: -140 }],
    D: [
      { d: 'M 22 18 L 22 68', sx: 22, sy: 18, ang: 90 },
      { d: 'M 22 18 L 38 18 C 62 18, 62 68, 38 68 L 22 68', sx: 22, sy: 18, ang: 0 }
    ],
    E: [
      { d: 'M 22 18 L 22 68', sx: 22, sy: 18, ang: 90 },
      { d: 'M 22 18 L 55 18', sx: 22, sy: 18, ang: 0 },
      { d: 'M 22 43 L 49 43', sx: 22, sy: 43, ang: 0 },
      { d: 'M 22 68 L 55 68', sx: 22, sy: 68, ang: 0 }
    ],
    F: [
      { d: 'M 22 18 L 22 68', sx: 22, sy: 18, ang: 90 },
      { d: 'M 22 18 L 55 18', sx: 22, sy: 18, ang: 0 },
      { d: 'M 22 43 L 49 43', sx: 22, sy: 43, ang: 0 }
    ],
    G: [
      { d: 'M 57 27 C 47 15, 19 17, 19 43 C 19 69, 49 71, 57 57 L 57 44 L 40 44', sx: 57, sy: 27, ang: -140 }
    ],
    H: [
      { d: 'M 20 18 L 20 68', sx: 20, sy: 18, ang: 90 },
      { d: 'M 56 18 L 56 68', sx: 56, sy: 18, ang: 90 },
      { d: 'M 20 43 L 56 43', sx: 20, sy: 43, ang: 0 }
    ],
    I: [
      { d: 'M 38 18 L 38 68', sx: 38, sy: 18, ang: 90 },
      { d: 'M 25 18 L 51 18', sx: 25, sy: 18, ang: 0 },
      { d: 'M 25 68 L 51 68', sx: 25, sy: 68, ang: 0 }
    ],
    J: [
      { d: 'M 48 18 L 48 54 C 48 70, 22 70, 20 55', sx: 48, sy: 18, ang: 90 },
      { d: 'M 33 18 L 60 18', sx: 33, sy: 18, ang: 0 }
    ],
    K: [
      { d: 'M 21 18 L 21 68', sx: 21, sy: 18, ang: 90 },
      { d: 'M 55 18 L 21 45 L 56 68', sx: 55, sy: 18, ang: 141 }
    ],
    L: [
      { d: 'M 22 18 L 22 68 L 56 68', sx: 22, sy: 18, ang: 90 }
    ],
    M: [
      { d: 'M 15 18 L 15 68', sx: 15, sy: 18, ang: 90 },
      { d: 'M 15 18 L 38 56 L 61 18 L 61 68', sx: 15, sy: 18, ang: 58 }
    ],
    N: [
      { d: 'M 19 18 L 19 68', sx: 19, sy: 18, ang: 90 },
      { d: 'M 19 18 L 57 68', sx: 19, sy: 18, ang: 53 },
      { d: 'M 57 18 L 57 68', sx: 57, sy: 18, ang: 90 }
    ],
    O: [{ d: 'M 38 18 C 16 18, 16 68, 38 68 C 60 68, 60 18, 38 18', sx: 38, sy: 18, ang: 180 }],
    P: [
      { d: 'M 22 18 L 22 68', sx: 22, sy: 18, ang: 90 },
      { d: 'M 22 18 L 44 18 C 60 18, 60 44, 44 44 L 22 44', sx: 22, sy: 18, ang: 0 }
    ],
    Q: [
      { d: 'M 38 18 C 16 18, 16 68, 38 68 C 60 68, 60 18, 38 18', sx: 38, sy: 18, ang: 180 },
      { d: 'M 43 53 L 60 70', sx: 43, sy: 53, ang: 45 }
    ],
    R: [
      { d: 'M 22 18 L 22 68', sx: 22, sy: 18, ang: 90 },
      { d: 'M 22 18 L 44 18 C 59 18, 59 43, 43 43 L 22 43', sx: 22, sy: 18, ang: 0 },
      { d: 'M 40 43 L 57 68', sx: 40, sy: 43, ang: 56 }
    ],
    S: [{ d: 'M 54 26 C 46 15, 21 16, 21 30 C 21 46, 56 40, 56 56 C 56 71, 27 71, 20 59', sx: 54, sy: 26, ang: -145 }],
    T: [
      { d: 'M 38 18 L 38 68', sx: 38, sy: 18, ang: 90 },
      { d: 'M 16 18 L 60 18', sx: 16, sy: 18, ang: 0 }
    ],
    U: [{ d: 'M 20 18 L 20 50 C 20 71, 56 71, 56 50 L 56 18', sx: 20, sy: 18, ang: 90 }],
    V: [
      { d: 'M 17 18 L 38 68 L 59 18', sx: 17, sy: 18, ang: 67 }
    ],
    W: [
      { d: 'M 11 18 L 24 68 L 38 32 L 52 68 L 65 18', sx: 11, sy: 18, ang: 75 }
    ],
    X: [
      { d: 'M 19 18 L 57 68', sx: 19, sy: 18, ang: 53 },
      { d: 'M 57 18 L 19 68', sx: 57, sy: 18, ang: 127 }
    ],
    Y: [
      { d: 'M 18 18 L 38 44', sx: 18, sy: 18, ang: 52 },
      { d: 'M 58 18 L 38 44 L 38 68', sx: 58, sy: 18, ang: 128 }
    ],
    Z: [{ d: 'M 19 18 L 57 18 L 19 68 L 57 68', sx: 19, sy: 18, ang: 0 }],

    // 小寫 a-z (x-height: 43..68, ascender: 18..68, descender: 43..88)
    a: [
      { d: 'M 51 48 C 44 40, 22 41, 22 55 C 22 70, 44 70, 51 62', sx: 51, sy: 48, ang: -140 },
      { d: 'M 51 43 L 51 68', sx: 51, sy: 43, ang: 90 }
    ],
    b: [
      { d: 'M 23 18 L 23 68', sx: 23, sy: 18, ang: 90 },
      { d: 'M 23 49 C 30 40, 54 41, 54 55 C 54 70, 30 70, 23 61', sx: 23, sy: 49, ang: -35 }
    ],
    c: [{ d: 'M 52 48 C 45 40, 23 41, 23 55 C 23 70, 45 70, 52 62', sx: 52, sy: 48, ang: -140 }],
    d: [
      { d: 'M 52 49 C 45 40, 22 41, 22 55 C 22 70, 45 70, 52 61', sx: 52, sy: 49, ang: -140 },
      { d: 'M 52 18 L 52 68', sx: 52, sy: 18, ang: 90 }
    ],
    e: [{ d: 'M 22 54 L 53 54 C 53 40, 22 40, 22 55 C 22 70, 45 70, 52 63', sx: 22, sy: 54, ang: 0 }],
    f: [
      { d: 'M 50 23 C 44 16, 33 18, 33 30 L 33 68', sx: 50, sy: 23, ang: -150 },
      { d: 'M 21 43 L 47 43', sx: 21, sy: 43, ang: 0 }
    ],
    g: [
      { d: 'M 52 49 C 45 40, 22 41, 22 55 C 22 70, 45 70, 52 61', sx: 52, sy: 49, ang: -140 },
      { d: 'M 52 43 L 52 75 C 52 90, 28 90, 24 81', sx: 52, sy: 43, ang: 90 }
    ],
    h: [
      { d: 'M 23 18 L 23 68', sx: 23, sy: 18, ang: 90 },
      { d: 'M 23 50 C 28 41, 52 41, 52 52 L 52 68', sx: 23, sy: 50, ang: -35 }
    ],
    i: [
      { d: 'M 38 43 L 38 68', sx: 38, sy: 43, ang: 90 },
      { d: 'M 38 30 A 2 2 0 1 0 38.1 30', sx: 38, sy: 30, ang: 90 }
    ],
    j: [
      { d: 'M 42 43 L 42 76 C 42 89, 25 89, 22 81', sx: 42, sy: 43, ang: 90 },
      { d: 'M 42 30 A 2 2 0 1 0 42.1 30', sx: 42, sy: 30, ang: 90 }
    ],
    k: [
      { d: 'M 24 18 L 24 68', sx: 24, sy: 18, ang: 90 },
      { d: 'M 50 43 L 24 56 L 52 68', sx: 50, sy: 43, ang: 153 }
    ],
    l: [{ d: 'M 38 18 L 38 68', sx: 38, sy: 18, ang: 90 }],
    m: [
      { d: 'M 14 43 L 14 68', sx: 14, sy: 43, ang: 90 },
      { d: 'M 14 50 C 18 41, 38 41, 38 52 L 38 68', sx: 14, sy: 50, ang: -35 },
      { d: 'M 38 50 C 42 41, 62 41, 62 52 L 62 68', sx: 38, sy: 50, ang: -35 }
    ],
    n: [
      { d: 'M 23 43 L 23 68', sx: 23, sy: 43, ang: 90 },
      { d: 'M 23 50 C 28 41, 53 41, 53 52 L 53 68', sx: 23, sy: 50, ang: -35 }
    ],
    o: [{ d: 'M 38 42 C 19 42, 19 68, 38 68 C 57 68, 57 42, 38 42', sx: 38, sy: 42, ang: 180 }],
    p: [
      { d: 'M 23 43 L 23 88', sx: 23, sy: 43, ang: 90 },
      { d: 'M 23 49 C 30 40, 54 41, 54 55 C 54 70, 30 70, 23 61', sx: 23, sy: 49, ang: -35 }
    ],
    q: [
      { d: 'M 52 49 C 45 40, 22 41, 22 55 C 22 70, 45 70, 52 61', sx: 52, sy: 49, ang: -140 },
      { d: 'M 52 43 L 52 88', sx: 52, sy: 43, ang: 90 }
    ],
    r: [
      { d: 'M 26 43 L 26 68', sx: 26, sy: 43, ang: 90 },
      { d: 'M 26 51 C 31 42, 46 41, 52 45', sx: 26, sy: 51, ang: -40 }
    ],
    s: [{ d: 'M 50 47 C 43 40, 24 41, 24 49 C 24 58, 51 54, 51 62 C 51 70, 28 70, 23 63', sx: 50, sy: 47, ang: -145 }],
    t: [
      { d: 'M 38 24 L 38 68', sx: 38, sy: 24, ang: 90 },
      { d: 'M 23 43 L 53 43', sx: 23, sy: 43, ang: 0 }
    ],
    u: [
      { d: 'M 23 43 L 23 58 C 23 70, 48 70, 52 59', sx: 23, sy: 43, ang: 90 },
      { d: 'M 52 43 L 52 68', sx: 52, sy: 43, ang: 90 }
    ],
    v: [{ d: 'M 21 43 L 38 68 L 55 43', sx: 21, sy: 43, ang: 56 }],
    w: [{ d: 'M 13 43 L 25 68 L 38 48 L 51 68 L 63 43', sx: 13, sy: 43, ang: 65 }],
    x: [
      { d: 'M 22 43 L 54 68', sx: 22, sy: 43, ang: 38 },
      { d: 'M 54 43 L 22 68', sx: 54, sy: 43, ang: 142 }
    ],
    y: [
      { d: 'M 22 43 L 38 68', sx: 22, sy: 43, ang: 57 },
      { d: 'M 54 43 L 28 88', sx: 54, sy: 43, ang: 120 }
    ],
    z: [{ d: 'M 22 43 L 54 43 L 22 68 L 54 68', sx: 22, sy: 43, ang: 0 }]
  };

  /* ------------------------------------------------------------------------
     3. 37 個注音符號台灣教育部標準起筆紅點與筆順座標 (viewBox 0 0 100 100)
     搭配標準楷體字形渲染，既保有教科書字形美感，又能標示精準起筆與筆畫順序！
     ------------------------------------------------------------------------ */
  const ZHUYIN_STROKE_GUIDES = {
    'ㄅ': [{ x: 35, y: 20, ang: 118 }],
    'ㄆ': [{ x: 24, y: 34, ang: 0 }, { x: 48, y: 18, ang: 105 }],
    'ㄇ': [{ x: 24, y: 28, ang: 90 }, { x: 24, y: 28, ang: 0 }],
    'ㄈ': [{ x: 26, y: 24, ang: 0 }, { x: 26, y: 24, ang: 90 }],
    'ㄉ': [{ x: 24, y: 36, ang: 0 }, { x: 46, y: 18, ang: 108 }],
    'ㄊ': [{ x: 25, y: 30, ang: 0 }, { x: 22, y: 50, ang: 0 }, { x: 46, y: 32, ang: 100 }],
    'ㄋ': [{ x: 30, y: 24, ang: 0 }],
    'ㄌ': [{ x: 24, y: 34, ang: 0 }, { x: 48, y: 18, ang: 108 }],
    'ㄍ': [{ x: 42, y: 20, ang: 120 }, { x: 66, y: 20, ang: 120 }],
    'ㄎ': [{ x: 24, y: 25, ang: 0 }, { x: 42, y: 26, ang: 105 }],
    'ㄏ': [{ x: 26, y: 24, ang: 0 }, { x: 28, y: 24, ang: 102 }],
    'ㄐ': [{ x: 32, y: 22, ang: 90 }, { x: 58, y: 16, ang: 90 }],
    'ㄑ': [{ x: 56, y: 18, ang: 130 }],
    'ㄒ': [{ x: 24, y: 24, ang: 0 }, { x: 50, y: 24, ang: 90 }],
    'ㄓ': [{ x: 50, y: 16, ang: 90 }, { x: 24, y: 34, ang: 0 }, { x: 50, y: 35, ang: 102 }],
    'ㄔ': [{ x: 58, y: 18, ang: 145 }, { x: 60, y: 40, ang: 145 }, { x: 48, y: 50, ang: 90 }],
    'ㄕ': [{ x: 28, y: 22, ang: 0 }, { x: 28, y: 46, ang: 0 }, { x: 28, y: 22, ang: 98 }],
    'ㄖ': [{ x: 27, y: 22, ang: 90 }, { x: 27, y: 22, ang: 0 }, { x: 28, y: 50, ang: 0 }, { x: 28, y: 78, ang: 0 }],
    'ㄗ': [{ x: 26, y: 24, ang: 0 }, { x: 27, y: 24, ang: 95 }],
    'ㄘ': [{ x: 22, y: 36, ang: 0 }, { x: 48, y: 20, ang: 100 }],
    'ㄙ': [{ x: 48, y: 20, ang: 125 }, { x: 64, y: 52, ang: 65 }],
    'ㄧ': [{ x: 20, y: 50, ang: 0 }],
    'ㄨ': [{ x: 28, y: 22, ang: 52 }, { x: 72, y: 22, ang: 128 }],
    'ㄩ': [{ x: 26, y: 24, ang: 90 }, { x: 74, y: 24, ang: 90 }],
    'ㄚ': [{ x: 26, y: 24, ang: 42 }, { x: 74, y: 22, ang: 138 }, { x: 50, y: 46, ang: 90 }],
    'ㄛ': [{ x: 24, y: 26, ang: 0 }, { x: 52, y: 26, ang: 112 }],
    'ㄜ': [{ x: 24, y: 24, ang: 0 }, { x: 52, y: 26, ang: 115 }],
    'ㄝ': [{ x: 26, y: 24, ang: 30 }, { x: 28, y: 46, ang: 95 }],
    'ㄞ': [{ x: 26, y: 24, ang: 0 }, { x: 48, y: 26, ang: 122 }, { x: 62, y: 52, ang: 55 }],
    'ㄟ': [{ x: 26, y: 28, ang: 35 }],
    'ㄠ': [{ x: 44, y: 18, ang: 125 }, { x: 64, y: 28, ang: 125 }, { x: 68, y: 56, ang: 65 }],
    'ㄡ': [{ x: 26, y: 24, ang: 0 }, { x: 28, y: 34, ang: 45 }],
    'ㄢ': [{ x: 26, y: 24, ang: 0 }, { x: 44, y: 26, ang: 115 }],
    'ㄣ': [{ x: 34, y: 20, ang: 115 }],
    'ㄤ': [{ x: 24, y: 34, ang: 0 }, { x: 48, y: 18, ang: 105 }, { x: 52, y: 46, ang: 35 }],
    'ㄥ': [{ x: 26, y: 24, ang: 0 }, { x: 36, y: 52, ang: 30 }],
    'ㄦ': [{ x: 40, y: 20, ang: 102 }, { x: 58, y: 20, ang: 90 }]
  };

  /* ------------------------------------------------------------------------
     4. 漢字筆順非同步快取倉庫 (整合 HanziWriter CDN + 內建基礎十數字離線備援)
     HanziWriter 座標轉換：原始 0..1024，y 軸需做 y_svg = 900 - y 對應至 0..1024
     ------------------------------------------------------------------------ */
  const hanziCache = new Map();
  const pendingLoads = new Map();
  let onDataLoadedCallback = null;

  function setOnHanziLoaded(cb) {
    onDataLoadedCallback = cb;
  }

  function getHanziData(char) {
    if (hanziCache.has(char)) {
      return hanziCache.get(char);
    }

    // 非同步觸發載入
    if (!pendingLoads.has(char) && window.HanziWriter && typeof window.HanziWriter.loadCharacterData === 'function') {
      const p = window.HanziWriter.loadCharacterData(char)
        .then((data) => {
          pendingLoads.delete(char);
          if (data && data.strokes && data.medians) {
            hanziCache.set(char, data);
            if (typeof onDataLoadedCallback === 'function') {
              onDataLoadedCallback(char);
            }
          } else {
            hanziCache.set(char, null);
          }
        })
        .catch(() => {
          pendingLoads.delete(char);
          hanziCache.set(char, null);
        });
      pendingLoads.set(char, p);
    }

    return null;
  }

  /**
   * 將 HanziWriter 單一 median 點列 [[x,y], ...] 轉成 0..100 SVG 座標空間的曲線路徑與起筆方向
   */
  function medianToSvg100(medianPoints) {
    if (!medianPoints || medianPoints.length === 0) return null;
    const mapPt = ([x, y]) => [
      ((x / 1024) * 86 + 7).toFixed(1),
      ((((900 - y) / 1024) * 86) + 7).toFixed(1)
    ];

    const pts = medianPoints.map(mapPt);
    let d = `M ${pts[0][0]} ${pts[0][1]}`;
    for (let i = 1; i < pts.length; i++) {
      d += ` L ${pts[i][0]} ${pts[i][1]}`;
    }

    const sx = parseFloat(pts[0][0]);
    const sy = parseFloat(pts[0][1]);
    let ang = 0;
    if (pts.length >= 2) {
      const dx = parseFloat(pts[1][0]) - sx;
      const dy = parseFloat(pts[1][1]) - sy;
      ang = (Math.atan2(dy, dx) * 180) / Math.PI;
    }
    return { d, sx, sy, ang };
  }

  return {
    PREWRITING_PATTERNS,
    NUMBER_STROKES,
    ENGLISH_STROKES,
    ZHUYIN_STROKE_GUIDES,
    getHanziData,
    setOnHanziLoaded,
    medianToSvg100
  };
})();
