(() => {
  'use strict';

  const ASSETS = window.H5_PAPERDOLL_ASSETS;
  const PEDESTALS = window.H5_PEDESTAL_ASSETS;
  const FW = ASSETS.frameWidth;      // 32
  const FH = ASSETS.frameHeight;     // 48
  const FEET_Y = ASSETS.feetBaselineY; // 45
  const TIMELINE = ASSETS.timeline;  // 12 frames
  const FCOUNT = TIMELINE.length;
  const CATEGORIES = ASSETS.categories;
  const PED_W = PEDESTALS ? PEDESTALS.width : 48;
  const PED_H = PEDESTALS ? PEDESTALS.height : 28;
  const PED_FOOT_Y = PEDESTALS ? PEDESTALS.footAnchorY : 11;
  const PED_GROUND_Y = PEDESTALS ? PEDESTALS.groundBottomY : 23;
  const DEFAULT_PEDESTAL_ID = PEDESTALS ? PEDESTALS.defaultId : 'oak'; // B: 橡木包铁底座

  // Logical 16:9 pixel-art canvas resolution
  const LOGICAL_W = 320;
  const LOGICAL_H = 180;

  // DOM refs
  const gameCanvas = document.getElementById('gameCanvas');
  const gctx = gameCanvas.getContext('2d');
  gameCanvas.width = LOGICAL_W;
  gameCanvas.height = LOGICAL_H;

  const selectOverlay = document.getElementById('selectOverlay');
  const hud = document.getElementById('hud');
  const hudCharName = document.getElementById('hudCharName');
  const hudCharMeta = document.getElementById('hudCharMeta');

  const btnGenderMale = document.getElementById('btnGenderMale');
  const btnGenderFemale = document.getElementById('btnGenderFemale');
  const mainPreviewCanvas = document.getElementById('mainPreviewCanvas');
  const pedestalBarEl = document.getElementById('pedestalBar');
  const previewCodeTag = document.getElementById('previewCodeTag');
  const previewThemeTag = document.getElementById('previewThemeTag');
  const wardrobeTitle = document.getElementById('wardrobeTitle');
  const wardrobeCount = document.getElementById('wardrobeCount');
  const catTabsEl = document.getElementById('catTabs');
  const dyeBarEl = document.getElementById('dyeBar');
  const subFiltersEl = document.getElementById('subFilters');
  const optionsGridEl = document.getElementById('optionsGrid');
  const equippedStripEl = document.getElementById('equippedStrip');
  const btnFlipPreview = document.getElementById('btnFlipPreview');

  // Preloaded Image lookup: IMAGES[genderId] -> { headBase, hair:{id:img}, eyes:{id:{open,half,full}}, body:{id:img}, arms:{id:{left,right}}, legs:{id:{left,right}} }
  const IMAGES = {};
  const PEDESTAL_IMAGES = {};

  // Expanded offscreen buffer (48x64) so taller/broader body morphs never clip
  const BUF_PAD_X = 8;
  const BUF_PAD_Y = 12;
  const BUF_W = FW + BUF_PAD_X * 2;
  const BUF_H = FH + BUF_PAD_Y + 4;
  const BUF_FEET_Y = BUF_PAD_Y + FEET_Y;

  const DEFAULT_BODY_MORPH = Object.freeze({
    build: 50,
    shoulder: 50,
    height: 50,
    headScale: 50,
  });

  const BODY_SLIDER_DEFS = [
    {
      key: 'build',
      label: '体格胖瘦',
      icon: '❖',
      minLabel: '精瘦',
      midLabel: '标准',
      maxLabel: '壮硕',
      formatVal: (v) => `${v}%`,
      describe: (v, gid) => {
        if (v < 25) return gid === 'female' ? '极纤细' : '极精瘦';
        if (v < 42) return gid === 'female' ? '纤细轻盈' : '精干敏捷';
        if (v <= 58) return '标准体格';
        if (v <= 78) return gid === 'female' ? '运动健美' : '健壮有力';
        return gid === 'female' ? '强健力量' : '厚重壮汉';
      },
    },
    {
      key: 'shoulder',
      label: '肩宽比例',
      icon: '↔',
      minLabel: '窄肩',
      midLabel: '标准',
      maxLabel: '宽肩',
      formatVal: (v) => `${v}%`,
      describe: (v) => {
        if (v < 34) return '窄肩收拢';
        if (v <= 66) return '自然肩宽';
        return '宽厚倒三角';
      },
    },
    {
      key: 'height',
      label: '身高比例',
      icon: '↕',
      minLabel: '娇小',
      midLabel: '标准',
      maxLabel: '高大',
      formatVal: (v, gid) => {
        const base = gid === 'female' ? 165 : 176;
        return `${Math.round(base + ((v - 50) / 50) * 18)}cm`;
      },
      describe: (v) => {
        if (v < 34) return '紧凑矮小';
        if (v <= 66) return '标准身高';
        return '修长高大';
      },
    },
    {
      key: 'headScale',
      label: '头身比例',
      icon: '◉',
      minLabel: '修长小头',
      midLabel: '标准',
      maxLabel: 'Q版大头',
      formatVal: (v) => `${Math.round(82 + (v / 100) * 36)}%`,
      describe: (v) => {
        if (v < 34) return '写实修长';
        if (v <= 66) return '经典像素比';
        return 'Q版萌系';
      },
    },
  ];

  const DEFAULT_COLORS = Object.freeze({
    hair: 'original',
    eyes: 'original',
    skin: 'original',
  });

  const DYE_CHANNELS = [
    {
      key: 'hair',
      label: '发色',
      defaultPicker: '#7c4930',
      swatches: [
        { id: 'original', label: '原色', hex: null },
        { id: '#272833', label: '乌鸦黑', hex: '#272833' },
        { id: '#7c4930', label: '栗子棕', hex: '#7c4930' },
        { id: '#e3b856', label: '麦穗金', hex: '#e3b856' },
        { id: '#c73e32', label: '烈焰红', hex: '#c73e32' },
        { id: '#dce0e8', label: '白狼银', hex: '#dce0e8' },
        { id: '#5ca4e6', label: '冰霜蓝', hex: '#5ca4e6' },
        { id: '#4a9e68', label: '林地翠', hex: '#4a9e68' },
        { id: '#8e5cd6', label: '秘术紫', hex: '#8e5cd6' },
        { id: '#e68cb2', label: '樱花粉', hex: '#e68cb2' },
      ],
    },
    {
      key: 'eyes',
      label: '瞳色',
      defaultPicker: '#f2be38',
      swatches: [
        { id: 'original', label: '原色', hex: null },
        { id: '#2c2426', label: '深邃黑', hex: '#2c2426' },
        { id: '#f2be38', label: '猎魔金', hex: '#f2be38' },
        { id: '#4cb4f0', label: '冰霜蓝', hex: '#4cb4f0' },
        { id: '#3ec478', label: '翡翠绿', hex: '#3ec478' },
        { id: '#a86ef2', label: '秘术紫', hex: '#a86ef2' },
        { id: '#e83f44', label: '猩红血瞳', hex: '#e83f44' },
        { id: '#c97834', label: '暖棕琥珀', hex: '#c97834' },
        { id: '#d8e8f8', label: '星银白瞳', hex: '#d8e8f8' },
        { id: '#f06ea8', label: '绯红粉瞳', hex: '#f06ea8' },
      ],
    },
    {
      key: 'skin',
      label: '肤色',
      defaultPicker: '#f4b17c',
      swatches: [
        { id: 'original', label: '原色', hex: null },
        { id: '#fce0cc', label: '瓷白肤', hex: '#fce0cc' },
        { id: '#f7c9a6', label: '浅暖肤', hex: '#f7c9a6' },
        { id: '#f4b17c', label: '自然暖肤', hex: '#f4b17c' },
        { id: '#dfa070', label: '健康小麦', hex: '#dfa070' },
        { id: '#be7c50', label: '阳光古铜', hex: '#be7c50' },
        { id: '#945b3b', label: '深褐焦糖', hex: '#945b3b' },
        { id: '#633d2c', label: '黑曜深肤', hex: '#633d2c' },
        { id: '#d8d4de', label: '苍白月肤', hex: '#d8d4de' },
      ],
    },
  ];

  // Reusable offscreen buffer for crisp live 8-layer paper-doll compositing
  const dollBuf = document.createElement('canvas');
  dollBuf.width = BUF_W;
  dollBuf.height = BUF_H;
  const dollCtx = dollBuf.getContext('2d');

  // State
  let mode = 'select'; // 'select' | 'play'
  let selectedGender = 'male';
  let activeCategory = 'hair';
  let activeSubgroup = 'all';
  let activeDyeChannel = 'hair';
  let previewFacing = 'right';

  // Separate persistent loadouts for Male & Female (so switching genders keeps each one's custom look!)
  const loadouts = {
    male:   Object.assign({}, ASSETS.genders.male.defaults,   { bodyMorph: Object.assign({}, DEFAULT_BODY_MORPH), colors: Object.assign({}, DEFAULT_COLORS), pedestal: DEFAULT_PEDESTAL_ID }),
    female: Object.assign({}, ASSETS.genders.female.defaults, { bodyMorph: Object.assign({}, DEFAULT_BODY_MORPH), colors: Object.assign({}, DEFAULT_COLORS), pedestal: DEFAULT_PEDESTAL_ID }),
  };

  function getPedestalMeta(pedId) {
    if (!PEDESTALS || !PEDESTALS.items) return { id: 'oak', code: 'B', label: '橡木包铁' };
    return PEDESTALS.items.find(it => it.id === pedId) || PEDESTALS.items[0];
  }

  function getLoadoutColors(loadout) {
    return (loadout && loadout.colors) ? loadout.colors : DEFAULT_COLORS;
  }

  // ===== REAL-TIME PIXEL-ART RECOLORING ENGINE (CACHED) =====
  const recolorCache = new Map();
  const MAX_RECOLOR_CACHE = 640;
  const scratchCv = document.createElement('canvas');
  scratchCv.width = FW;
  scratchCv.height = FH;
  const scratchCtx = scratchCv.getContext('2d', { willReadFrequently: true });

  function clamp01(v) { return v < 0 ? 0 : (v > 1 ? 1 : v); }
  function clampByte(v) { return v < 0 ? 0 : (v > 255 ? 255 : Math.round(v)); }

  function hexToRgb(hex) {
    if (!hex || hex === 'original') return null;
    const h = hex.replace('#', '');
    if (h.length !== 6) return null;
    const n = parseInt(h, 16);
    if (Number.isNaN(n)) return null;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h = 0, s = 0;
    const l = (max + min) / 2;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h /= 6;
    }
    return [h, s, l];
  }

  function hslToRgb(h, s, l) {
    h = ((h % 1) + 1) % 1;
    s = clamp01(s);
    l = clamp01(l);
    if (s === 0) {
      const v = clampByte(l * 255);
      return [v, v, v];
    }
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    const hue2rgb = (t) => {
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };
    return [
      clampByte(hue2rgb(h + 1 / 3) * 255),
      clampByte(hue2rgb(h) * 255),
      clampByte(hue2rgb(h - 1 / 3) * 255),
    ];
  }

  function colorDistSq(r1, g1, b1, r2, g2, b2) {
    const dr = r1 - r2, dg = g1 - g2, db = b1 - b2;
    return dr * dr + dg * dg + db * db;
  }

  function lerpRgb(c1, c2, t) {
    return [
      clampByte(c1[0] + (c2[0] - c1[0]) * t),
      clampByte(c1[1] + (c2[1] - c1[1]) * t),
      clampByte(c1[2] + (c2[2] - c1[2]) * t),
    ];
  }

  function buildSkinRamp(skinHex) {
    const rgb = hexToRgb(skinHex);
    if (!rgb) return null;
    const [h, s, l] = rgbToHsl(rgb[0], rgb[1], rgb[2]);
    return {
      light: rgb,
      mid:    hslToRgb(h - 0.008, clamp01(s * 1.04), clamp01(l * 0.87)),
      shadow: hslToRgb(h - 0.016, clamp01(s * 0.94), clamp01(l * 0.68)),
      deep:   hslToRgb(h - 0.022, clamp01(s * 0.86), clamp01(l * 0.50)),
      darkOutline: l < 0.36 ? [30, 17, 14] : null,
    };
  }

  // Exact cluster matching against our pixel-art skin tones (leaves leather/iron/cloth/underwear untouched)
  function classifySkinTone(r, g, b) {
    if (colorDistSq(r, g, b, 245, 180, 129) <= 256) return 'light';   // #f6b886, #f4b17c, etc.
    if (colorDistSq(r, g, b, 228, 153, 105) <= 210) return 'mid';     // #e89c6c, #e49a6a, #e09365
    if (colorDistSq(r, g, b, 187, 114, 77)  <= 210) return 'shadow';  // #c47852, #b26c48
    if (colorDistSq(r, g, b, 148, 82, 54)   <= 36)  return 'deep';    // #945236 only (skips leather #906240)
    return null;
  }

  function cachePut(key, canvas) {
    if (recolorCache.size >= MAX_RECOLOR_CACHE) {
      const oldestKey = recolorCache.keys().next().value;
      recolorCache.delete(oldestKey);
    }
    recolorCache.set(key, canvas);
    return canvas;
  }

  function createRecoloredCanvas(img, mutateFn) {
    scratchCtx.clearRect(0, 0, FW, FH);
    scratchCtx.drawImage(img, 0, 0);
    const imgData = scratchCtx.getImageData(0, 0, FW, FH);
    mutateFn(imgData.data, FW, FH);
    const out = document.createElement('canvas');
    out.width = FW;
    out.height = FH;
    out.getContext('2d').putImageData(imgData, 0, 0);
    return out;
  }

  function getSkinColoredSprite(cacheId, img, skinHex) {
    if (!img || !skinHex || skinHex === 'original') return img;
    const key = `skin|${cacheId}|${skinHex}`;
    const hit = recolorCache.get(key);
    if (hit) return hit;
    const ramp = buildSkinRamp(skinHex);
    if (!ramp) return img;
    const out = createRecoloredCanvas(img, (data) => {
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] < 128) continue;
        const r = data[i], g = data[i + 1], b = data[i + 2];
        const tone = classifySkinTone(r, g, b);
        if (tone) {
          const c = ramp[tone];
          data[i] = c[0]; data[i + 1] = c[1]; data[i + 2] = c[2];
        } else if (ramp.darkOutline && colorDistSq(r, g, b, 65, 36, 29) <= 40) {
          data[i] = ramp.darkOutline[0];
          data[i + 1] = ramp.darkOutline[1];
          data[i + 2] = ramp.darkOutline[2];
        }
      }
    });
    return cachePut(key, out);
  }

  function getHairColoredSprite(cacheId, img, hairHex, partId) {
    if (!img || !hairHex || hairHex === 'original') return img;
    const key = `hair|${cacheId}|${hairHex}`;
    const hit = recolorCache.get(key);
    if (hit) return hit;
    const rgb = hexToRgb(hairHex);
    if (!rgb) return img;
    const [th, ts, tl] = rgbToHsl(rgb[0], rgb[1], rgb[2]);
    const stop0 = hslToRgb(th - 0.018, clamp01(ts * 0.9),  clamp01(Math.max(0.05, tl * 0.34)));
    const stop1 = hslToRgb(th - 0.006, clamp01(ts * 1.02), clamp01(Math.max(0.10, tl * 0.70)));
    const stop2 = rgb;
    const stop3 = hslToRgb(th + 0.014, clamp01(ts * 0.85), clamp01(Math.min(0.95, tl + 0.16)));
    const keepBandana = String(partId).startsWith('bandana');

    const out = createRecoloredCanvas(img, (data) => {
      let minL = 1, maxL = 0;
      const isBandanaPx = (r, g, b) => keepBandana && r > 128 && (r - g) > 62 && (r - b) > 62;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] < 128) continue;
        const r = data[i], g = data[i + 1], b = data[i + 2];
        if (isBandanaPx(r, g, b)) continue;
        const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        if (lum < minL) minL = lum;
        if (lum > maxL) maxL = lum;
      }
      const span = Math.max(0.10, maxL - minL);
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] < 128) continue;
        const r = data[i], g = data[i + 1], b = data[i + 2];
        if (isBandanaPx(r, g, b)) continue;
        const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        const t = clamp01((lum - minL) / span);
        let c;
        if (t < 0.38) c = lerpRgb(stop0, stop1, t / 0.38);
        else if (t < 0.74) c = lerpRgb(stop1, stop2, (t - 0.38) / 0.36);
        else c = lerpRgb(stop2, stop3, (t - 0.74) / 0.26);
        data[i] = c[0]; data[i + 1] = c[1]; data[i + 2] = c[2];
      }
    });
    return cachePut(key, out);
  }

  // Protected non-iris colors inside eye sprites (sclera, brows, lashes, blush, scars, eyepatch, monocle)
  const EYE_NON_IRIS_REF = [
    [250, 232, 208], // #fae8d0 sclera
    [244, 248, 255], // #f4f8ff sclera highlight
    [232, 136, 118], // #e88876 cheek blush
    [148, 82, 54],   // #945236 brow
    [65, 36, 29],    // #41241d lash/outline
    [46, 32, 28],    // #2e201c lash
    [44, 24, 52],    // #2c1834 sorceress lash
    [52, 32, 40],    // #342028 dark witch shadow
    [108, 64, 68],   // #6c4044 dark witch lid
    [144, 64, 54],   // #904036 scar
    [194, 106, 88],  // #c26a58 scar light
    [152, 72, 62],   // #98483e ciri scar
    [196, 114, 98],  // #c47262 ciri scar light
    [38, 24, 20],    // #261814 eyepatch
    [62, 40, 30],    // #3e281e eyepatch mid
    [92, 60, 42],    // #5c3c2a eyepatch highlight
    [212, 172, 76],  // #d4ac4c monocle gold
    [146, 108, 42],  // #926c2a monocle gold shadow
    [46, 24, 22],    // #2e1816 hollow shadow
    [116, 62, 44],   // #743e2c hollow socket
  ];

  function isProtectedEyePixel(r, g, b) {
    if (classifySkinTone(r, g, b)) return true;
    for (let j = 0; j < EYE_NON_IRIS_REF.length; j++) {
      const ref = EYE_NON_IRIS_REF[j];
      if (colorDistSq(r, g, b, ref[0], ref[1], ref[2]) <= 45) return true;
    }
    return false;
  }

  function getEyeColoredSprite(cacheId, img, eyeHex, skinHex, partId) {
    const needSkin = skinHex && skinHex !== 'original';
    const needEye = eyeHex && eyeHex !== 'original' && !String(partId).startsWith('blindfold') && partId !== 'smoke_shades';
    if (!img || (!needSkin && !needEye)) return img;

    const key = `eye|${cacheId}|${eyeHex || 'orig'}|${skinHex || 'orig'}`;
    const hit = recolorCache.get(key);
    if (hit) return hit;

    const skinRamp = needSkin ? buildSkinRamp(skinHex) : null;
    const eyeRgb = needEye ? hexToRgb(eyeHex) : null;
    let eyeBright = null, eyeDeep = null;
    if (eyeRgb) {
      const [eh, es, el] = rgbToHsl(eyeRgb[0], eyeRgb[1], eyeRgb[2]);
      eyeBright = hslToRgb(eh, es, clamp01(Math.max(0.24, Math.min(0.86, el))));
      eyeDeep = hslToRgb(eh - 0.015, clamp01(es * 1.05), clamp01(Math.max(0.11, el * 0.54)));
    }

    const out = createRecoloredCanvas(img, (data, w, h) => {
      // Classify iris pixels first on original colors before skin recolor mutates them
      const coloredIrisIdx = [];
      const darkPupilIdx = [];
      if (eyeBright) {
        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 3] < 128) continue;
          const r = data[i], g = data[i + 1], b = data[i + 2];
          if (colorDistSq(r, g, b, 48, 26, 22) <= 36) {
            darkPupilIdx.push(i);
          } else if (!isProtectedEyePixel(r, g, b)) {
            coloredIrisIdx.push(i);
          }
        }
      }

      // 1. Recolor skin eyelids to match selected skin tone
      if (skinRamp) {
        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 3] < 128) continue;
          const r = data[i], g = data[i + 1], b = data[i + 2];
          const tone = classifySkinTone(r, g, b);
          if (tone && tone !== 'deep') {
            const c = skinRamp[tone];
            data[i] = c[0]; data[i + 1] = c[1]; data[i + 2] = c[2];
          }
        }
      }

      // 2. Recolor irises
      if (eyeBright) {
        if (coloredIrisIdx.length > 0) {
          let minL = 1, maxL = 0;
          for (const idx of coloredIrisIdx) {
            const lum = (0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2]) / 255;
            if (lum < minL) minL = lum;
            if (lum > maxL) maxL = lum;
          }
          const span = maxL - minL;
          for (const idx of coloredIrisIdx) {
            const lum = (0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2]) / 255;
            const t = span > 0.05 ? clamp01((lum - minL) / span) : 0.85;
            const c = lerpRgb(eyeDeep, eyeBright, t);
            data[idx] = c[0]; data[idx + 1] = c[1]; data[idx + 2] = c[2];
          }
        } else if (darkPupilIdx.length > 0) {
          // Dark-pupil style eyes (default, side_rogue, eyepatch, etc.): color lower row bright iris, upper row deep shade
          let maxY = 0;
          for (const idx of darkPupilIdx) {
            const py = Math.floor((idx / 4) / w);
            if (py > maxY) maxY = py;
          }
          for (const idx of darkPupilIdx) {
            const py = Math.floor((idx / 4) / w);
            const c = py >= maxY ? eyeBright : eyeDeep;
            data[idx] = c[0]; data[idx + 1] = c[1]; data[idx + 2] = c[2];
          }
        }
      }
    });
    return cachePut(key, out);
  }

  function getBodyMorph(loadout) {
    return (loadout && loadout.bodyMorph) ? loadout.bodyMorph : DEFAULT_BODY_MORPH;
  }

  function resolveBodyVariantId(genderId, buildVal) {
    if (genderId === 'female') {
      if (buildVal < 34) return 'slim';
      if (buildVal > 66) return 'athletic';
      return 'standard';
    }
    if (buildVal < 34) return 'lean';
    if (buildVal > 66) return 'heavy';
    return 'standard';
  }

  function syncBodyVariant(genderId, loadout) {
    const morph = getBodyMorph(loadout);
    loadout.body = resolveBodyVariantId(genderId, morph.build);
  }

  function computeBodyMetrics(genderId, loadout) {
    const m = getBodyMorph(loadout);
    const buildT = (m.build - 50) / 50;        // -1 .. +1
    const shoulderT = (m.shoulder - 50) / 50;  // -1 .. +1
    const heightT = (m.height - 50) / 50;      // -1 .. +1
    const headT = (m.headScale - 50) / 50;     // -1 .. +1

    const cx = genderId === 'female' ? 16.5 : 16;
    const torsoHalfW = genderId === 'female' ? 4.5 : 6;
    const hipY = 36;
    const neckY = 22;

    const waistSx = 1 + buildT * 0.24;
    const chestSx = Math.max(0.72, Math.min(1.38, 1 + buildT * 0.22 + shoulderT * 0.16));
    const armSx = Math.max(0.8, Math.min(1.26, 1 + buildT * 0.18 + shoulderT * 0.06));
    const legSx = Math.max(0.8, Math.min(1.24, 1 + buildT * 0.20));

    const legSy = 1 + heightT * 0.24;
    const torsoSy = 1 + heightT * 0.16;
    const headS = 1 + headT * 0.18;

    const newHipY = FEET_Y - (FEET_Y - hipY) * legSy;
    const newNeckY = newHipY - (hipY - neckY) * torsoSy;
    const shoulderShift = torsoHalfW * (chestSx - 1);

    const isDefault = m.build === 50 && m.shoulder === 50 && m.height === 50 && m.headScale === 50;
    return {
      isDefault,
      cx,
      torsoHalfW,
      hipY,
      neckY,
      waistSx,
      chestSx,
      armSx,
      legSx,
      legSy,
      torsoSy,
      headS,
      newHipY,
      newNeckY,
      shoulderShift,
    };
  }

  function getBodySummaryLabel(genderId, loadout) {
    const m = getBodyMorph(loadout);
    if (m.build === 50 && m.shoulder === 50 && m.height === 50 && m.headScale === 50) {
      return '标准';
    }
    const tags = [];
    if (m.build < 38) tags.push(genderId === 'female' ? '纤细' : '精瘦');
    else if (m.build > 62) tags.push(genderId === 'female' ? '健美' : '壮硕');
    if (m.height < 38) tags.push('矮');
    else if (m.height > 62) tags.push('高');
    if (m.shoulder < 36) tags.push('窄肩');
    else if (m.shoulder > 64) tags.push('宽肩');
    if (m.headScale < 36) tags.push('小头');
    else if (m.headScale > 64) tags.push('大头');
    return tags.length > 0 ? tags.slice(0, 2).join('·') : `体格${m.build}%`;
  }

  // Player state in 2D test scene (Distance-Adaptive Checkers Hop: Short A-B-C-D-E vs Big Leap A-C-E!)
  const SMALL_HOP_STEP = 18;
  const BIG_HOP_STEP = 44;
  const BIG_HOP_DIST_THRESHOLD = 46;
  const SMALL_HOP_REST = 0.04;
  const BIG_HOP_REST = 0.068;
  const player = {
    x: 160,
    y: 126,
    facing: 'right',
    moving: false,
    targetX: null,
    targetY: null,
    frame: 0,
    frameAcc: 0,
    // Discrete checkers-style hop arc state
    hopping: false,
    hopIsBig: false,
    hopTime: 0,
    hopDur: 0.17,
    hopPeak: 6,
    hopStartX: 160,
    hopStartY: 126,
    hopEndX: 160,
    hopEndY: 126,
    hopY: 0,
    hopRest: 0,
    landRipple: 0,
    landRippleMax: 0.16,
    landRippleBig: false,
    keyHopStreak: 0,
    lastKeyDirX: 0,
    lastKeyDirY: 0,
  };

  // Arena bounds & Y-sorted props
  const ARENA = { minX: 28, maxX: 292, minY: 74, maxY: 164 };
  const PROPS = [
    { type: 'crate',   x: 68,  y: 94,  w: 22, h: 18, colY: 94,  halfW: 11, halfH: 6 },
    { type: 'crate',   x: 244, y: 102, w: 22, h: 18, colY: 102, halfW: 11, halfH: 6 },
    { type: 'barrel',  x: 92,  y: 100, w: 12, h: 16, colY: 100, halfW: 6,  halfH: 5 },
    { type: 'sandbag', x: 160, y: 84,  w: 44, h: 12, colY: 84,  halfW: 22, halfH: 5 },
    { type: 'barrel',  x: 226, y: 148, w: 12, h: 16, colY: 148, halfW: 6,  halfH: 5 },
    { type: 'crate',   x: 80,  y: 150, w: 22, h: 18, colY: 150, halfW: 11, halfH: 6 },
  ];

  // Ambient dust motes & footstep puffs
  const motes = Array.from({ length: 18 }, (_, i) => ({
    x: (i * 37) % LOGICAL_W,
    y: 44 + ((i * 29) % 128),
    vx: 3 + (i % 4),
    vy: -1 + (i % 3) * 0.5,
    a: 0.25 + (i % 4) * 0.12,
  }));
  const puffs = [];
  let puffCooldown = 0;
  const keys = Object.create(null);

  // Offscreen pixel-art test yard background
  const bgCanvas = document.createElement('canvas');
  bgCanvas.width = LOGICAL_W;
  bgCanvas.height = LOGICAL_H;

  function buildTestSceneBackground() {
    const ctx = bgCanvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;

    // 1. Bunker backdrop wall (y=0..56)
    ctx.fillStyle = '#242a31';
    ctx.fillRect(0, 0, LOGICAL_W, 56);
    for (let x = 0; x < LOGICAL_W; x += 32) {
      ctx.fillStyle = '#2c333c';
      ctx.fillRect(x + 1, 4, 30, 44);
      ctx.fillStyle = '#1e2329';
      ctx.fillRect(x, 0, 1, 56);
      ctx.fillStyle = '#3b4550';
      ctx.fillRect(x + 3, 7, 2, 2);
      ctx.fillRect(x + 27, 7, 2, 2);
    }
    for (const vx of [44, 148, 252]) {
      ctx.fillStyle = '#171b20';
      ctx.fillRect(vx, 14, 24, 14);
      ctx.fillStyle = '#323a44';
      for (let vy = 16; vy < 27; vy += 3) ctx.fillRect(vx + 2, vy, 20, 1);
    }
    for (const lx of [96, 224]) {
      ctx.fillStyle = '#3c4550';
      ctx.fillRect(lx - 4, 10, 8, 4);
      ctx.fillStyle = '#f2b84b';
      ctx.fillRect(lx - 2, 13, 4, 2);
      ctx.fillStyle = 'rgba(242, 184, 75, 0.08)';
      ctx.fillRect(lx - 14, 15, 28, 34);
      ctx.fillStyle = 'rgba(242, 184, 75, 0.05)';
      ctx.fillRect(lx - 22, 49, 44, 20);
    }

    // Wall baseboard & hazard caution stripe
    ctx.fillStyle = '#181c21';
    ctx.fillRect(0, 48, LOGICAL_W, 10);
    for (let x = 0; x < LOGICAL_W; x += 12) {
      ctx.fillStyle = '#c8922f';
      ctx.fillRect(x, 51, 6, 4);
      ctx.fillStyle = '#22262b';
      ctx.fillRect(x + 6, 51, 6, 4);
    }
    ctx.fillStyle = '#14171b';
    ctx.fillRect(0, 56, LOGICAL_W, 2);

    // 2. Concrete floor tiles (y=58..180)
    ctx.fillStyle = '#3d444d';
    ctx.fillRect(0, 58, LOGICAL_W, LOGICAL_H - 58);

    const tileW = 20, tileH = 16;
    for (let ty = 0; ty < 8; ty++) {
      for (let tx = 0; tx < 16; tx++) {
        const px = tx * tileW;
        const py = 58 + ty * tileH;
        const hash = (tx * 17 + ty * 31) % 7;
        ctx.fillStyle = hash === 0 ? '#434b55' : (hash === 3 ? '#394048' : '#3e464f');
        ctx.fillRect(px + 1, py + 1, tileW - 2, tileH - 2);
        ctx.fillStyle = '#4a535e';
        ctx.fillRect(px + 1, py + 1, tileW - 2, 1);
        ctx.fillStyle = '#31373f';
        ctx.fillRect(px, py + tileH - 1, tileW, 1);
        ctx.fillRect(px + tileW - 1, py, 1, tileH);
        if ((tx * 13 + ty * 7) % 11 === 0) {
          ctx.fillStyle = '#2d333a';
          ctx.fillRect(px + 5, py + 6, 3, 1);
          ctx.fillRect(px + 7, py + 7, 2, 1);
        }
      }
    }

    // Center tactical staging pad
    ctx.strokeStyle = 'rgba(230, 169, 70, 0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(122.5, 98.5, 75, 45);
    ctx.fillStyle = 'rgba(230, 169, 70, 0.16)';
    for (const [bx, by] of [[123, 99], [193, 99], [123, 139], [193, 139]]) {
      ctx.fillRect(bx, by, 4, 4);
    }

    // Side border curbs
    ctx.fillStyle = '#262b32';
    ctx.fillRect(0, 58, 12, LOGICAL_H - 58);
    ctx.fillRect(LOGICAL_W - 12, 58, 12, LOGICAL_H - 58);
    ctx.fillRect(0, LOGICAL_H - 8, LOGICAL_W, 8);
    ctx.fillStyle = '#1b1f24';
    ctx.fillRect(12, 58, 1, LOGICAL_H - 66);
    ctx.fillRect(LOGICAL_W - 13, 58, 1, LOGICAL_H - 66);
    ctx.fillRect(12, LOGICAL_H - 9, LOGICAL_W - 24, 1);
  }

  function drawProp(ctx, p) {
    const x = Math.round(p.x - p.w / 2);
    const y = Math.round(p.y - p.h);

    ctx.fillStyle = 'rgba(15, 18, 22, 0.42)';
    ctx.fillRect(x - 1, p.y - 2, p.w + 2, 4);

    if (p.type === 'crate') {
      ctx.fillStyle = '#2a1d17';
      ctx.fillRect(x, y, p.w, p.h);
      ctx.fillStyle = '#73533a';
      ctx.fillRect(x + 1, y + 1, p.w - 2, p.h - 2);
      ctx.fillStyle = '#926d4d';
      ctx.fillRect(x + 1, y + 1, p.w - 2, 4);
      ctx.fillStyle = '#563c29';
      ctx.fillRect(x + 3, y + 5, p.w - 6, p.h - 8);
      ctx.fillStyle = '#856143';
      ctx.fillRect(x + 4, y + 6, p.w - 8, 2);
      ctx.fillRect(x + 4, y + 10, p.w - 8, 2);
      ctx.fillStyle = '#b9c2cc';
      ctx.fillRect(x + 2, y + 2, 1, 1);
      ctx.fillRect(x + p.w - 3, y + 2, 1, 1);
      ctx.fillRect(x + 2, y + p.h - 3, 1, 1);
      ctx.fillRect(x + p.w - 3, y + p.h - 3, 1, 1);
    } else if (p.type === 'barrel') {
      ctx.fillStyle = '#232724';
      ctx.fillRect(x + 1, y, p.w - 2, p.h);
      ctx.fillRect(x, y + 1, p.w, p.h - 2);
      ctx.fillStyle = '#4e5d4c';
      ctx.fillRect(x + 1, y + 2, p.w - 2, p.h - 4);
      ctx.fillStyle = '#687a64';
      ctx.fillRect(x + 2, y + 2, 3, p.h - 4);
      ctx.fillStyle = '#323c31';
      ctx.fillRect(x + 1, y + 5, p.w - 2, 2);
      ctx.fillRect(x + 1, y + 11, p.w - 2, 2);
      ctx.fillStyle = '#7f937a';
      ctx.fillRect(x + 2, y + 1, p.w - 4, 1);
    } else if (p.type === 'sandbag') {
      ctx.fillStyle = '#2e261d';
      ctx.fillRect(x, y + 2, p.w, p.h - 2);
      for (let bx = x + 1; bx < x + p.w - 2; bx += 11) {
        ctx.fillStyle = '#9c8663';
        ctx.fillRect(bx, y + 3, 10, 4);
        ctx.fillStyle = '#b79f78';
        ctx.fillRect(bx + 1, y + 3, 7, 2);
        ctx.fillStyle = '#7c694b';
        ctx.fillRect(bx, y + 8, 10, 3);
      }
    }
  }

  // ===== IMAGE PRELOADER =====
  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });
  }

  function preloadAllPaperDollAssets() {
    const jobs = [];
    for (const gid of Object.keys(ASSETS.genders)) {
      const g = ASSETS.genders[gid];
      const store = { headBase: null, hair: {}, eyes: {}, body: {}, arms: {}, legs: {} };
      IMAGES[gid] = store;

      jobs.push(loadImage(g.headBase).then(im => { store.headBase = im; }));
      for (const item of g.parts.hair) {
        jobs.push(loadImage(item.img).then(im => { store.hair[item.id] = im; }));
      }
      for (const item of g.parts.eyes) {
        store.eyes[item.id] = {};
        for (const st of ['open', 'half', 'full']) {
          jobs.push(loadImage(item[st]).then(im => { store.eyes[item.id][st] = im; }));
        }
      }
      for (const item of g.parts.body) {
        jobs.push(loadImage(item.img).then(im => { store.body[item.id] = im; }));
      }
      for (const item of g.parts.arms) {
        store.arms[item.id] = {};
        jobs.push(loadImage(item.left).then(im => { store.arms[item.id].left = im; }));
        jobs.push(loadImage(item.right).then(im => { store.arms[item.id].right = im; }));
      }
      for (const item of g.parts.legs) {
        store.legs[item.id] = {};
        jobs.push(loadImage(item.left).then(im => { store.legs[item.id].left = im; }));
        jobs.push(loadImage(item.right).then(im => { store.legs[item.id].right = im; }));
      }
    }
    if (PEDESTALS && PEDESTALS.items) {
      for (const item of PEDESTALS.items) {
        jobs.push(loadImage(item.img).then(im => { PEDESTAL_IMAGES[item.id] = im; }));
      }
    }
    return Promise.all(jobs);
  }

  // ===== LIVE 8-LAYER PAPER-DOLL COMPOSITOR =====
  function drawStaggeredArm(ctx, img, shDy, fistDy) {
    if (!img) return;
    if (shDy === fistDy) {
      ctx.drawImage(img, 0, shDy);
      return;
    }
    // Upper arm (y=0..31) moves with shoulder, forearm/fist (y=32..47) trails 1 frame!
    ctx.drawImage(img, 0, 0, FW, 32, 0, shDy, FW, 32);
    // Seamless 1px wrist bridge when fist trails below shoulder
    if (fistDy > shDy) {
      ctx.drawImage(img, 0, 31, FW, 2, 0, 31 + fistDy, FW, 2);
    }
    ctx.drawImage(img, 0, 32, FW, FH - 32, 0, 32 + fistDy, FW, FH - 32);
  }

  function drawTransformedArm(ctx, img, shDy, fistDy, side, metrics) {
    if (!img) return;
    ctx.save();
    if (metrics.isDefault) {
      ctx.translate(BUF_PAD_X, BUF_PAD_Y);
      drawStaggeredArm(ctx, img, shDy, fistDy);
      ctx.restore();
      return;
    }
    const dir = side === 'left' ? -1 : 1;
    const anchorX = metrics.cx + dir * metrics.torsoHalfW;
    ctx.translate(
      BUF_PAD_X + anchorX + dir * metrics.shoulderShift,
      BUF_PAD_Y + metrics.newHipY
    );
    ctx.scale(metrics.armSx, metrics.torsoSy);
    ctx.translate(-anchorX, -metrics.hipY);
    drawStaggeredArm(ctx, img, shDy, fistDy);
    ctx.restore();
  }

  function drawBreathingTorso(ctx, img, chestDy, metrics) {
    if (!img) return;
    if (metrics.isDefault) {
      ctx.save();
      ctx.translate(BUF_PAD_X, BUF_PAD_Y);
      if (chestDy === 0) {
        ctx.drawImage(img, 0, 0);
      } else {
        // Upper ribcage (y=0..32) lifts -1px while lower waist (y=31..47) bridges seamlessly to pelvis!
        ctx.drawImage(img, 0, 31, FW, FH - 31, 0, 31, FW, FH - 31);
        ctx.drawImage(img, 0, 0, FW, 32, 0, chestDy, FW, 32);
      }
      ctx.restore();
      return;
    }

    // Lower waist / pelvis (y=30..47): scales with waistSx, anchored at (cx, hipY) -> (cx, newHipY)
    ctx.save();
    ctx.translate(BUF_PAD_X + metrics.cx, BUF_PAD_Y + metrics.newHipY);
    ctx.scale(metrics.waistSx, metrics.torsoSy);
    ctx.translate(-metrics.cx, -metrics.hipY);
    ctx.drawImage(img, 0, 30, FW, FH - 30, 0, 30, FW, FH - 30);
    ctx.restore();

    // Upper ribcage / chest (y=0..32): scales with chestSx, anchored at (cx, hipY) -> (cx, newHipY)
    ctx.save();
    ctx.translate(BUF_PAD_X + metrics.cx, BUF_PAD_Y + metrics.newHipY);
    ctx.scale(metrics.chestSx, metrics.torsoSy);
    ctx.translate(-metrics.cx, -metrics.hipY);
    ctx.drawImage(img, 0, 0, FW, 32, 0, chestDy, FW, 32);
    ctx.restore();
  }

  function renderDollToBuffer(genderId, loadout, frameIdx) {
    const store = IMAGES[genderId];
    if (!store) return;
    const kf = TIMELINE[frameIdx % FCOUNT];
    const metrics = computeBodyMetrics(genderId, loadout);
    const colors = getLoadoutColors(loadout);

    dollCtx.clearRect(0, 0, BUF_W, BUF_H);
    dollCtx.imageSmoothingEnabled = false;

    const armPair = store.arms[loadout.arms];
    const legPair = store.legs[loadout.legs];
    const bodyId = resolveBodyVariantId(genderId, getBodyMorph(loadout).build);
    const rawBodyImg = store.body[bodyId] || store.body[loadout.body];
    const eyeSet = store.eyes[loadout.eyes];
    const rawHairImg = store.hair[loadout.hair];

    const armRightImg = armPair ? getSkinColoredSprite(`${genderId}_armR_${loadout.arms}`, armPair.right, colors.skin) : null;
    const armLeftImg  = armPair ? getSkinColoredSprite(`${genderId}_armL_${loadout.arms}`, armPair.left, colors.skin) : null;
    const legRightImg = legPair ? getSkinColoredSprite(`${genderId}_legR_${loadout.legs}`, legPair.right, colors.skin) : null;
    const legLeftImg  = legPair ? getSkinColoredSprite(`${genderId}_legL_${loadout.legs}`, legPair.left, colors.skin) : null;
    const bodyImg     = getSkinColoredSprite(`${genderId}_body_${bodyId}`, rawBodyImg, colors.skin);
    const headBaseImg = getSkinColoredSprite(`${genderId}_headBase`, store.headBase, colors.skin);
    const eyeImg      = (eyeSet && eyeSet[kf.blink])
      ? getEyeColoredSprite(`${genderId}_eye_${loadout.eyes}_${kf.blink}`, eyeSet[kf.blink], colors.eyes, colors.skin, loadout.eyes)
      : null;
    const hairImg     = getHairColoredSprite(`${genderId}_hair_${loadout.hair}`, rawHairImg, colors.hair, loadout.hair);

    // 1. Far right arm
    if (armRightImg) drawTransformedArm(dollCtx, armRightImg, kf.shDy, kf.fistDy, 'right', metrics);

    // 2-3. Planted legs (anchored at y=FEET_Y baseline)
    if (legRightImg || legLeftImg) {
      dollCtx.save();
      if (metrics.isDefault) {
        dollCtx.translate(BUF_PAD_X, BUF_PAD_Y);
      } else {
        dollCtx.translate(BUF_PAD_X + metrics.cx, BUF_FEET_Y);
        dollCtx.scale(metrics.legSx, metrics.legSy);
        dollCtx.translate(-metrics.cx, -FEET_Y);
      }
      if (legRightImg) dollCtx.drawImage(legRightImg, 0, 0);
      if (legLeftImg) dollCtx.drawImage(legLeftImg, 0, 0);
      dollCtx.restore();
    }

    // 4. Breathing torso build (includes base underwear)
    drawBreathingTorso(dollCtx, bodyImg, kf.chestDy, metrics);

    // 5. Near left arm
    if (armLeftImg) drawTransformedArm(dollCtx, armLeftImg, kf.shDy, kf.fistDy, 'left', metrics);

    // 6-8. Head shell + Eyes + Hair (uniform headS anchored at neck join)
    dollCtx.save();
    if (metrics.isDefault) {
      dollCtx.translate(BUF_PAD_X, BUF_PAD_Y + kf.headDy);
    } else {
      dollCtx.translate(BUF_PAD_X + metrics.cx, BUF_PAD_Y + metrics.newNeckY + kf.headDy);
      dollCtx.scale(metrics.headS, metrics.headS);
      dollCtx.translate(-metrics.cx, -metrics.neckY);
    }
    if (headBaseImg) dollCtx.drawImage(headBaseImg, 0, 0);
    if (eyeImg) dollCtx.drawImage(eyeImg, 0, 0);
    if (hairImg) dollCtx.drawImage(hairImg, 0, 0);
    dollCtx.restore();
  }

  function drawPaperDoll(ctx, genderId, loadout, facing, frameIdx, footX, footY, scale = 1, hopY = 0) {
    renderDollToBuffer(genderId, loadout, frameIdx);
    const drawW = BUF_W * scale;
    const drawH = BUF_H * scale;
    const dx = Math.round(footX - drawW / 2);
    const dy = Math.round(footY - BUF_FEET_Y * scale - hopY);

    ctx.imageSmoothingEnabled = false;
    if (facing === 'left') {
      ctx.save();
      ctx.translate(dx + drawW, dy);
      ctx.scale(-1, 1);
      ctx.drawImage(dollBuf, 0, 0, BUF_W, BUF_H, 0, 0, drawW, drawH);
      ctx.restore();
    } else {
      ctx.drawImage(dollBuf, 0, 0, BUF_W, BUF_H, dx, dy, drawW, drawH);
    }
  }

  // ===== WARDROBE UI LOGIC =====
  function getPartLabel(genderId, catKey, partId) {
    const list = ASSETS.genders[genderId].parts[catKey];
    const found = list.find(it => it.id === partId);
    return found ? found.label : partId;
  }

  function syncDyeChannelToCategory(catKey) {
    if (catKey === 'hair') activeDyeChannel = 'hair';
    else if (catKey === 'eyes') activeDyeChannel = 'eyes';
    else activeDyeChannel = 'skin';
  }

  function renderCategoryTabs() {
    catTabsEl.innerHTML = '';
    const g = ASSETS.genders[selectedGender];
    for (const cat of CATEGORIES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cat-tab' + (cat.key === activeCategory ? ' active' : '');
      const countText = cat.key === 'body' ? '' : ` (${g.parts[cat.key].length})`;
      btn.innerHTML = `<span class="cat-icon">${cat.icon}</span><span>${cat.label}${countText}</span>`;
      btn.addEventListener('click', () => {
        activeCategory = cat.key;
        activeSubgroup = 'all';
        syncDyeChannelToCategory(cat.key);
        renderWardrobe();
      });
      catTabsEl.appendChild(btn);
    }
  }

  function renderSubFilters() {
    if (!subFiltersEl) return;
    const subs = (ASSETS.subgroups && ASSETS.subgroups[activeCategory]) || null;
    if (!subs || subs.length === 0) {
      subFiltersEl.classList.add('hidden');
      subFiltersEl.innerHTML = '';
      return;
    }
    subFiltersEl.classList.remove('hidden');
    subFiltersEl.innerHTML = '';
    const allItems = ASSETS.genders[selectedGender].parts[activeCategory];
    for (const sg of subs) {
      const cnt = sg.key === 'all' ? allItems.length : allItems.filter(it => it.group === sg.key).length;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sub-pill' + (sg.key === activeSubgroup ? ' active' : '');
      btn.textContent = sg.key === 'all' ? `全部 (${cnt})` : `${sg.label} (${cnt})`;
      btn.addEventListener('click', () => {
        activeSubgroup = sg.key;
        renderSubFilters();
        renderOptionsGrid();
      });
      subFiltersEl.appendChild(btn);
    }
  }

  function renderDyeBar() {
    if (!dyeBarEl) return;
    const loadout = loadouts[selectedGender];
    const colors = getLoadoutColors(loadout);
    const channelObj = DYE_CHANNELS.find(c => c.key === activeDyeChannel) || DYE_CHANNELS[0];
    const curVal = colors[channelObj.key] || 'original';

    dyeBarEl.innerHTML = '';

    // Left: 3 quick channel pills (发色 / 瞳色 / 肤色)
    const chSwitch = document.createElement('div');
    chSwitch.className = 'dye-channels';
    for (const ch of DYE_CHANNELS) {
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.className = 'dye-ch-btn' + (ch.key === activeDyeChannel ? ' active' : '');
      const chVal = colors[ch.key] || 'original';
      const dotStyle = chVal !== 'original' ? `style="background:${chVal}"` : '';
      const dotClass = chVal !== 'original' ? 'dye-ch-dot custom' : 'dye-ch-dot';
      pill.innerHTML = `<span class="${dotClass}" ${dotStyle}></span><span>${ch.label}</span>`;
      pill.addEventListener('click', () => {
        activeDyeChannel = ch.key;
        renderDyeBar();
      });
      chSwitch.appendChild(pill);
    }
    dyeBarEl.appendChild(chSwitch);

    // Right: Swatches + Custom Color Picker
    const swatchRow = document.createElement('div');
    swatchRow.className = 'dye-swatches';

    let matchedPreset = false;
    for (const sw of channelObj.swatches) {
      const isSelected = curVal.toLowerCase() === sw.id.toLowerCase();
      if (isSelected) matchedPreset = true;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.title = `${channelObj.label}：${sw.label}`;
      btn.setAttribute('aria-label', `${channelObj.label}：${sw.label}`);
      if (sw.id === 'original') {
        btn.className = 'dye-orig-btn' + (isSelected ? ' selected' : '');
        btn.textContent = '原色';
      } else {
        btn.className = 'dye-swatch' + (isSelected ? ' selected' : '');
        btn.style.background = sw.hex;
      }
      btn.addEventListener('click', () => {
        loadout.colors[channelObj.key] = sw.id;
        renderDyeBar();
        if (activeCategory !== 'body') renderOptionsGrid();
      });
      swatchRow.appendChild(btn);
    }

    // Custom full-spectrum color input
    const pickerWrap = document.createElement('label');
    pickerWrap.className = 'dye-custom-wrap' + (!matchedPreset && curVal !== 'original' ? ' selected' : '');
    pickerWrap.title = `自定义${channelObj.label}`;
    const picker = document.createElement('input');
    picker.type = 'color';
    picker.className = 'dye-custom-input';
    picker.value = curVal !== 'original' ? curVal : channelObj.defaultPicker;
    picker.setAttribute('aria-label', `自定义${channelObj.label}`);

    const pickerIcon = document.createElement('span');
    pickerIcon.className = 'dye-custom-icon';
    pickerIcon.textContent = '+';
    if (!matchedPreset && curVal !== 'original') {
      pickerWrap.style.background = curVal;
      pickerIcon.textContent = '';
    }

    picker.addEventListener('input', () => {
      loadout.colors[channelObj.key] = picker.value;
      pickerWrap.classList.add('selected');
      pickerWrap.style.background = picker.value;
      pickerIcon.textContent = '';
      // Clear preset highlight + update active channel dot smoothly without tearing down the color input
      swatchRow.querySelectorAll('.dye-swatch.selected, .dye-orig-btn.selected').forEach(el => el.classList.remove('selected'));
      const activeDot = chSwitch.querySelector('.dye-ch-btn.active .dye-ch-dot');
      if (activeDot) {
        activeDot.classList.add('custom');
        activeDot.style.background = picker.value;
      }
    });
    picker.addEventListener('change', () => {
      if (activeCategory !== 'body') renderOptionsGrid();
    });

    pickerWrap.appendChild(picker);
    pickerWrap.appendChild(pickerIcon);
    swatchRow.appendChild(pickerWrap);

    dyeBarEl.appendChild(swatchRow);
  }

  function drawOptionThumbnail(canvas, genderId, catKey, partId) {
    const tempLoadout = Object.assign({}, loadouts[genderId]);
    tempLoadout[catKey] = partId;
    const metrics = computeBodyMetrics(genderId, tempLoadout);
    renderDollToBuffer(genderId, tempLoadout, 0);

    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = false;

    // Smart framing per body zone (accounting for buffer padding & height morph!)
    const headShiftY = Math.round(metrics.newNeckY - metrics.neckY);
    let sx = 0, sy = 4, sw = 32, sh = 42;
    if (catKey === 'hair') {
      sx = 3; sy = 2 + headShiftY; sw = 26; sh = 26;
    } else if (catKey === 'eyes') {
      sx = 6; sy = 8 + headShiftY; sw = 20; sh = 18;
    } else if (catKey === 'body' || catKey === 'arms') {
      sx = 2; sy = 18 + Math.round(headShiftY * 0.5); sw = 28; sh = 24;
    } else if (catKey === 'legs') {
      sx = 4; sy = 28; sw = 24; sh = 20;
    }

    const srcX = Math.max(0, Math.min(BUF_W - sw, BUF_PAD_X + sx));
    const srcY = Math.max(0, Math.min(BUF_H - sh, BUF_PAD_Y + sy));

    const scale = Math.min(canvas.width / sw, canvas.height / sh);
    const dw = Math.round(sw * scale);
    const dh = Math.round(sh * scale);
    const dx = Math.round((canvas.width - dw) / 2);
    const dy = Math.round((canvas.height - dh) / 2);
    ctx.drawImage(dollBuf, srcX, srcY, sw, sh, dx, dy, dw, dh);
  }

  function updateBodyChipLive() {
    const bodyChipVal = equippedStripEl.querySelector('[data-eq-key="body"] .eq-val');
    if (bodyChipVal) {
      bodyChipVal.textContent = getBodySummaryLabel(selectedGender, loadouts[selectedGender]);
    }
  }

  function renderBodySliders() {
    const loadout = loadouts[selectedGender];
    const morph = getBodyMorph(loadout);

    optionsGridEl.classList.add('is-sliders');
    optionsGridEl.innerHTML = '';

    const panel = document.createElement('div');
    panel.className = 'body-sliders-panel';

    const footerSummary = document.createElement('span');
    footerSummary.className = 'body-summary-text';
    const refreshFooterSummary = () => {
      const buildDef = BODY_SLIDER_DEFS[0];
      const heightDef = BODY_SLIDER_DEFS[2];
      footerSummary.textContent = `当前体格：${buildDef.describe(morph.build, selectedGender)} · ${heightDef.formatVal(morph.height, selectedGender)}`;
    };

    for (const def of BODY_SLIDER_DEFS) {
      const val = morph[def.key];

      const row = document.createElement('div');
      row.className = 'body-slider-card';

      const head = document.createElement('div');
      head.className = 'slider-head';

      const titleWrap = document.createElement('div');
      titleWrap.className = 'slider-title-wrap';
      const titleEl = document.createElement('span');
      titleEl.className = 'slider-label';
      titleEl.innerHTML = `<span class="slider-icon">${def.icon}</span>${def.label}`;
      const descEl = document.createElement('span');
      descEl.className = 'slider-desc-tag';
      descEl.textContent = def.describe(val, selectedGender);
      titleWrap.appendChild(titleEl);
      titleWrap.appendChild(descEl);

      const valBadge = document.createElement('span');
      valBadge.className = 'slider-val-badge';
      valBadge.textContent = def.formatVal(val, selectedGender);

      head.appendChild(titleWrap);
      head.appendChild(valBadge);
      row.appendChild(head);

      const trackWrap = document.createElement('div');
      trackWrap.className = 'slider-track-wrap';

      const midTick = document.createElement('span');
      midTick.className = 'slider-mid-tick' + (val === 50 ? ' at-center' : '');
      trackWrap.appendChild(midTick);

      const input = document.createElement('input');
      input.type = 'range';
      input.min = '0';
      input.max = '100';
      input.step = '1';
      input.value = String(val);
      input.className = 'body-range';
      input.setAttribute('aria-label', def.label);
      input.style.setProperty('--pct', `${val}%`);

      let isPointerDrag = false;
      const applySliderValue = (nextVal, flashReset = false) => {
        morph[def.key] = nextVal;
        syncBodyVariant(selectedGender, loadout);
        input.value = String(nextVal);
        input.style.setProperty('--pct', `${nextVal}%`);
        midTick.classList.toggle('at-center', nextVal === 50);
        valBadge.textContent = def.formatVal(nextVal, selectedGender);
        descEl.textContent = def.describe(nextVal, selectedGender);
        if (flashReset) {
          valBadge.classList.remove('snap-pulse');
          void valBadge.offsetWidth;
          valBadge.classList.add('snap-pulse');
        }
        refreshFooterSummary();
        updateBodyChipLive();
      };

      input.addEventListener('pointerdown', () => { isPointerDrag = true; });
      const endPointer = () => { isPointerDrag = false; };
      input.addEventListener('pointerup', endPointer);
      input.addEventListener('pointercancel', endPointer);
      input.addEventListener('blur', endPointer);

      input.addEventListener('input', () => {
        let nextVal = Number(input.value);
        // Light magnetic snap around 50% (48..52 -> 50) during pointer dragging; keyboard arrows still step by 1%
        if (isPointerDrag && Math.abs(nextVal - 50) <= 2) {
          nextVal = 50;
        }
        applySliderValue(nextVal, false);
      });

      // Double-click anywhere on this slider card to reset just this dimension back to 50%
      row.title = '双击可单项恢复标准 (50%)';
      row.addEventListener('dblclick', (e) => {
        e.preventDefault();
        applySliderValue(50, true);
      });

      trackWrap.appendChild(input);
      row.appendChild(trackWrap);

      const marks = document.createElement('div');
      marks.className = 'slider-marks';
      marks.innerHTML = `<span>${def.minLabel}</span><span>${def.midLabel}</span><span>${def.maxLabel}</span>`;
      row.appendChild(marks);

      panel.appendChild(row);
    }

    const footer = document.createElement('div');
    footer.className = 'body-slider-footer';
    refreshFooterSummary();

    const footerRight = document.createElement('div');
    footerRight.className = 'body-footer-right';
    const tipSpan = document.createElement('span');
    tipSpan.className = 'body-tip-text';
    tipSpan.textContent = '双击单项回中 · 50%磁吸';

    const resetBodyBtn = document.createElement('button');
    resetBodyBtn.type = 'button';
    resetBodyBtn.className = 'btn btn-sm';
    resetBodyBtn.textContent = '↺ 恢复标准体型';
    resetBodyBtn.addEventListener('click', () => {
      loadouts[selectedGender].bodyMorph = Object.assign({}, DEFAULT_BODY_MORPH);
      syncBodyVariant(selectedGender, loadouts[selectedGender]);
      renderWardrobe();
    });

    footerRight.appendChild(tipSpan);
    footerRight.appendChild(resetBodyBtn);
    footer.appendChild(footerSummary);
    footer.appendChild(footerRight);
    panel.appendChild(footer);

    optionsGridEl.appendChild(panel);
  }

  function renderOptionsGrid() {
    if (activeCategory === 'body') {
      renderBodySliders();
      return;
    }

    optionsGridEl.classList.remove('is-sliders');
    const g = ASSETS.genders[selectedGender];
    const allItems = g.parts[activeCategory];
    const items = activeSubgroup === 'all'
      ? allItems
      : allItems.filter(it => it.group === activeSubgroup);
    const curVal = loadouts[selectedGender][activeCategory];

    optionsGridEl.innerHTML = '';
    for (const item of items) {
      const card = document.createElement('div');
      card.className = 'opt-card' + (item.id === curVal ? ' selected' : '');
      card.dataset.partId = item.id;
      card.setAttribute('role', 'button');
      card.tabIndex = 0;

      const check = document.createElement('span');
      check.className = 'opt-check';
      check.textContent = '已选';
      card.appendChild(check);

      const thumbWrap = document.createElement('div');
      thumbWrap.className = 'opt-thumb-wrap';
      const cv = document.createElement('canvas');
      cv.className = 'opt-thumb';
      cv.width = 88;
      cv.height = 84;
      drawOptionThumbnail(cv, selectedGender, activeCategory, item.id);
      thumbWrap.appendChild(cv);
      card.appendChild(thumbWrap);

      const lbl = document.createElement('div');
      lbl.className = 'opt-label';
      lbl.textContent = item.label;
      card.appendChild(lbl);

      const choose = () => {
        loadouts[selectedGender][activeCategory] = item.id;
        for (const el of optionsGridEl.children) {
          el.classList.toggle('selected', el.dataset.partId === item.id);
        }
        renderEquippedStrip();
      };
      card.addEventListener('click', choose);
      card.addEventListener('keydown', (e) => {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          choose();
        }
      });

      optionsGridEl.appendChild(card);
    }
  }

  function renderEquippedStrip() {
    equippedStripEl.innerHTML = '';
    for (const cat of CATEGORIES) {
      const valLabel = cat.key === 'body'
        ? getBodySummaryLabel(selectedGender, loadouts[selectedGender])
        : getPartLabel(selectedGender, cat.key, loadouts[selectedGender][cat.key]);
      const chip = document.createElement('div');
      chip.className = 'eq-chip' + (cat.key === activeCategory ? ' active' : '');
      chip.setAttribute('data-eq-key', cat.key);
      chip.innerHTML = `<span class="eq-key">${cat.label}</span><span class="eq-val">${valLabel}</span>`;
      chip.addEventListener('click', () => {
        activeCategory = cat.key;
        activeSubgroup = 'all';
        syncDyeChannelToCategory(cat.key);
        renderWardrobe();
      });
      equippedStripEl.appendChild(chip);
    }
  }

  function renderPedestalBar() {
    if (!pedestalBarEl || !PEDESTALS || !PEDESTALS.items) return;
    const curPed = loadouts[selectedGender].pedestal || DEFAULT_PEDESTAL_ID;
    pedestalBarEl.innerHTML = '';
    for (const item of PEDESTALS.items) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ped-btn' + (item.id === curPed ? ' selected' : '');
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-checked', String(item.id === curPed));
      btn.title = `底座 ${item.code}：${item.label}`;
      btn.innerHTML = `<span class="ped-code">${item.code}</span><span>${item.label}</span>`;
      btn.addEventListener('click', () => {
        loadouts[selectedGender].pedestal = item.id;
        renderPedestalBar();
      });
      pedestalBarEl.appendChild(btn);
    }
  }

  function renderWardrobe() {
    const g = ASSETS.genders[selectedGender];
    const icon = selectedGender === 'male' ? '♂' : '♀';
    wardrobeTitle.textContent = `${icon} ${g.name} · 部位实时换装`;
    const activeCatObj = CATEGORIES.find(c => c.key === activeCategory);
    if (activeCategory === 'body') {
      wardrobeCount.textContent = `当前：${activeCatObj.label}（${BODY_SLIDER_DEFS.length} 项横拉进度条）· 拖动实时同步`;
    } else {
      const count = g.parts[activeCategory].length;
      wardrobeCount.textContent = `当前：${activeCatObj.label}（共 ${count} 款可选）· 点击即时同步`;
    }
    previewCodeTag.textContent = `${g.code} · 32×48 · 8层纸娃娃`;
    if (previewThemeTag) {
      const tag = loadouts[selectedGender].styleTag;
      if (tag) {
        previewThemeTag.textContent = `✦ ${tag}`;
        previewThemeTag.classList.remove('hidden');
      } else {
        previewThemeTag.textContent = '';
        previewThemeTag.classList.add('hidden');
      }
    }

    btnGenderMale.classList.toggle('selected', selectedGender === 'male');
    btnGenderFemale.classList.toggle('selected', selectedGender === 'female');

    renderCategoryTabs();
    renderPedestalBar();
    renderDyeBar();
    renderSubFilters();
    renderOptionsGrid();
    renderEquippedStrip();
  }

  function selectGender(gid) {
    selectedGender = gid;
    renderWardrobe();
  }

  // ===== AESTHETIC MEDIEVAL LOW-FANTASY RANDOMIZER =====
  // Curated archetypes with coordinated silhouettes, gear materials, color triads, pedestals & natural proportions.
  const PRESERVE_ORIGINAL_EYE_IDS = new Set([
    'sharp_wolf', 'fury_crimson', 'frost_wolf', 'paladin_gold', 'seer_silver',
    'viking_blue', 'berserk_red', 'druid_green', 'kohl_warlock', 'kohl_raven',
    'hollow_amber', 'hollow_soul', 'hollow_abyss', 'hollow_crimson',
    'hetero_gold_blu', 'hetero_red_blk', 'hetero_vio_emr', 'hetero_red_slv',
    'blindfold_white', 'blindfold_black', 'blindfold_blood',
    'noble_monocle', 'alch_specs', 'smoke_shades',
    'cat_fierce', 'cat_gold', 'cat_ruby', 'wolf_valkyrie', 'ciri_scar',
    'sleepy_sorceress', 'sleepy_gold', 'dark_witch', 'kohl_violet',
    'starry_oracle', 'oracle_rune', 'shield_blue_wp', 'forest_green_wp',
  ]);

  const AESTHETIC_ARCHETYPES = {
    male: [
      {
        name: '白狼猎魔人',
        weight: 1.4,
        hairs: ['witcher_rivian', 'witcher_shaved', 'silver_wolf', 'wanderer_halfbun', 'shaved_tallpony', 'shaved_lowbun', 'knight_highpony', 'sidepart_pony'],
        eyes: ['sharp_wolf', 'scar_eye_l', 'scar_eye_r', 'scar_cheek', 'scar_blind_l', 'frost_wolf', 'narrow_assassin', 'weary_dark'],
        gears: [['studded_bracer', 'hunter_tall'], ['leather_bracer', 'hunter_tall'], ['gloves', 'hunter_tall'], ['studded_bracer', 'boots'], ['leather_bracer', 'leather_boots']],
        pedestals: ['runic', 'oak', 'diorama'],
        palettes: [
          { hair: '#dce0e8', eyes: '#f2be38', skin: '#f7c9a6' },
          { hair: 'original', eyes: 'original', skin: 'original' },
          { hair: '#b8bec8', eyes: '#f2be38', skin: '#fce0cc' },
          { hair: '#dce0e8', eyes: '#4cb4f0', skin: '#fce0cc' },
        ],
        body: { build: [48, 59], shoulderOffset: [2, 8], height: [53, 63], head: [45, 51] },
      },
      {
        name: '王庭重装骑士',
        weight: 1.3,
        hairs: ['knight_part', 'noble_wave', 'slick_long_noble', 'slick_short_crop', 'sidepart', 'knight_topknot', 'knight_lowbun', 'veteran_guard'],
        eyes: ['default', 'paladin_gold', 'ice_slit', 'bright_youth', 'squire_amber', 'scar_cheek', 'mole_noble'],
        gears: [['plate_pauldron', 'iron_greaves'], ['iron_vambrace', 'iron_greaves'], ['chainmail', 'chain_legs'], ['plate_pauldron', 'chain_legs'], ['iron_vambrace', 'hunter_tall']],
        pedestals: ['stone', 'oak'],
        palettes: [
          { hair: '#e3b856', eyes: '#4cb4f0', skin: '#f7c9a6' },
          { hair: '#7c4930', eyes: '#c97834', skin: 'original' },
          { hair: '#272833', eyes: '#4cb4f0', skin: '#f7c9a6' },
          { hair: '#dce0e8', eyes: '#f2be38', skin: 'original' },
          { hair: '#4a3428', eyes: 'original', skin: '#dfa070' },
        ],
        body: { build: [53, 64], shoulderOffset: [3, 9], height: [54, 65], head: [45, 50] },
      },
      {
        name: '北境维京战狂',
        weight: 1.2,
        hairs: ['nordic_braid', 'barbarian_mane', 'bandit_dreads', 'shaved_topknot', 'shaved_sidebraid', 'shaved_wolfmullet', 'knight_twinbraid', 'bowl_dreads'],
        eyes: ['viking_blue', 'berserk_red', 'scar_cross', 'scar_eye_l', 'eyepatch_iron', 'sharp_wolf', 'hearty_laugh', 'fury_crimson'],
        gears: [['studded_bracer', 'fur_boots'], ['plate_pauldron', 'fur_boots'], ['leather_bracer', 'fur_boots'], ['bandage', 'fur_boots'], ['studded_bracer', 'wrapped']],
        pedestals: ['diorama', 'oak', 'stone'],
        palettes: [
          { hair: '#e3b856', eyes: '#4cb4f0', skin: 'original' },
          { hair: '#b84a2c', eyes: '#3ec478', skin: '#f7c9a6' },
          { hair: '#7c4930', eyes: '#4cb4f0', skin: '#dfa070' },
          { hair: 'original', eyes: 'original', skin: 'original' },
          { hair: '#c8a45e', eyes: '#4cb4f0', skin: '#dfa070' },
        ],
        body: { build: [56, 68], shoulderOffset: [4, 10], height: [56, 66], head: [44, 50] },
      },
      {
        name: '林地精灵游侠',
        weight: 1.2,
        hairs: ['high_elf_long', 'elven_rebel', 'layered', 'flame_ranger', 'rebel_waves', 'sidepart_mullet', 'rebel_tallpony', 'spiky_pony'],
        eyes: ['squire_emerald', 'frost_wolf', 'druid_green', 'cat_rogue', 'ice_slit', 'default', 'hetero_vio_emr'],
        gears: [['tunic_olive', 'leather_boots'], ['tunic_olive', 'hunter_tall'], ['leather_bracer', 'leather_boots'], ['tunic_olive', 'wrapped'], ['gloves', 'leather_boots']],
        pedestals: ['diorama', 'runic'],
        palettes: [
          { hair: '#dce0e8', eyes: '#3ec478', skin: '#fce0cc' },
          { hair: '#e3b856', eyes: '#3ec478', skin: '#fce0cc' },
          { hair: '#a8462c', eyes: '#3ec478', skin: '#f7c9a6' },
          { hair: '#7c4930', eyes: '#c97834', skin: 'original' },
          { hair: '#3b2a22', eyes: '#f2be38', skin: '#dfa070' },
        ],
        body: { build: [40, 50], shoulderOffset: [0, 5], height: [54, 64], head: [45, 50] },
      },
      {
        name: '绯红王族剑士',
        weight: 1.2,
        hairs: ['slick_curls_lord', 'noble_wave', 'slick_long_noble', 'knight_part', 'minstrel_waves', 'knight_lowbun', 'sidepart'],
        eyes: ['mole_noble', 'noble_monocle', 'look_up_proud', 'glare_right', 'squire_amber', 'gentle_smile', 'default'],
        gears: [['noble_crimson', 'noble_boots'], ['noble_crimson', 'hunter_tall'], ['gloves', 'noble_boots'], ['linen_sleeve', 'noble_boots']],
        pedestals: ['stone', 'oak'],
        palettes: [
          { hair: '#272833', eyes: '#e83f44', skin: '#fce0cc' },
          { hair: '#e3b856', eyes: '#4cb4f0', skin: '#fce0cc' },
          { hair: '#6e3426', eyes: '#c97834', skin: '#f7c9a6' },
          { hair: '#dce0e8', eyes: '#a86ef2', skin: '#fce0cc' },
          { hair: '#272833', eyes: '#f2be38', skin: '#be7c50' },
        ],
        body: { build: [43, 53], shoulderOffset: [1, 6], height: [52, 61], head: [45, 51] },
      },
      {
        name: '暗影刺客影刃',
        weight: 1.2,
        hairs: ['raven_high_pony', 'warlock_raven', 'shaved_tallpony', 'shaved_crop_only', 'rebel_topknot', 'spiky_mullet', 'polish_undercut', 'warrior_midpony'],
        eyes: ['narrow_assassin', 'viper_slit', 'ice_slit', 'kohl_raven', 'blindfold_black', 'eyepatch_l', 'scar_blind_l', 'glare_left'],
        gears: [['gloves', 'boots'], ['studded_bracer', 'boots'], ['bandage', 'boots'], ['gloves', 'hunter_tall'], ['slim', 'boots']],
        pedestals: ['stone', 'runic'],
        palettes: [
          { hair: '#272833', eyes: '#4cb4f0', skin: '#f7c9a6' },
          { hair: '#272833', eyes: '#e83f44', skin: '#fce0cc' },
          { hair: '#343c4a', eyes: '#d8e8f8', skin: '#fce0cc' },
          { hair: '#272833', eyes: '#3ec478', skin: 'original' },
        ],
        body: { build: [40, 50], shoulderOffset: [1, 6], height: [48, 58], head: [46, 51] },
      },
      {
        name: '秘术暗夜术士',
        weight: 1.1,
        hairs: ['warlock_raven', 'high_elf_long', 'slick_curls_lord', 'hermit_lowbun', 'knight_lowbun', 'minstrel_waves', 'rebel_waves'],
        eyes: ['kohl_warlock', 'hollow_soul', 'hollow_amber', 'seer_silver', 'hetero_gold_blu', 'hetero_red_blk', 'sleepy_vet', 'blindfold_white'],
        gears: [['noble_crimson', 'boots'], ['noble_crimson', 'noble_boots'], ['linen_sleeve', 'boots'], ['bandage', 'boots'], ['gloves', 'noble_boots']],
        pedestals: ['runic', 'stone'],
        palettes: [
          { hair: '#272833', eyes: '#a86ef2', skin: '#fce0cc' },
          { hair: '#dce0e8', eyes: '#4cb4f0', skin: '#d8d4de' },
          { hair: '#4b3859', eyes: '#f2be38', skin: '#fce0cc' },
          { hair: '#6e2328', eyes: '#f2be38', skin: '#d8d4de' },
        ],
        body: { build: [39, 49], shoulderOffset: [0, 5], height: [52, 62], head: [45, 51] },
      },
      {
        name: '赤巾流浪佣兵',
        weight: 1.2,
        hairs: ['bandana', 'bandana_long', 'bandana_pony', 'bandana_wild', 'spiky', 'spiky_topknot', 'buzz', 'buzz_topknot', 'merc_topknot'],
        eyes: ['brow_ring', 'scar_cheek', 'patch_pirate', 'eyepatch_r', 'nose_band', 'wink_rogue', 'squint_smile', 'default'],
        gears: [['bandage', 'boots'], ['studded_bracer', 'leather_boots'], ['leather_bracer', 'wrapped'], ['gloves', 'leather_boots'], ['linen_sleeve', 'boots']],
        pedestals: ['oak', 'diorama'],
        palettes: [
          { hair: 'original', eyes: 'original', skin: 'original' },
          { hair: '#272833', eyes: '#c97834', skin: '#dfa070' },
          { hair: '#7c4930', eyes: '#3ec478', skin: 'original' },
          { hair: '#272833', eyes: '#f2be38', skin: '#be7c50' },
        ],
        body: { build: [48, 58], shoulderOffset: [2, 8], height: [48, 58], head: [46, 51] },
      },
      {
        name: '酒馆吟游诗人',
        weight: 1.0,
        hairs: ['bard_curls', 'minstrel_waves', 'blond_squire', 'squire_crop', 'pageboy_bob', 'flame_ranger', 'layered', 'sidepart'],
        eyes: ['tipsy_bard', 'wink_rogue', 'gentle_smile', 'bright_youth', 'freckle_boy', 'squire_emerald', 'squire_amber'],
        gears: [['linen_sleeve', 'leather_boots'], ['tunic_olive', 'leather_boots'], ['noble_crimson', 'leather_boots'], ['gloves', 'sandals'], ['linen_sleeve', 'noble_boots']],
        pedestals: ['oak', 'diorama'],
        palettes: [
          { hair: '#7c4930', eyes: '#3ec478', skin: 'original' },
          { hair: '#e3b856', eyes: '#4cb4f0', skin: '#f7c9a6' },
          { hair: '#b84a2c', eyes: '#3ec478', skin: '#fce0cc' },
          { hair: 'original', eyes: 'original', skin: 'original' },
        ],
        body: { build: [42, 52], shoulderOffset: [0, 5], height: [46, 56], head: [47, 52] },
      },
      {
        name: '东方浪人剑客',
        weight: 1.1,
        hairs: ['merc_topknot', 'spiky_topknot', 'knight_topknot', 'shaved_topknot', 'buzz_topknot', 'hermit_lowbun', 'raven_high_pony', 'warrior_midpony'],
        eyes: ['ice_slit', 'narrow_assassin', 'blindfold_white', 'blindfold_blood', 'monk_closed', 'scar_eye_r', 'default'],
        gears: [['bandage', 'wrapped'], ['linen_sleeve', 'sandals'], ['leather_bracer', 'wrapped'], ['bandage', 'linen_wraps'], ['gloves', 'boots']],
        pedestals: ['stone', 'diorama'],
        palettes: [
          { hair: '#272833', eyes: '#2c2426', skin: '#f7c9a6' },
          { hair: '#9ca3af', eyes: '#c97834', skin: 'original' },
          { hair: '#4a3228', eyes: '#c97834', skin: 'original' },
          { hair: '#272833', eyes: 'original', skin: 'original' },
        ],
        body: { build: [45, 55], shoulderOffset: [2, 7], height: [50, 60], head: [45, 51] },
      },
      {
        name: '古堡炼金学者',
        weight: 0.9,
        hairs: ['squire_crop', 'sidepart', 'knight_lowbun', 'hermit_lowbun', 'slick_short_crop', 'veteran_guard', 'pageboy_bob', 'bowl_mullet'],
        eyes: ['alch_specs', 'noble_monocle', 'smoke_shades', 'weary_dark', 'sleepy_vet', 'default'],
        gears: [['linen_sleeve', 'leather_boots'], ['gloves', 'boots'], ['noble_crimson', 'leather_boots'], ['leather_bracer', 'boots']],
        pedestals: ['stone', 'runic', 'oak'],
        palettes: [
          { hair: '#5e3d2b', eyes: 'original', skin: '#f7c9a6' },
          { hair: '#b8bec8', eyes: 'original', skin: '#fce0cc' },
          { hair: '#272833', eyes: 'original', skin: '#fce0cc' },
          { hair: '#7c4930', eyes: 'original', skin: 'original' },
        ],
        body: { build: [42, 52], shoulderOffset: [0, 5], height: [48, 56], head: [46, 52] },
      },
      {
        name: '苦行修道铁卫',
        weight: 0.7,
        hairs: ['monk_tonsure', 'friar_long_back', 'friar_braid_back', 'bald', 'buzz', 'veteran_guard', 'bowl_mullet'],
        eyes: ['monk_closed', 'sad_mercy', 'default', 'scar_cross', 'dot_bushy', 'weary_dark', 'paladin_gold'],
        gears: [['linen_sleeve', 'sandals'], ['linen_sleeve', 'linen_wraps'], ['bandage', 'linen_wraps'], ['chainmail', 'chain_legs'], ['iron_vambrace', 'leather_boots']],
        pedestals: ['stone', 'oak'],
        palettes: [
          { hair: '#6b442e', eyes: 'original', skin: 'original' },
          { hair: '#9ea4b0', eyes: 'original', skin: '#dfa070' },
          { hair: '#272833', eyes: 'original', skin: '#be7c50' },
        ],
        body: { build: [50, 62], shoulderOffset: [2, 8], height: [48, 58], head: [46, 51] },
      },
    ],

    female: [
      {
        name: '银狼女猎手',
        weight: 1.4,
        hairs: ['ciri_ashen', 'ciri_long_curls', 'ciri_bob_short', 'fem_silver_wolf', 'fem_witcher_riv', 'fem_shaved_pony', 'topknot_long_flow'],
        eyes: ['ciri_scar', 'cat_fierce', 'cat_gold', 'scar_narrow_f', 'wolf_valkyrie', 'cold_narrow', 'default'],
        gears: [['leather_bracer', 'hunter_tall'], ['studded_bracer', 'hunter_tall'], ['gloves', 'hunter_tall'], ['cuffs', 'boots'], ['leather_bracer', 'leather_boots']],
        pedestals: ['runic', 'oak', 'diorama'],
        palettes: [
          { hair: '#dce0e8', eyes: '#3ec478', skin: '#fce0cc' },
          { hair: 'original', eyes: 'original', skin: 'original' },
          { hair: '#dce0e8', eyes: '#f2be38', skin: '#f7c9a6' },
          { hair: '#272833', eyes: '#3ec478', skin: '#f7c9a6' },
        ],
        body: { build: [43, 53], shoulderOffset: [0, 4], height: [50, 60], head: [46, 52] },
      },
      {
        name: '北境女武神',
        weight: 1.3,
        hairs: ['valkyrie_half', 'shieldmaiden_side', 'fem_nordic_braid', 'viking_fem_dreads', 'fem_nord_dreads', 'topknot_long_flow', 'shaved_long_side'],
        eyes: ['wolf_valkyrie', 'shield_blue_wp', 'scar_eye_l', 'scar_cross_f', 'cat_gold', 'default', 'eyepatch_iron'],
        gears: [['plate_pauldron', 'fur_boots'], ['iron_vambrace', 'fur_boots'], ['studded_bracer', 'fur_boots'], ['plate_pauldron', 'iron_greaves'], ['chainmail', 'chain_legs']],
        pedestals: ['diorama', 'stone'],
        palettes: [
          { hair: '#e3b856', eyes: '#4cb4f0', skin: '#f7c9a6' },
          { hair: 'original', eyes: 'original', skin: 'original' },
          { hair: '#c73e32', eyes: '#3ec478', skin: '#fce0cc' },
          { hair: '#dce0e8', eyes: '#4cb4f0', skin: '#fce0cc' },
        ],
        body: { build: [50, 62], shoulderOffset: [1, 6], height: [53, 63], head: [45, 51] },
      },
      {
        name: '暗夜女术士',
        weight: 1.3,
        hairs: ['yennefer_raven', 'hime_long_black', 'halfup_royal_curl', 'blunt_long_curls', 'witch_wild', 'twinbun_long_curl', 'wavy'],
        eyes: ['sleepy_sorceress', 'kohl_violet', 'dark_witch', 'kohl_raven', 'cat_ruby', 'hetero_vio_emr', 'mole_noble'],
        gears: [['cuffs', 'boots'], ['noble_crimson', 'noble_boots'], ['gloves', 'boots'], ['noble_crimson', 'boots'], ['cuffs', 'socks']],
        pedestals: ['runic', 'stone'],
        palettes: [
          { hair: '#272833', eyes: '#a86ef2', skin: '#fce0cc' },
          { hair: 'original', eyes: 'original', skin: '#fce0cc' },
          { hair: '#272833', eyes: '#e83f44', skin: '#d8d4de' },
          { hair: '#593c73', eyes: '#f2be38', skin: '#fce0cc' },
        ],
        body: { build: [42, 52], shoulderOffset: [-1, 4], height: [50, 59], head: [46, 52] },
      },
      {
        name: '绯红玫瑰游侠',
        weight: 1.2,
        hairs: ['triss_buns', 'crimson_wave', 'twinbun_long_curl', 'coronet_twinbuns', 'pixie_twinbuns', 'blunt_twinbuns', 'twinbuns'],
        eyes: ['doe_emerald', 'doe_big', 'gentle_smile', 'wink_playful', 'cat_fierce', 'default', 'freckle_scout'],
        gears: [['noble_crimson', 'hunter_tall'], ['leather_bracer', 'hunter_tall'], ['noble_crimson', 'noble_boots'], ['gloves', 'leather_boots'], ['tunic_olive', 'leather_boots']],
        pedestals: ['oak', 'diorama', 'runic'],
        palettes: [
          { hair: '#c73e32', eyes: '#3ec478', skin: '#fce0cc' },
          { hair: 'original', eyes: 'original', skin: 'original' },
          { hair: '#a8462c', eyes: '#3ec478', skin: '#f7c9a6' },
          { hair: '#e3b856', eyes: '#3ec478', skin: '#fce0cc' },
        ],
        body: { build: [42, 52], shoulderOffset: [-1, 4], height: [46, 56], head: [47, 52] },
      },
      {
        name: '宫廷金蔷薇女爵',
        weight: 1.2,
        hairs: ['noble_updo', 'noble_ringlets', 'blunt_royal_updo', 'coronet_updo', 'coronet_braid', 'coronet_waves', 'halfup_royal_long', 'curtain_lowbun'],
        eyes: ['sleepy_gold', 'mole_noble', 'doe_big', 'gentle_smile', 'cold_narrow', 'side_glare_r', 'default'],
        gears: [['noble_crimson', 'noble_boots'], ['noble_crimson', 'socks'], ['linen_sleeve', 'noble_boots'], ['gloves', 'noble_boots']],
        pedestals: ['stone', 'oak'],
        palettes: [
          { hair: '#e3b856', eyes: '#4cb4f0', skin: '#fce0cc' },
          { hair: '#8c462e', eyes: '#3ec478', skin: '#fce0cc' },
          { hair: '#272833', eyes: '#f2be38', skin: '#fce0cc' },
          { hair: '#d99578', eyes: '#4cb4f0', skin: '#fce0cc' },
          { hair: '#272833', eyes: '#f2be38', skin: '#be7c50' },
        ],
        body: { build: [42, 52], shoulderOffset: [-1, 3], height: [50, 58], head: [46, 52] },
      },
      {
        name: '高精灵月影游侠',
        weight: 1.2,
        hairs: ['elf_long', 'coronet_long_elf', 'twinbun_long_elf', 'halfup_royal_long', 'coronet_sidebraid', 'fem_elven_rebel', 'pixie_sidebraid'],
        eyes: ['forest_green_wp', 'doe_emerald', 'starry_oracle', 'cold_narrow', 'jade_slit', 'hetero_gold_blu', 'default'],
        gears: [['tunic_olive', 'leather_boots'], ['tunic_olive', 'hunter_tall'], ['tunic_olive', 'sandals'], ['leather_bracer', 'wrapped'], ['standard', 'sandals']],
        pedestals: ['diorama', 'runic'],
        palettes: [
          { hair: '#dce0e8', eyes: '#4cb4f0', skin: '#fce0cc' },
          { hair: '#e3b856', eyes: '#3ec478', skin: '#fce0cc' },
          { hair: 'original', eyes: 'original', skin: '#fce0cc' },
          { hair: '#56805c', eyes: '#f2be38', skin: '#f7c9a6' },
        ],
        body: { build: [38, 48], shoulderOffset: [-1, 3], height: [54, 63], head: [45, 50] },
      },
      {
        name: '王城女骑士',
        weight: 1.2,
        hairs: ['fem_knight_part', 'fem_topknot', 'scout_ponytail', 'ponytail', 'fem_noble_short', 'bob', 'parted_short_cut', 'tavern_tallpony'],
        eyes: ['default', 'cat_gold', 'jade_slit', 'ciri_scar', 'wolf_valkyrie', 'cold_narrow', 'doe_hazel'],
        gears: [['plate_pauldron', 'iron_greaves'], ['iron_vambrace', 'iron_greaves'], ['chainmail', 'chain_legs'], ['iron_vambrace', 'hunter_tall'], ['plate_pauldron', 'hunter_tall']],
        pedestals: ['stone', 'oak'],
        palettes: [
          { hair: '#e3b856', eyes: '#4cb4f0', skin: '#f7c9a6' },
          { hair: '#272833', eyes: '#f2be38', skin: '#fce0cc' },
          { hair: '#7c4930', eyes: '#3ec478', skin: 'original' },
          { hair: '#b0382e', eyes: '#f2be38', skin: '#fce0cc' },
        ],
        body: { build: [46, 56], shoulderOffset: [0, 5], height: [52, 61], head: [45, 51] },
      },
      {
        name: '圣殿神谕修女',
        weight: 1.1,
        hairs: ['cleric_bob', 'hime_long_black', 'coronet_braid', 'coronet_long_elf', 'elf_long', 'curtain_lowbun', 'twin_braids'],
        eyes: ['saint_closed', 'oracle_rune', 'starry_oracle', 'blindfold_white', 'sad_cleric', 'doe_big', 'gentle_smile'],
        gears: [['linen_sleeve', 'socks'], ['linen_sleeve', 'sandals'], ['linen_sleeve', 'linen_wraps'], ['bandage', 'linen_wraps'], ['linen_sleeve', 'leather_boots']],
        pedestals: ['stone', 'runic'],
        palettes: [
          { hair: '#dce0e8', eyes: '#f2be38', skin: '#fce0cc' },
          { hair: '#e3b856', eyes: '#4cb4f0', skin: '#fce0cc' },
          { hair: '#272833', eyes: '#d8e8f8', skin: '#fce0cc' },
          { hair: '#7c4930', eyes: '#c97834', skin: '#f7c9a6' },
        ],
        body: { build: [40, 50], shoulderOffset: [-2, 3], height: [46, 56], head: [47, 52] },
      },
      {
        name: '暗影女刺客',
        weight: 1.2,
        hairs: ['scout_ponytail', 'blunt_tallpony', 'shaved_long_side', 'fem_shaved_pony', 'bob', 'parted_short_cut', 'pixie_midpony', 'hime_long_black'],
        eyes: ['assassin_slit', 'cold_narrow', 'kohl_raven', 'blindfold_black', 'eyepatch_l', 'eyepatch_r', 'cat_ruby', 'scar_narrow_f'],
        gears: [['cuffs', 'boots'], ['gloves', 'boots'], ['studded_bracer', 'boots'], ['bandage', 'boots'], ['cuffs', 'hunter_tall']],
        pedestals: ['stone', 'runic'],
        palettes: [
          { hair: '#272833', eyes: '#e83f44', skin: '#fce0cc' },
          { hair: '#272833', eyes: '#4cb4f0', skin: '#f7c9a6' },
          { hair: '#364152', eyes: '#d8e8f8', skin: '#d8d4de' },
          { hair: '#75222c', eyes: '#f2be38', skin: '#fce0cc' },
        ],
        body: { build: [39, 49], shoulderOffset: [0, 4], height: [48, 56], head: [46, 52] },
      },
      {
        name: '红巾侠女斥候',
        weight: 1.1,
        hairs: ['bandana_fem_pony', 'bandana_fem_long', 'ponytail', 'tavern_tallpony', 'pixie', 'pixie_midpony', 'fluffy_layered_sh', 'fem_bard_curls'],
        eyes: ['freckle_scout', 'wink_playful', 'patch_wink_f', 'brow_ring_f', 'nose_band_f', 'sly_smile', 'doe_hazel', 'side_rogue'],
        gears: [['leather_bracer', 'leather_boots'], ['bandage', 'wrapped'], ['gloves', 'boots'], ['studded_bracer', 'leather_boots'], ['tunic_olive', 'wrapped']],
        pedestals: ['oak', 'diorama'],
        palettes: [
          { hair: 'original', eyes: 'original', skin: 'original' },
          { hair: '#7c4930', eyes: '#3ec478', skin: '#dfa070' },
          { hair: '#272833', eyes: '#f2be38', skin: '#be7c50' },
          { hair: '#e3b856', eyes: '#4cb4f0', skin: '#f7c9a6' },
        ],
        body: { build: [41, 51], shoulderOffset: [-1, 4], height: [45, 54], head: [47, 52] },
      },
      {
        name: '酒馆吟游少女',
        weight: 1.0,
        hairs: ['tavern_braid', 'twin_braids', 'blunt_twinbraids', 'coronet_sidebraid', 'wavy', 'fluffy_layered_sh', 'fem_bard_curls', 'blunt_twinbuns'],
        eyes: ['doe_hazel', 'doe_big', 'gentle_smile', 'hearty_smile', 'wink_playful', 'freckle_scout', 'default'],
        gears: [['linen_sleeve', 'leather_boots'], ['linen_sleeve', 'socks'], ['standard', 'sandals'], ['tunic_olive', 'leather_boots'], ['linen_sleeve', 'sandals']],
        pedestals: ['oak', 'diorama'],
        palettes: [
          { hair: '#e3b856', eyes: '#4cb4f0', skin: '#f7c9a6' },
          { hair: '#7c4930', eyes: '#3ec478', skin: 'original' },
          { hair: '#c45733', eyes: '#3ec478', skin: '#fce0cc' },
          { hair: '#d98fa8', eyes: '#4cb4f0', skin: '#fce0cc' },
        ],
        body: { build: [42, 52], shoulderOffset: [-1, 3], height: [45, 53], head: [48, 53] },
      },
      {
        name: '古堡炼金女学者',
        weight: 0.9,
        hairs: ['cleric_bob', 'bob', 'curtain_lowbun', 'twinbuns', 'coronet_twinbuns', 'ciri_bob_short', 'halfup_royal_curl', 'noble_updo'],
        eyes: ['alch_specs', 'noble_monocle', 'smoke_shades', 'weary_huntress', 'default', 'mole_noble'],
        gears: [['linen_sleeve', 'boots'], ['noble_crimson', 'leather_boots'], ['gloves', 'socks'], ['cuffs', 'leather_boots']],
        pedestals: ['stone', 'runic', 'oak'],
        palettes: [
          { hair: '#4a3228', eyes: 'original', skin: '#f7c9a6' },
          { hair: '#272833', eyes: 'original', skin: '#fce0cc' },
          { hair: '#dce0e8', eyes: 'original', skin: '#fce0cc' },
          { hair: '#7c4930', eyes: 'original', skin: '#dfa070' },
        ],
        body: { build: [41, 50], shoulderOffset: [-2, 3], height: [46, 55], head: [47, 52] },
      },
    ],
  };

  const recentArchetypeHistory = { male: [], female: [] };

  function randInt(min, max) {
    return Math.floor(min + Math.random() * (max - min + 1));
  }

  function pickOne(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function pickValidPart(genderId, catKey, preferredIds) {
    const validSet = new Set(ASSETS.genders[genderId].parts[catKey].map(it => it.id));
    const filtered = preferredIds.filter(id => validSet.has(id));
    if (filtered.length > 0) return pickOne(filtered);
    return ASSETS.genders[genderId].defaults[catKey];
  }

  function pickWeightedArchetype(genderId) {
    const list = AESTHETIC_ARCHETYPES[genderId];
    const recent = recentArchetypeHistory[genderId];
    // Avoid repeating the last 3 rolled archetypes so every click feels fresh & varied
    let candidates = list.map((arch, idx) => ({ arch, idx })).filter(x => !recent.includes(x.idx));
    if (candidates.length === 0) candidates = list.map((arch, idx) => ({ arch, idx }));
    const totalW = candidates.reduce((acc, x) => acc + (x.arch.weight || 1), 0);
    let r = Math.random() * totalW;
    let chosen = candidates[0];
    for (const c of candidates) {
      r -= (c.arch.weight || 1);
      if (r <= 0) {
        chosen = c;
        break;
      }
    }
    recent.push(chosen.idx);
    if (recent.length > 3) recent.shift();
    return chosen.arch;
  }

  function randomizeCurrentLoadout() {
    const gid = selectedGender;
    const arch = pickWeightedArchetype(gid);
    const loadout = loadouts[gid];

    const hairId = pickValidPart(gid, 'hair', arch.hairs);
    const eyeId = pickValidPart(gid, 'eyes', arch.eyes);
    const gearPair = pickOne(arch.gears);
    const armsId = pickValidPart(gid, 'arms', [gearPair[0]]);
    const legsId = pickValidPart(gid, 'legs', [gearPair[1]]);

    // Anatomically harmonious body proportions (shoulder tracks build naturally; head stays balanced)
    const buildVal = randInt(arch.body.build[0], arch.body.build[1]);
    const shoulderRaw = buildVal + randInt(arch.body.shoulderOffset[0], arch.body.shoulderOffset[1]);
    const shoulderVal = Math.max(36, Math.min(72, shoulderRaw));
    const heightVal = randInt(arch.body.height[0], arch.body.height[1]);
    const headVal = randInt(arch.body.head[0], arch.body.head[1]);

    // Harmonious color triad (preserve signature pre-colored eyes & bandana hairstyles naturally)
    const pal = pickOne(arch.palettes);
    const hairColor = (Math.random() < 0.28) ? 'original' : pal.hair;
    const eyeColor = PRESERVE_ORIGINAL_EYE_IDS.has(eyeId) ? 'original' : pal.eyes;
    const skinColor = pal.skin;

    loadout.hair = hairId;
    loadout.eyes = eyeId;
    loadout.arms = armsId;
    loadout.legs = legsId;
    loadout.bodyMorph = {
      build: buildVal,
      shoulder: shoulderVal,
      height: heightVal,
      headScale: headVal,
    };
    loadout.colors = {
      hair: hairColor,
      eyes: eyeColor,
      skin: skinColor,
    };
    if (arch.pedestals && arch.pedestals.length > 0) {
      loadout.pedestal = pickOne(arch.pedestals);
    }
    loadout.styleTag = arch.name;

    syncBodyVariant(gid, loadout);
    renderWardrobe();

    // Replay subtle pop animation on the theme pill
    if (previewThemeTag) {
      previewThemeTag.style.animation = 'none';
      void previewThemeTag.offsetWidth;
      previewThemeTag.style.animation = '';
    }
  }

  function resetCurrentLoadout() {
    loadouts[selectedGender] = Object.assign(
      {},
      ASSETS.genders[selectedGender].defaults,
      {
        bodyMorph: Object.assign({}, DEFAULT_BODY_MORPH),
        colors: Object.assign({}, DEFAULT_COLORS),
        pedestal: DEFAULT_PEDESTAL_ID,
        styleTag: '',
      }
    );
    syncBodyVariant(selectedGender, loadouts[selectedGender]);
    renderWardrobe();
  }

  // ===== GAME SCENE LIFECYCLE =====
  function resizeGameCanvas() {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const scale = Math.max(1, Math.min(vw / LOGICAL_W, vh / LOGICAL_H));
    const intScale = Math.floor(scale);
    const useScale = intScale >= 2 ? intScale : scale;
    gameCanvas.style.width = `${Math.floor(LOGICAL_W * useScale)}px`;
    gameCanvas.style.height = `${Math.floor(LOGICAL_H * useScale)}px`;
  }

  function updateHud() {
    const g = ASSETS.genders[selectedGender];
    const l = loadouts[selectedGender];
    const icon = selectedGender === 'male' ? '♂' : '♀';
    hudCharName.textContent = `${icon} ${g.name} (${g.code})`;
    const dirLabel = player.facing === 'right' ? '→ 向右' : '← 向左';
    const hairLbl = getPartLabel(selectedGender, 'hair', l.hair);
    const bodyLbl = getBodySummaryLabel(selectedGender, l);
    const pedMeta = getPedestalMeta(l.pedestal || DEFAULT_PEDESTAL_ID);
    const armsLbl = getPartLabel(selectedGender, 'arms', l.arms);
    const legsLbl = getPartLabel(selectedGender, 'legs', l.legs);
    hudCharMeta.textContent = `${hairLbl} · 体型:${bodyLbl} · 底座:${pedMeta.code}${pedMeta.label} · ${armsLbl} · ${legsLbl} · ${dirLabel}`;
  }

  function enterTestScene() {
    mode = 'play';
    selectOverlay.classList.add('hidden');
    hud.classList.remove('hidden');
    player.facing = previewFacing;
    player.targetX = null;
    player.targetY = null;
    updateHud();
  }

  function returnToSelect() {
    mode = 'select';
    player.targetX = null;
    player.targetY = null;
    player.moving = false;
    player.hopping = false;
    player.hopIsBig = false;
    player.hopY = 0;
    player.hopRest = 0;
    player.landRipple = 0;
    player.keyHopStreak = 0;
    selectOverlay.classList.remove('hidden');
    hud.classList.add('hidden');
    renderWardrobe();
  }

  function quickSwapGender() {
    selectedGender = selectedGender === 'male' ? 'female' : 'male';
    updateHud();
    for (let i = 0; i < 6; i++) {
      const ang = (Math.PI * 2 * i) / 6;
      puffs.push({
        x: player.x + Math.cos(ang) * 5,
        y: player.y - 2 + Math.sin(ang) * 2,
        vx: Math.cos(ang) * 14,
        vy: Math.sin(ang) * 6 - 4,
        life: 0.28,
        maxLife: 0.28,
      });
    }
  }

  function resolveCollisions(nx, ny) {
    nx = Math.max(ARENA.minX, Math.min(ARENA.maxX, nx));
    ny = Math.max(ARENA.minY, Math.min(ARENA.maxY, ny));
    for (const p of PROPS) {
      const dx = nx - p.x;
      const dy = ny - p.colY;
      const ox = (p.halfW + 7) - Math.abs(dx);
      const oy = (p.halfH + 4) - Math.abs(dy);
      if (ox > 0 && oy > 0) {
        if (ox < oy) nx += dx >= 0 ? ox : -ox;
        else ny += dy >= 0 ? oy : -oy;
      }
    }
    return [nx, ny];
  }

  function resolveHopLanding(startX, startY, dx, dy) {
    // Trace 3 segments along the leap so big hops never tunnel through solid crates/barrels
    let cx = startX, cy = startY;
    const steps = 3;
    for (let s = 1; s <= steps; s++) {
      const tx = cx + dx / steps;
      const ty = cy + dy / steps;
      const [rx, ry] = resolveCollisions(tx, ty);
      cx = rx;
      cy = ry;
      if (Math.hypot(rx - tx, ry - ty) > 1.5) break;
    }
    return [cx, cy];
  }

  function update(dt) {
    player.frameAcc += dt * 1000;
    const dur = TIMELINE[player.frame].dur;
    if (player.frameAcc >= dur) {
      player.frameAcc -= dur;
      player.frame = (player.frame + 1) % FCOUNT;
    }

    for (const m of motes) {
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      if (m.x > LOGICAL_W) m.x = 0;
      if (m.y < 40) m.y = LOGICAL_H - 12;
      if (m.y > LOGICAL_H - 10) m.y = 44;
    }

    for (let i = puffs.length - 1; i >= 0; i--) {
      const pf = puffs[i];
      pf.x += pf.vx * dt;
      pf.y += pf.vy * dt;
      pf.life -= dt;
      if (pf.life <= 0) puffs.splice(i, 1);
    }

    if (mode !== 'play') return;

    if (player.landRipple > 0) {
      player.landRipple = Math.max(0, player.landRipple - dt);
    }

    let ix = 0, iy = 0;
    if (keys.KeyA || keys.ArrowLeft)  ix -= 1;
    if (keys.KeyD || keys.ArrowRight) ix += 1;
    if (keys.KeyW || keys.ArrowUp)    iy -= 1;
    if (keys.KeyS || keys.ArrowDown)  iy += 1;
    const shiftHeld = !!(keys.ShiftLeft || keys.ShiftRight);

    if (ix !== 0 || iy !== 0) {
      player.targetX = null;
      player.targetY = null;
    }

    const wasMoving = player.moving;
    const prevFacing = player.facing;

    // 1. Continue in-progress checkers-style hop arc until clean landing
    if (player.hopping) {
      player.hopTime += dt;
      const t = Math.min(1, player.hopTime / player.hopDur);
      player.x = player.hopStartX + (player.hopEndX - player.hopStartX) * t;
      player.y = player.hopStartY + (player.hopEndY - player.hopStartY) * t;
      player.hopY = Math.round(Math.sin(t * Math.PI) * player.hopPeak);
      player.moving = true;

      if (t >= 1) {
        const landedBig = player.hopIsBig;
        player.x = player.hopEndX;
        player.y = player.hopEndY;
        player.hopY = 0;
        player.hopping = false;
        player.hopIsBig = false;
        player.hopRest = landedBig ? BIG_HOP_REST : SMALL_HOP_REST;
        player.landRippleMax = landedBig ? 0.22 : 0.14;
        player.landRipple = player.landRippleMax;
        player.landRippleBig = landedBig;

        // Crisp tabletop landing dust puffs (lighter on short A-B-C hop, heavier on big A-C-E leap!)
        const puffCount = landedBig ? 7 : 3;
        const puffSpeed = landedBig ? 16 : 9;
        const puffLife = landedBig ? 0.26 : 0.17;
        for (let i = 0; i < puffCount; i++) {
          const ang = (Math.PI * 2 * i) / puffCount + (Math.random() - 0.5) * 0.4;
          puffs.push({
            x: player.x + Math.cos(ang) * (landedBig ? 11 : 8),
            y: player.y - 1 + Math.sin(ang) * 2.5,
            vx: Math.cos(ang) * puffSpeed,
            vy: Math.sin(ang) * 3 - (landedBig ? 4.5 : 2.5),
            life: puffLife,
            maxLife: puffLife,
          });
        }

        if (player.targetX !== null && player.targetY !== null) {
          if (Math.hypot(player.targetX - player.x, player.targetY - player.y) <= 2.5) {
            player.targetX = null;
            player.targetY = null;
          }
        }
      }
    } else {
      // 2. Grounded beat between hops -> choose Short Hop (A-B-C-D-E) vs Big Leap (A-C-E)!
      if (player.hopRest > 0) {
        player.hopRest = Math.max(0, player.hopRest - dt);
      }

      let desiredDx = 0, desiredDy = 0;
      let wantBigHop = false;

      if (ix !== 0 || iy !== 0) {
        const len = Math.hypot(ix, iy);
        const nx = ix / len;
        const ny = iy / len;
        // Reset streak if sharply changing direction
        const dot = nx * player.lastKeyDirX + ny * player.lastKeyDirY;
        if (player.keyHopStreak > 0 && dot < 0.35) {
          player.keyHopStreak = 0;
        }
        // Tapping / first hop is a crisp short hop (A->B); continuous hold or Shift shifts into big leap (A->C->E)!
        wantBigHop = shiftHeld || player.keyHopStreak >= 2;
        const stepDist = wantBigHop ? BIG_HOP_STEP : SMALL_HOP_STEP;
        desiredDx = nx * stepDist;
        desiredDy = ny * stepDist * 0.78;
      } else {
        player.keyHopStreak = 0;
        if (player.targetX !== null && player.targetY !== null) {
          const dx = player.targetX - player.x;
          const dy = player.targetY - player.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 2.5) {
            // Far click (>= threshold) -> Big Leap (A->C->E); close click (< threshold) -> Short Hop (A->B->C)!
            wantBigHop = dist >= BIG_HOP_DIST_THRESHOLD;
            const maxStep = wantBigHop ? BIG_HOP_STEP : SMALL_HOP_STEP;
            const step = Math.min(dist, maxStep);
            desiredDx = (dx / dist) * step;
            desiredDy = (dy / dist) * step;
          } else {
            player.targetX = null;
            player.targetY = null;
          }
        }
      }

      if (player.hopRest <= 0 && (desiredDx !== 0 || desiredDy !== 0)) {
        if (desiredDx < -0.5) player.facing = 'left';
        if (desiredDx > 0.5)  player.facing = 'right';

        const [endX, endY] = resolveHopLanding(player.x, player.y, desiredDx, desiredDy);
        const actualDist = Math.hypot(endX - player.x, endY - player.y);

        if (actualDist > 1.2) {
          // If obstacle shortened a big leap into a tiny step, treat it naturally as a short hop
          const isBig = wantBigHop && actualDist >= 26;
          player.hopping = true;
          player.hopIsBig = isBig;
          player.hopTime = 0;
          player.hopStartX = player.x;
          player.hopStartY = player.y;
          player.hopEndX = endX;
          player.hopEndY = endY;
          if (isBig) {
            player.hopPeak = Math.max(13, Math.min(20, Math.round(actualDist * 0.44)));
            player.hopDur = 0.27 + 0.05 * Math.min(1, actualDist / BIG_HOP_STEP);
            // Subtle launch puff on big leap takeoff
            for (let i = 0; i < 2; i++) {
              puffs.push({
                x: player.x + (i === 0 ? -6 : 6),
                y: player.y - 1,
                vx: -desiredDx * 0.22 + (i === 0 ? -4 : 4),
                vy: -2.5,
                life: 0.16,
                maxLife: 0.16,
              });
            }
          } else {
            player.hopPeak = Math.max(4, Math.min(7, Math.round(actualDist * 0.38)));
            player.hopDur = 0.14 + 0.04 * Math.min(1, actualDist / SMALL_HOP_STEP);
          }

          if (ix !== 0 || iy !== 0) {
            const len = Math.hypot(ix, iy);
            player.lastKeyDirX = ix / len;
            player.lastKeyDirY = iy / len;
            player.keyHopStreak = Math.min(4, player.keyHopStreak + 1);
          }
          player.moving = true;
        } else {
          player.targetX = null;
          player.targetY = null;
          player.keyHopStreak = 0;
          player.moving = false;
        }
      } else if (desiredDx === 0 && desiredDy === 0) {
        player.moving = false;
      }
    }

    if (wasMoving !== player.moving || prevFacing !== player.facing) {
      updateHud();
    }
  }

  // Draw Medieval Low-Magic Pixel Figurine Pedestal + Dynamic Floor Shadow
  function drawPedestalGroundShadow(ctx, centerX, groundY, scale, hopY = 0) {
    const liftRatio = Math.min(1, hopY / 20);
    const shrink = 1 - liftRatio * 0.38;
    const alpha = Math.max(0.14, 0.46 - liftRatio * 0.26);
    const rx1 = Math.round(18 * scale * shrink);
    const rx2 = Math.round(13 * scale * shrink);
    const ry1 = Math.max(2, Math.round(3.2 * scale * shrink));
    const ry2 = Math.max(2, Math.round(4.6 * scale * shrink));
    ctx.fillStyle = `rgba(9, 11, 15, ${alpha.toFixed(2)})`;
    ctx.fillRect(Math.round(centerX - rx1), Math.round(groundY - ry1 * 0.5), rx1 * 2, ry1);
    ctx.fillRect(Math.round(centerX - rx2), Math.round(groundY - ry2 * 0.5), rx2 * 2, ry2);
  }

  function drawMedievalPedestal(ctx, pedestalId, centerX, footY, scale, hopY = 0) {
    const img = PEDESTAL_IMAGES[pedestalId] || PEDESTAL_IMAGES[DEFAULT_PEDESTAL_ID];
    if (!img) return;
    const drawW = PED_W * scale;
    const drawH = PED_H * scale;
    const dx = Math.round(centerX - drawW / 2);
    const dy = Math.round(footY - PED_FOOT_Y * scale - hopY);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, 0, 0, PED_W, PED_H, dx, dy, drawW, drawH);
  }

  function renderMainPreview() {
    const ctx = mainPreviewCanvas.getContext('2d');
    const cw = mainPreviewCanvas.width;
    const ch = mainPreviewCanvas.height;
    ctx.clearRect(0, 0, cw, ch);
    ctx.imageSmoothingEnabled = false;

    const loadout = loadouts[selectedGender];
    const pedId = loadout.pedestal || DEFAULT_PEDESTAL_ID;
    const footY = 242;
    const scale = 5;
    const groundY = footY + (PED_GROUND_Y - PED_FOOT_Y) * scale - 2;

    // Subtle warm medieval torchlight vignette behind the figure
    const vig = ctx.createRadialGradient(cw / 2, footY - 88, 12, cw / 2, footY - 88, 128);
    vig.addColorStop(0, 'rgba(222, 168, 102, 0.13)');
    vig.addColorStop(1, 'rgba(222, 168, 102, 0)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, cw, ch);

    // 1. Grounded floor shadow beneath the medieval pedestal
    drawPedestalGroundShadow(ctx, cw / 2, groundY, scale, 0);

    // 2. Crisp 5x pixel-art medieval figurine pedestal (default B: 橡木包铁)
    drawMedievalPedestal(ctx, pedId, cw / 2, footY, scale, 0);

    // 3. Crisp 5x integer-scaled live 8-layer Paper-Doll standing solidly on top!
    drawPaperDoll(ctx, selectedGender, loadout, previewFacing, player.frame, cw / 2, footY, scale, 0);
  }

  function renderGameScene() {
    gctx.imageSmoothingEnabled = false;
    gctx.drawImage(bgCanvas, 0, 0);

    if (mode === 'play' && player.targetX !== null) {
      const tx = Math.round(player.targetX);
      const ty = Math.round(player.targetY);
      gctx.fillStyle = 'rgba(87, 197, 182, 0.55)';
      gctx.fillRect(tx - 4, ty - 1, 8, 2);
      gctx.fillRect(tx - 1, ty - 3, 2, 6);
    }

    for (const pf of puffs) {
      const alpha = Math.max(0, pf.life / pf.maxLife) * 0.65;
      gctx.fillStyle = `rgba(216, 205, 184, ${alpha.toFixed(2)})`;
      gctx.fillRect(Math.round(pf.x), Math.round(pf.y), 2, 2);
    }

    const drawList = PROPS.map(p => ({ sortY: p.y, draw: () => drawProp(gctx, p) }));
    drawList.push({
      sortY: player.y,
      draw: () => {
        const px = Math.round(player.x);
        const py = Math.round(player.y);
        const hopY = player.hopY || 0;
        const loadout = loadouts[selectedGender];
        const pedId = loadout.pedestal || DEFAULT_PEDESTAL_ID;
        const standFootY = py - (PED_GROUND_Y - PED_FOOT_Y) + 1;

        // 1. Floor shadow stays grounded while the miniature hops overhead!
        drawPedestalGroundShadow(gctx, px, py, 1, hopY);

        // 2. Subtle impact ring right as the wooden/stone base thumps down (bigger ring on big A-C-E leap!)
        if (player.landRipple > 0) {
          const rp = 1 - player.landRipple / (player.landRippleMax || 0.18);
          const rw = player.landRippleBig ? Math.round(17 + rp * 11) : Math.round(14 + rp * 5);
          const ra = Math.max(0, (1 - rp) * (player.landRippleBig ? 0.52 : 0.34));
          gctx.fillStyle = `rgba(226, 200, 152, ${ra.toFixed(2)})`;
          gctx.fillRect(px - rw, py, rw * 2, 1);
          gctx.fillRect(px - Math.round(rw * 0.7), py - 2, Math.round(rw * 1.4), 1);
        }

        // 3. Tabletop miniature pedestal + character hopping together as one solid piece!
        drawMedievalPedestal(gctx, pedId, px, standFootY, 1, hopY);
        drawPaperDoll(gctx, selectedGender, loadout, player.facing, player.frame, px, standFootY, 1, hopY);
      },
    });
    drawList.sort((a, b) => a.sortY - b.sortY);
    for (const item of drawList) item.draw();

    for (const m of motes) {
      gctx.fillStyle = `rgba(246, 224, 176, ${m.a.toFixed(2)})`;
      gctx.fillRect(Math.round(m.x), Math.round(m.y), 1, 1);
    }
  }

  let lastTime = performance.now();
  function frameLoop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    update(dt);
    renderGameScene();
    if (mode === 'select') renderMainPreview();
    requestAnimationFrame(frameLoop);
  }

  // ===== EVENTS =====
  btnGenderMale.addEventListener('click', () => selectGender('male'));
  btnGenderFemale.addEventListener('click', () => selectGender('female'));

  btnFlipPreview.addEventListener('click', () => {
    previewFacing = previewFacing === 'right' ? 'left' : 'right';
    btnFlipPreview.textContent = previewFacing === 'right' ? '⇄ 朝向：向右' : '⇄ 朝向：向左';
  });

  document.getElementById('btnRandomize').addEventListener('click', randomizeCurrentLoadout);
  document.getElementById('btnResetParts').addEventListener('click', resetCurrentLoadout);
  document.getElementById('btnEnter').addEventListener('click', enterTestScene);
  document.getElementById('btnSwapInGame').addEventListener('click', quickSwapGender);
  document.getElementById('btnBackSelect').addEventListener('click', returnToSelect);

  gameCanvas.addEventListener('pointerdown', (e) => {
    if (mode !== 'play') return;
    const rect = gameCanvas.getBoundingClientRect();
    const lx = ((e.clientX - rect.left) / rect.width) * LOGICAL_W;
    const ly = ((e.clientY - rect.top) / rect.height) * LOGICAL_H;
    player.targetX = Math.max(ARENA.minX, Math.min(ARENA.maxX, lx));
    player.targetY = Math.max(ARENA.minY, Math.min(ARENA.maxY, ly));
  });

  window.addEventListener('keydown', (e) => {
    keys[e.code] = true;
    if (mode === 'play') {
      if (e.code === 'KeyR') quickSwapGender();
      if (e.code === 'Escape') returnToSelect();
    }
  });

  window.addEventListener('keyup', (e) => {
    keys[e.code] = false;
  });

  window.addEventListener('resize', resizeGameCanvas);

  // ===== BOOT =====
  buildTestSceneBackground();
  resizeGameCanvas();

  preloadAllPaperDollAssets().then(() => {
    selectGender('male');
    requestAnimationFrame(frameLoop);
  });
})();
