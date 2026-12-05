const form = document.getElementById("sleepForm");
const message = document.getElementById("message");
const historyBox = document.getElementById("history");
const pet = document.getElementById("pet");
const petCard = document.getElementById("petCard");
const petSpeech = document.getElementById("petSpeech");
const sleepZzz = document.getElementById("sleepZzz");
const evolveFlash = document.getElementById("evolveFlash");
const evolveParticles = document.getElementById("evolveParticles");
const bedtimeInput = document.getElementById("bedtime");
const wakeTimeInput = document.getElementById("wakeTime");
const timePeriodBadge = document.getElementById("timePeriodBadge");

// 「これから寝る！」関連要素
const sleepNowBtn = document.getElementById("sleepNowBtn");
const sleepingControls = document.getElementById("sleepingControls");
const sleepingStatusText = document.getElementById("sleepingStatusText");
const wakeUpRecordBtn = document.getElementById("wakeUpRecordBtn");
const cancelSleepBtn = document.getElementById("cancelSleepBtn");

// 🔍 アッププレビューモーダル関連要素
const openPreviewBtn = document.getElementById("openPreviewBtn");
const previewModal = document.getElementById("previewModal");
const previewBackdrop = document.getElementById("previewBackdrop");
const closePreviewBtn = document.getElementById("closePreviewBtn");
const previewPet = document.getElementById("previewPet");
const previewSpeech = document.getElementById("previewSpeech");
const previewStageTag = document.getElementById("previewStageTag");
const previewParticles = document.getElementById("previewParticles");
const toggleTurnBtn = document.getElementById("toggleTurnBtn");

// PWA（Service Worker）の登録
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // ローカル開発時などで登録できない場合は無視
    });
  });
}

// フォールバック用の個別画像設定
const stages = [
  { image: "111.png", backImage: "111_back.png", name: "ねこりん" },
  { image: "222.png", backImage: "222_back.png", name: "ねこりん" },
  { image: "333.png", backImage: "333_back.png", name: "ねこりん" },
  { image: "444.png", backImage: "444_back.png", name: "ねこりん" },
  { image: "555.png", backImage: "555_back.png", name: "ねこりん" },
  { image: "666.png", backImage: "666_back.png", name: "ねこりん" },
  { image: "777.png", backImage: "777_back.png", name: "ねこりん" },
  { image: "888.png", backImage: "888_back.png", name: "ねこりん" }
];

let records = [];
let targetPlan = null;
let sleepStartTime = null;
let speechResetTimer = null;
let viewMode = "front"; // "front" | "front2" | "back"

// ==========================================
// 🎨 高画質・白背景自動透過＆8段階シート自動切り抜きエンジン
// ==========================================
const transparentImageCache = new Map();
const sheetCache = new Map();

function removeOuterWhiteFromCanvas(canvas) {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext("2d");
  const imageData = ctx.getImageData(0, 0, w, h);
  const data = imageData.data;

  const isNearWhite = (idx) => {
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    const a = data[idx + 3];
    return a > 200 && r >= 232 && g >= 232 && b >= 232;
  };

  const corners = [
    0,
    (w - 1) * 4,
    (h - 1) * w * 4,
    ((h - 1) * w + (w - 1)) * 4
  ];
  if (!corners.some(isNearWhite)) {
    return;
  }

  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  const pushPixel = (x, y) => {
    if (x < 0 || x >= w || y < 0 || y >= h) return;
    const pos = y * w + x;
    if (visited[pos]) return;
    if (!isNearWhite(pos * 4)) return;
    visited[pos] = 1;
    queue[tail++] = pos;
  };

  for (let x = 0; x < w; x++) {
    pushPixel(x, 0);
    pushPixel(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    pushPixel(0, y);
    pushPixel(w - 1, y);
  }

  while (head < tail) {
    const pos = queue[head++];
    const x = pos % w;
    const y = (pos - x) / w;
    data[pos * 4 + 3] = 0;

    pushPixel(x + 1, y);
    pushPixel(x - 1, y);
    pushPixel(x, y + 1);
    pushPixel(x, y - 1);
  }

  // 輪郭のフチの白いジャギーを滑らかに馴染ませる
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const pos = y * w + x;
      if (visited[pos]) continue;
      const idx = pos * 4;
      if (data[idx] >= 205 && data[idx + 1] >= 205 && data[idx + 2] >= 205) {
        if (
          visited[pos - 1] ||
          visited[pos + 1] ||
          visited[pos - w] ||
          visited[pos + w]
        ) {
          data[idx + 3] = Math.min(data[idx + 3], 85);
        }
      }
    }
  }

  ctx.putImageData(imageData, 0, 0);
}

function getAutoTransparentDataUrl(src) {
  if (transparentImageCache.has(src)) {
    return transparentImageCache.get(src);
  }

  const promise = new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";

    img.onload = () => {
      try {
        const w = img.naturalWidth;
        const h = img.naturalHeight;
        if (!w || !h) {
          resolve(src);
          return;
        }
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0);

        removeOuterWhiteFromCanvas(canvas);
        resolve(canvas.toDataURL("image/png"));
      } catch {
        resolve(src);
      }
    };

    img.onerror = () => reject(new Error("Image load failed"));
    img.src = src;
  });

  transparentImageCache.set(src, promise);
  return promise;
}

// 8段階まとめ描きシート（front.jpg / front2.jpg / back.jpg）から1体ずつ高画質に自動抽出
function getSlicedSheetStages(src) {
  if (sheetCache.has(src)) {
    return sheetCache.get(src);
  }

  const promise = new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";

    img.onload = () => {
      try {
        const w = img.naturalWidth;
        const h = img.naturalHeight;
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0);

        removeOuterWhiteFromCanvas(canvas);

        const data = ctx.getImageData(0, 0, w, h).data;
        const visited = new Uint8Array(w * h);
        const queue = new Int32Array(w * h);
        let boxes = [];

        // 透明でないピクセルの塊（キャラクターごとの範囲）を検出
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const startPos = y * w + x;
            if (visited[startPos] || data[startPos * 4 + 3] < 35) continue;

            let head = 0;
            let tail = 0;
            visited[startPos] = 1;
            queue[tail++] = startPos;

            let minX = x, maxX = x, minY = y, maxY = y;
            let count = 0;

            while (head < tail) {
              const pos = queue[head++];
              const cx = pos % w;
              const cy = (pos - cx) / w;
              count++;

              if (cx < minX) minX = cx;
              if (cx > maxX) maxX = cx;
              if (cy < minY) minY = cy;
              if (cy > maxY) maxY = cy;

              const neighbors = [
                [cx + 1, cy],
                [cx - 1, cy],
                [cx, cy + 1],
                [cx, cy - 1]
              ];
              for (const [nx, ny] of neighbors) {
                if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
                const nPos = ny * w + nx;
                if (!visited[nPos] && data[nPos * 4 + 3] >= 35) {
                  visited[nPos] = 1;
                  queue[tail++] = nPos;
                }
              }
            }

            if (count >= 25) {
              boxes.push({ minX, maxX, minY, maxY });
            }
          }
        }

        // 離れた線パーツがあれば近くの塊と統合
        const gap = Math.max(10, Math.round(w * 0.008));
        let merged = true;
        while (merged) {
          merged = false;
          for (let i = 0; i < boxes.length; i++) {
            for (let j = i + 1; j < boxes.length; j++) {
              const a = boxes[i];
              const b = boxes[j];
              const overlapX = a.minX - gap <= b.maxX && a.maxX + gap >= b.minX;
              const overlapY = a.minY - gap <= b.maxY && a.maxY + gap >= b.minY;
              if (overlapX && overlapY) {
                boxes[i] = {
                  minX: Math.min(a.minX, b.minX),
                  maxX: Math.max(a.maxX, b.maxX),
                  minY: Math.min(a.minY, b.minY),
                  maxY: Math.max(a.maxY, b.maxY)
                };
                boxes.splice(j, 1);
                merged = true;
                break;
              }
            }
            if (merged) break;
          }
        }

        if (boxes.length === 0) {
          resolve([canvas.toDataURL("image/png")]);
          return;
        }

        // 8体検出できた場合は「上段4体（左→右）」「下段4体（左→右）」の順に並べる
        let orderedBoxes = boxes;
        if (boxes.length === 8) {
          const byY = [...boxes].sort((a, b) => (a.minY + a.maxY) / 2 - (b.minY + b.maxY) / 2);
          const topRow = byY.slice(0, 4).sort((a, b) => (a.minX + a.maxX) / 2 - (b.minX + b.maxX) / 2);
          const bottomRow = byY.slice(4, 8).sort((a, b) => (a.minX + a.maxX) / 2 - (b.minX + b.maxX) / 2);
          orderedBoxes = [...topRow, ...bottomRow];
        } else {
          orderedBoxes.sort((a, b) => a.minX - b.minX);
        }

        // 高精細 512x512 キャンバスに比率と足元の高さを統一して配置
        let maxSpan = 1;
        for (const b of orderedBoxes) {
          const bw = b.maxX - b.minX + 1;
          const bh = b.maxY - b.minY + 1;
          if (bw > maxSpan) maxSpan = bw;
          if (bh > maxSpan) maxSpan = bh;
        }

        const outSize = 512;
        const padSide = 44;
        const padBottom = 88;
        const maxDrawWidth = outSize - padSide * 2;
        const maxDrawHeight = outSize - padBottom - 32;
        const scale = Math.min(maxDrawWidth / maxSpan, maxDrawHeight / maxSpan);

        const urls = orderedBoxes.map(b => {
          const bw = b.maxX - b.minX + 1;
          const bh = b.maxY - b.minY + 1;
          const dw = bw * scale;
          const dh = bh * scale;
          const dx = (outSize - dw) / 2;
          const dy = outSize - padBottom - dh;

          const itemCanvas = document.createElement("canvas");
          itemCanvas.width = outSize;
          itemCanvas.height = outSize;
          const itemCtx = itemCanvas.getContext("2d");
          itemCtx.imageSmoothingEnabled = true;
          itemCtx.imageSmoothingQuality = "high";
          itemCtx.drawImage(canvas, b.minX, b.minY, bw, bh, dx, dy, dw, dh);
          return itemCanvas.toDataURL("image/png");
        });

        resolve(urls);
      } catch {
        reject(new Error("Sheet slicing failed"));
      }
    };

    img.onerror = () => reject(new Error("Sheet load failed"));
    img.src = src;
  });

  sheetCache.set(src, promise);
  return promise;
}

async function resolveStageImageUrl(stage, stageIndex, mode) {
  if (mode === "front") {
    for (const candidate of ["front.jpg", "front.png"]) {
      try {
        const sliced = await getSlicedSheetStages(candidate);
        if (sliced && sliced.length > 0) {
          return sliced[Math.min(stageIndex, sliced.length - 1)];
        }
      } catch {
        // 次へ
      }
    }
    return await getAutoTransparentDataUrl(stage.image);
  }

  if (mode === "front2") {
    for (const candidate of ["front2.jpg", "front2.png"]) {
      try {
        const sliced = await getSlicedSheetStages(candidate);
        if (sliced && sliced.length > 0) {
          return sliced[Math.min(stageIndex, sliced.length - 1)];
        }
      } catch {
        // 次へ
      }
    }
    return null;
  }

  // mode === "back"
  for (const candidate of ["back.jpg", "back.png"]) {
    try {
      const sliced = await getSlicedSheetStages(candidate);
      if (sliced && sliced.length > 0) {
        return sliced[Math.min(stageIndex, sliced.length - 1)];
      }
    } catch {
      // 次へ
    }
  }
  try {
    return await getAutoTransparentDataUrl(stage.backImage);
  } catch {
    return null;
  }
}

async function hasSecondFrontSheet() {
  for (const candidate of ["front2.jpg", "front2.png"]) {
    try {
      const list = await getSlicedSheetStages(candidate);
      if (list && list.length > 0) return true;
    } catch {
      // 次へ
    }
  }
  return false;
}

try {
  const saved = JSON.parse(localStorage.getItem("nemurin-records") || "[]");
  if (Array.isArray(saved)) {
    records = saved.filter(record =>
      record &&
      typeof record.date === "string" &&
      typeof record.hours === "number" &&
      typeof record.bedtime === "string" &&
      typeof record.wakeTime === "string"
    );
  }
} catch {
  records = [];
}

try {
  const savedPlan = JSON.parse(localStorage.getItem("nemurin-target-plan") || "null");
  if (
    savedPlan &&
    typeof savedPlan.idealHours === "number" &&
    typeof savedPlan.minGoalHours === "number"
  ) {
    targetPlan = savedPlan;
  }
} catch {
  targetPlan = null;
}

try {
  const savedSleepStart = localStorage.getItem("nemurin-sleep-start");
  if (savedSleepStart && /^\d{2}:\d{2}$/.test(savedSleepStart)) {
    sleepStartTime = savedSleepStart;
    bedtimeInput.value = savedSleepStart;
  }
} catch {
  sleepStartTime = null;
}

function getCurrentTimeStr() {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

// ==========================================
// 🌤️ 時間帯テーマ＆ねこりんのセリフ更新
// ==========================================
function getTimeThemeInfo() {
  if (sleepStartTime) {
    return {
      themeClass: "theme-sleeping",
      metaColor: "#100e1c",
      badge: "💤 おやすみ中",
      speech: `すやすや…（${sleepStartTime} からおやすみ中だよ 💤）`
    };
  }

  const now = new Date();
  const hour = now.getHours();
  const minute = now.getMinutes();

  if (hour >= 5 && hour < 11) {
    return {
      themeClass: "theme-morning",
      metaColor: "#eaf6ff",
      badge: "☀️ 朝の森",
      speech: "おはよう！☀️ 今日もいい朝だね。起きた時間を記録しよう！"
    };
  }
  if (hour >= 11 && hour < 17) {
    return {
      themeClass: "theme-day",
      metaColor: "#f1effb",
      badge: "🍀 お昼の森",
      speech: "こんにちは！🍀 今日も元気いっぱい？眠くなったら少し休憩しようね！"
    };
  }
  if (hour >= 17 && hour < 21) {
    return {
      themeClass: "theme-evening",
      metaColor: "#fdf1eb",
      badge: "🌆 夕暮れの森",
      speech: "今日もおつかれさま！🌆 夜は早めにリラックスして過ごそうね。"
    };
  }
  if (hour >= 21 && (hour < 23 || (hour === 23 && minute < 30))) {
    return {
      themeClass: "theme-night",
      metaColor: "#1b182e",
      badge: "🌙 夜の森",
      speech: "そろそろ寝る準備の時間だよ〜🌙 寝るときは『これから寝る！』を押してね！"
    };
  }
  return {
    themeClass: "theme-night",
    metaColor: "#1b182e",
    badge: "🦉 夜ふかし注意",
    speech: "ふぁ〜…もう夜ふかしだよ〜！💤 ねこりんと一緒に早くおやすみしよう？"
  };
}

function updateEnvironmentAndSpeech(customSpeech = null) {
  const info = getTimeThemeInfo();

  document.body.classList.remove("theme-morning", "theme-day", "theme-evening", "theme-night", "theme-sleeping");
  document.body.classList.add(info.themeClass);

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute("content", info.metaColor);
  }

  timePeriodBadge.textContent = info.badge;
  petSpeech.textContent = customSpeech || info.speech;

  if (sleepStartTime) {
    sleepNowBtn.hidden = true;
    sleepingControls.hidden = false;
    sleepZzz.hidden = false;
    sleepingStatusText.textContent = `🌙 ${sleepStartTime} からおやすみ中…`;
  } else {
    sleepNowBtn.hidden = false;
    sleepingControls.hidden = true;
    sleepZzz.hidden = true;
  }
}

function showTemporarySpeech(text, duration = 2600) {
  if (speechResetTimer) {
    clearTimeout(speechResetTimer);
  }
  petSpeech.textContent = text;
  speechResetTimer = setTimeout(() => {
    speechResetTimer = null;
    updateEnvironmentAndSpeech();
  }, duration);
}

setInterval(() => {
  if (!speechResetTimer) {
    updateEnvironmentAndSpeech();
  }
}, 60000);

// ==========================================
// 🌙 「これから寝る！」＆「おはよう！」処理
// ==========================================
sleepNowBtn.addEventListener("click", () => {
  const nowStr = getCurrentTimeStr();
  sleepStartTime = nowStr;
  bedtimeInput.value = nowStr;

  try {
    localStorage.setItem("nemurin-sleep-start", nowStr);
  } catch {
    // 無視
  }

  updateSleepPreview();
  updateEnvironmentAndSpeech();
  message.classList.remove("warning");
  message.textContent = `おやすみなさい！${nowStr} を寝た時刻としてメモしたよ。朝起きたら上の「おはよう！」を押してね。`;
});

cancelSleepBtn.addEventListener("click", () => {
  sleepStartTime = null;
  try {
    localStorage.removeItem("nemurin-sleep-start");
  } catch {
    // 無視
  }
  updateEnvironmentAndSpeech();
  message.classList.remove("warning");
  message.textContent = "おやすみモードを解除したよ。";
});

wakeUpRecordBtn.addEventListener("click", () => {
  if (!sleepStartTime) return;

  const nowStr = getCurrentTimeStr();
  bedtimeInput.value = sleepStartTime;
  wakeTimeInput.value = nowStr;

  const hours = getSleepHours(sleepStartTime, nowStr);

  sleepStartTime = null;
  try {
    localStorage.removeItem("nemurin-sleep-start");
  } catch {
    // 無視
  }

  updateSleepPreview();
  updateEnvironmentAndSpeech();

  if (hours < 0.05) {
    message.classList.add("warning");
    message.textContent = `おはよう！（${bedtimeInput.value} → ${nowStr}）時間が短すぎるため、下のフォームで時刻を調整して記録してね。`;
    return;
  }

  recordSleepEntry(bedtimeInput.value, wakeTimeInput.value);
});

// ==========================================
// 睡眠計算・XP判定・保存・表示処理
// ==========================================
function saveRecords() {
  try {
    localStorage.setItem("nemurin-records", JSON.stringify(records));
    return true;
  } catch {
    message.textContent = "保存できなかったよ。ブラウザの設定を確認してね。";
    return false;
  }
}

function getSleepHours(bedtime, wakeTime) {
  const [bh, bm] = bedtime.split(":").map(Number);
  const [wh, wm] = wakeTime.split(":").map(Number);

  const start = bh * 60 + bm;
  let end = wh * 60 + wm;

  if (end <= start) end += 24 * 60;

  return (end - start) / 60;
}

function getDateKey() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatHours(hours) {
  const minutes = Math.round(hours * 60);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h}時間` : `${h}時間${m}分`;
}

function evaluateSleepXp(hours) {
  const idealHours = targetPlan ? targetPlan.idealHours : 8.0;
  const minGoalHours = targetPlan ? targetPlan.minGoalHours : 6.5;

  if (hours >= idealHours) {
    return { xpDelta: 35, status: "ideal", badgeText: "理想達成！ +35 XP" };
  }
  if (hours >= minGoalHours) {
    return { xpDelta: 25, status: "bonus", badgeText: "最低クリア +25 XP" };
  }
  if (hours >= minGoalHours - 1) {
    return { xpDelta: 10, status: "normal", badgeText: "あと少し +10 XP" };
  }
  return { xpDelta: -10, status: "minus", badgeText: "寝不足注意 -10 XP" };
}

function updateSleepPreview() {
  const previewDuration = document.getElementById("previewDuration");
  const previewXp = document.getElementById("previewXp");

  if (!bedtimeInput.value || !wakeTimeInput.value) {
    previewDuration.textContent = "--";
    previewXp.textContent = "-- XP";
    return;
  }

  const hours = getSleepHours(bedtimeInput.value, wakeTimeInput.value);
  previewDuration.textContent = formatHours(hours);

  const { status, badgeText } = evaluateSleepXp(hours);
  previewXp.classList.toggle("minus", status === "minus");
  previewXp.classList.toggle("ideal", status === "ideal");
  previewXp.textContent = badgeText;
}

bedtimeInput.addEventListener("input", updateSleepPreview);
wakeTimeInput.addEventListener("input", updateSleepPreview);

document.querySelectorAll(".quick-chips").forEach(group => {
  const targetId = group.dataset.target;
  const inputEl = document.getElementById(targetId);

  group.querySelectorAll(".chip-btn[data-time]").forEach(btn => {
    btn.addEventListener("click", () => {
      inputEl.value = btn.dataset.time;
      updateSleepPreview();
    });
  });
});

document.getElementById("wakeNowBtn").addEventListener("click", () => {
  wakeTimeInput.value = getCurrentTimeStr();
  updateSleepPreview();
});

function calculateTotalXP(recordList) {
  let xp = 0;
  for (const r of recordList) {
    const delta = typeof r.xpDelta === "number" ? r.xpDelta : 20;
    xp = Math.max(0, xp + delta);
  }
  return xp;
}

function getLevel(totalXP) {
  return Math.min(8, Math.floor(totalXP / 100) + 1);
}

function createFallbackElement(stageIndex) {
  const svgNS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNS, "svg");
  svg.setAttribute("viewBox", "0 0 200 200");
  svg.classList.add("pet-image");

  const body = document.createElementNS(svgNS, "ellipse");
  body.setAttribute("cx", "100");
  body.setAttribute("cy", "112");
  body.setAttribute("rx", String(54 + stageIndex * 2));
  body.setAttribute("ry", String(46 + stageIndex * 1.5));
  body.setAttribute("fill", "#ffffff");
  body.setAttribute("stroke", "#8171cc");
  body.setAttribute("stroke-width", "4");

  const leftEar = document.createElementNS(svgNS, "polygon");
  leftEar.setAttribute("points", "58,82 68,42 90,72");
  leftEar.setAttribute("fill", "#ffffff");
  leftEar.setAttribute("stroke", "#8171cc");
  leftEar.setAttribute("stroke-width", "4");
  leftEar.setAttribute("stroke-linejoin", "round");

  const rightEar = document.createElementNS(svgNS, "polygon");
  rightEar.setAttribute("points", "142,82 132,42 110,72");
  rightEar.setAttribute("fill", "#ffffff");
  rightEar.setAttribute("stroke", "#8171cc");
  rightEar.setAttribute("stroke-width", "4");
  rightEar.setAttribute("stroke-linejoin", "round");

  const eyeL = document.createElementNS(svgNS, "circle");
  eyeL.setAttribute("cx", "82");
  eyeL.setAttribute("cy", "108");
  eyeL.setAttribute("r", "5");
  eyeL.setAttribute("fill", "#373451");

  const eyeR = document.createElementNS(svgNS, "circle");
  eyeR.setAttribute("cx", "118");
  eyeR.setAttribute("cy", "108");
  eyeR.setAttribute("r", "5");
  eyeR.setAttribute("fill", "#373451");

  const mouth = document.createElementNS(svgNS, "path");
  mouth.setAttribute("d", "M 93 118 Q 100 125 107 118");
  mouth.setAttribute("fill", "none");
  mouth.setAttribute("stroke", "#373451");
  mouth.setAttribute("stroke-width", "3");
  mouth.setAttribute("stroke-linecap", "round");

  svg.append(leftEar, rightEar, body, eyeL, eyeR, mouth);
  return svg;
}

function spawnParticles(container, icons, count = 10) {
  container.replaceChildren();
  for (let i = 0; i < count; i++) {
    const span = document.createElement("span");
    span.className = "sparkle";
    span.textContent = icons[i % icons.length];

    const angle = (Math.PI * 2 * i) / count + (Math.random() * 0.35 - 0.17);
    const distance = 75 + Math.random() * 50;
    const tx = Math.cos(angle) * distance;
    const ty = Math.sin(angle) * distance;

    span.style.setProperty("--tx", `${tx.toFixed(1)}px`);
    span.style.setProperty("--ty", `${ty.toFixed(1)}px`);
    span.style.animationDelay = `${(i * 0.03).toFixed(2)}s`;

    container.appendChild(span);
  }
}

function triggerEvolutionEffect() {
  petCard.classList.remove("evolving-glow");
  evolveFlash.classList.remove("active");
  void petCard.offsetWidth;
  petCard.classList.add("evolving-glow");
  evolveFlash.classList.add("active");

  spawnParticles(evolveParticles, ["✨", "⭐", "💫", "🌟"], 10);

  setTimeout(() => {
    pet.classList.remove("pet-evolve");
    petCard.classList.remove("evolving-glow");
    evolveFlash.classList.remove("active");
    evolveParticles.replaceChildren();
  }, 1400);
}

function render(showEvolution = false) {
  resetPhysicsState();
  updateEnvironmentAndSpeech();

  const totalXP = calculateTotalXP(records);
  const level = getLevel(totalXP);
  const currentXP = level === 8 ? 100 : totalXP % 100;

  document.getElementById("level").textContent = `Lv.${level}`;
  document.getElementById("xpText").textContent = `${currentXP} / 100 XP`;
  document.getElementById("xpBar").style.width = `${currentXP}%`;

  const badge = document.getElementById("targetSleepBadge");
  if (targetPlan) {
    badge.textContent = `最低 ${formatHours(targetPlan.minGoalHours)} / 理想 ${formatHours(targetPlan.idealHours)}`;
  } else {
    badge.textContent = "最低 6時間30分 / 理想 8時間";
  }

  const stageIndex = Math.min(level - 1, stages.length - 1);
  const stage = stages[stageIndex];

  const petName = document.getElementById("petName");
  const petMood = document.getElementById("petMood");

  const img = document.createElement("img");
  img.alt = stage.name;
  img.draggable = false;
  img.className = "pet-image";

  resolveStageImageUrl(stage, stageIndex, "front")
    .then(cleanUrl => {
      img.src = cleanUrl;
    })
    .catch(() => {
      const fallback = createFallbackElement(stageIndex);
      pet.replaceChildren(fallback);
    });

  pet.replaceChildren(img);
  petName.textContent = stage.name;

  if (showEvolution) {
    petMood.textContent = `✨ 進化したよ！第${stageIndex + 1}段階になったよ！`;
    showTemporarySpeech(`やったー！第${stageIndex + 1}段階に進化したよ！✨`, 3500);
    pet.classList.remove("pet-evolve");
    void pet.offsetWidth;
    pet.classList.add("pet-evolve");
    triggerEvolutionEffect();
  } else {
    petMood.textContent =
      stageIndex === 0
        ? "タップや引っ張りを試そう！"
        : `第${stageIndex + 1}段階まで成長したよ！`;
    pet.classList.remove("pet-evolve");
  }

  const uniqueDays = new Set(records.map(record => record.date));
  document.getElementById("daysCount").textContent = `${uniqueDays.size}日`;

  const average = records.length
    ? records.reduce((sum, record) => sum + record.hours, 0) / records.length
    : null;

  document.getElementById("average").textContent =
    average === null ? "--" : formatHours(average);

  historyBox.replaceChildren();

  if (records.length === 0) {
    historyBox.textContent = "記録すると、ここに表示されるよ。";
    updateSleepPreview();
    return;
  }

  records.slice().reverse().forEach(record => {
    const item = document.createElement("div");
    item.className = "history-item";

    const left = document.createElement("div");
    const date = document.createElement("strong");
    date.textContent = record.date;

    const times = document.createElement("span");
    times.textContent = `${record.bedtime} → ${record.wakeTime}`;
    left.append(date, times);

    const right = document.createElement("div");
    right.className = "history-right";

    const duration = document.createElement("strong");
    duration.textContent = formatHours(record.hours);

    const delta = typeof record.xpDelta === "number" ? record.xpDelta : 20;
    const xpBadge = document.createElement("span");
    xpBadge.className = delta < 0 ? "xp-tag minus" : "xp-tag";
    xpBadge.textContent = delta >= 0 ? `+${delta} XP` : `${delta} XP`;

    right.append(duration, xpBadge);
    item.append(left, right);
    historyBox.append(item);
  });

  updateSleepPreview();
}

// ==========================================
// 🔍 ねこりんアッププレビュー＆向き切り替え
// ==========================================
async function loadPreviewCharacterImage(playTurnAnim = false) {
  const totalXP = calculateTotalXP(records);
  const level = getLevel(totalXP);
  const stageIndex = Math.min(level - 1, stages.length - 1);
  const stage = stages[stageIndex];
  const hasFront2 = await hasSecondFrontSheet();

  const labelMap = {
    front: hasFront2 ? "正面（右向き）" : "正面",
    front2: "正面（左向き）",
    back: "後ろ姿"
  };
  previewStageTag.textContent = `Lv.${level} ・ ${labelMap[viewMode]}`;

  if (viewMode === "front") {
    toggleTurnBtn.textContent = hasFront2 ? "🔄 反対向きにする" : "🔄 くるっと後ろを向かせる";
  } else if (viewMode === "front2") {
    toggleTurnBtn.textContent = "🔄 くるっと後ろを向かせる";
  } else {
    toggleTurnBtn.textContent = "🔄 正面を向かせる";
  }

  const img = document.createElement("img");
  img.alt = stage.name;
  img.draggable = false;
  img.className = "pet-image";
  if (playTurnAnim) {
    img.classList.add("motion-flip");
  }

  previewPet.replaceChildren(img);

  try {
    const resolvedUrl = await resolveStageImageUrl(stage, stageIndex, viewMode);
    if (resolvedUrl) {
      img.src = resolvedUrl;
      return;
    }
    img.src = await resolveStageImageUrl(stage, stageIndex, "front");
    if (viewMode === "back") {
      previewSpeech.textContent = "GitHub に「back.jpg」をアップすると後ろ姿になるよ！🐾";
    }
  } catch {
    previewPet.replaceChildren(createFallbackElement(stageIndex));
  }
}

openPreviewBtn.addEventListener("click", () => {
  viewMode = "front";
  previewSpeech.textContent = "こんなに近くで見られるとちょっと照れるな〜♪";
  previewModal.hidden = false;
  loadPreviewCharacterImage(false);
});

function closePreviewModal() {
  previewModal.hidden = true;
  previewParticles.replaceChildren();
}

closePreviewBtn.addEventListener("click", closePreviewModal);
previewBackdrop.addEventListener("click", closePreviewModal);

toggleTurnBtn.addEventListener("click", async () => {
  const hasFront2 = await hasSecondFrontSheet();

  if (viewMode === "front") {
    viewMode = hasFront2 ? "front2" : "back";
  } else if (viewMode === "front2") {
    viewMode = "back";
  } else {
    viewMode = "front";
  }

  loadPreviewCharacterImage(true);

  if (viewMode === "back") {
    previewSpeech.textContent = "しっぽや背中のしましま、どうかな…？🐾";
  } else if (viewMode === "front2") {
    previewSpeech.textContent = "こっち向きのお顔もかわいいでしょ？♪";
  } else {
    previewSpeech.textContent = "じゃーん！こっちが正面だよ〜！✨";
  }
});

// 4つのこだわりモーションボタン
document.querySelectorAll(".motion-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    const img = previewPet.querySelector(".pet-image");
    if (!img) return;

    resetPhysicsState();
    const motion = btn.dataset.motion;
    img.style.transform = "";
    img.classList.remove("tap-bounce", "motion-flip", "motion-hop", "motion-pet", "motion-spin", "motion-doze");
    void img.offsetWidth;

    if (motion === "hop") {
      img.classList.add("motion-hop");
      previewSpeech.textContent = viewMode === "back"
        ? "後ろ向きでもぴょんぴょん跳べるよ〜！🐾"
        : "わーい！ぴょんぴょん楽しいねっ！✨";
    } else if (motion === "pet") {
      img.classList.add("motion-pet");
      spawnParticles(previewParticles, ["💕", "💖", "✨", "🌸"], 8);
      previewSpeech.textContent = viewMode === "back"
        ? "背中なでなでされるの気持ちいい〜…💕"
        : "ごろごろ〜♪ もっと撫でていいよ〜💕";
    } else if (motion === "spin") {
      img.classList.add("motion-spin");
      spawnParticles(previewParticles, ["💫", "⭐", "✨"], 8);
      previewSpeech.textContent = "くるりんっ！目が回っちゃいそう〜💫";
    } else if (motion === "doze") {
      img.classList.add("motion-doze");
      spawnParticles(previewParticles, ["💤", "🌙"], 5);
      previewSpeech.textContent = "うとうと…そろそろ眠くなってきちゃった…💤";
    }
  });
});

// ==========================================
// 睡眠記録共通処理（フォーム送信＆おはようボタン兼用）
// ==========================================
function recordSleepEntry(bedtime, wakeTime) {
  if (!bedtime || !wakeTime) {
    message.classList.add("warning");
    message.textContent = "寝た時刻と起きた時刻を入力してね。";
    return;
  }

  const hours = getSleepHours(bedtime, wakeTime);

  if (hours <= 0 || hours > 20) {
    message.classList.add("warning");
    message.textContent = "入力した時刻を確認してね。";
    return;
  }

  const oldLevel = getLevel(calculateTotalXP(records));
  const { xpDelta, status } = evaluateSleepXp(hours);

  let feedbackText = "";
  let isWarning = false;

  if (status === "ideal") {
    feedbackText =
      `${formatHours(hours)}を記録したよ！理想の睡眠時間をクリア！ねこりんに +${xpDelta} XP 届いたよ！`;
  } else if (status === "bonus") {
    feedbackText =
      `${formatHours(hours)}を記録したよ！最低ラインをしっかり達成！ねこりんに +${xpDelta} XP 届いたよ！`;
  } else if (status === "minus") {
    isWarning = true;
    const minStr = targetPlan ? formatHours(targetPlan.minGoalHours) : "6時間30分";
    feedbackText =
      `${formatHours(hours)}を記録したよ。最低ライン（${minStr}）より1時間以上短かったため、` +
      `ねこりんの元気が少し減っちゃった…（${xpDelta} XP）`;
  } else {
    feedbackText =
      `${formatHours(hours)}を記録したよ！最低ラインまであと少しだけど、記録えらい！（+${xpDelta} XP）`;
  }

  const record = {
    date: getDateKey(),
    bedtime,
    wakeTime,
    hours,
    xpDelta
  };

  records.push(record);

  if (!saveRecords()) {
    records.pop();
    return;
  }

  const newLevel = getLevel(calculateTotalXP(records));
  const evolved = newLevel > oldLevel;

  render(evolved);

  if (!evolved) {
    if (status === "ideal") {
      showTemporarySpeech("理想の睡眠時間クリア！完璧すぎて感動〜！🌟", 3200);
    } else if (status === "bonus") {
      showTemporarySpeech("忙しい中で最低ライン達成えらいっ！✨", 3200);
    } else if (status === "minus") {
      showTemporarySpeech("かなり寝不足かも…今夜は早めに布団に入ろうね💤", 3200);
    } else {
      showTemporarySpeech("記録ありがとう！次は最低ラインを目指そうね🐾", 3000);
    }
  }

  message.classList.toggle("warning", isWarning);
  if (newLevel === 8 && oldLevel < 8) {
    message.textContent = "🎉 最終進化だよ！おめでとう！";
  } else if (evolved) {
    message.textContent = `✨ Lv.${newLevel} に進化したよ！ ${feedbackText}`;
  } else {
    message.textContent = feedbackText;
  }

  petCard.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

form.addEventListener("submit", event => {
  event.preventDefault();
  recordSleepEntry(bedtimeInput.value, wakeTimeInput.value);
});

document.getElementById("clearButton").addEventListener("click", () => {
  if (!confirm("すべての睡眠記録を消してもいい？")) {
    return;
  }

  const previousRecords = records;
  records = [];

  if (!saveRecords()) {
    records = previousRecords;
    return;
  }

  message.classList.remove("warning");
  message.textContent = "記録をリセットしたよ。";
  render();
});

// ==========================================
// 🤖 睡眠診断AI（日本の学生の現実データ対応・2段階プラン）
// ==========================================
const aiQuestions = [
  {
    text: "Q1. あなたの年齢（ライフステージ）に一番近いものはどれかな？",
    options: [
      {
        label: "中学生・高校生（13〜18歳）",
        ageGroup: "highschool",
        ageLabel: "中高生",
        guidelineRange: "8〜10時間",
        baseIdeal: 8.0
      },
      {
        label: "大学生・専門学生（19〜22歳）",
        ageGroup: "university",
        ageLabel: "大学生・専門学生",
        guidelineRange: "7〜9時間",
        baseIdeal: 7.5
      },
      {
        label: "社会人・大人",
        ageGroup: "adult",
        ageLabel: "大人",
        guidelineRange: "6〜8時間",
        baseIdeal: 7.0
      }
    ]
  },
  {
    text: "Q2. 今の平日の平均睡眠時間はどれくらい？",
    options: [
      { label: "6時間未満（5時間台など）", currentAvg: 5.5 },
      { label: "6〜7時間くらい", currentAvg: 6.5 },
      { label: "7〜8時間くらい", currentAvg: 7.5 },
      { label: "8時間以上しっかり寝ている", currentAvg: 8.5 }
    ]
  },
  {
    text: "Q3. 朝起きたときの気分や、日中の眠気はどう？",
    options: [
      { label: "朝スッキリ起きられて、日中も眠くない", fatigue: 0 },
      { label: "少し眠い・昼食後などに眠くなることがある", fatigue: 0.5 },
      { label: "朝つらくて、授業や仕事中も強い眠気がある", fatigue: 1.0 }
    ]
  },
  {
    text: "Q4. 休日は平日よりどれくらい長く寝ちゃう？（寝だめチェック）",
    options: [
      { label: "平日とほぼ同じ（差は1時間以内）", debt: 0 },
      { label: "1〜2時間くらい長く寝る", debt: 0.5 },
      { label: "3時間以上長く寝てしまう", debt: 1.0 }
    ]
  }
];

const startAiButton = document.getElementById("startAiButton");
const aiChatBox = document.getElementById("aiChatBox");
const aiQuestionEl = document.getElementById("aiQuestion");
const aiOptionsEl = document.getElementById("aiOptions");
const aiResultBox = document.getElementById("aiResultBox");

let currentQuestionIndex = 0;
let aiAnswers = [];

function showAiQuestion(index) {
  const q = aiQuestions[index];
  aiQuestionEl.textContent = q.text;
  aiOptionsEl.replaceChildren();

  q.options.forEach(opt => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "ai-option-btn";
    btn.textContent = opt.label;
    btn.addEventListener("click", () => {
      aiAnswers.push(opt);
      if (currentQuestionIndex + 1 < aiQuestions.length) {
        currentQuestionIndex++;
        showAiQuestion(currentQuestionIndex);
      } else {
        finishAiDiagnosis();
      }
    });
    aiOptionsEl.appendChild(btn);
  });
}

function finishAiDiagnosis() {
  aiChatBox.hidden = true;

  const profile = aiAnswers[0];
  const currentAvg = aiAnswers[1].currentAvg;
  const fatigue = aiAnswers[2].fatigue;
  const debt = aiAnswers[3].debt;

  const idealHours = Math.min(8.5, profile.baseIdeal + (fatigue + debt >= 1.5 ? 0.5 : 0));

  let minGoalHours = 6.5;
  if (currentAvg <= 5.5) {
    minGoalHours = 6.0;
  } else if (currentAvg <= 6.5) {
    minGoalHours = 6.5;
  } else if (currentAvg <= 7.5) {
    minGoalHours = 7.0;
  } else {
    minGoalHours = 7.5;
  }

  targetPlan = {
    idealHours,
    minGoalHours,
    ageLabel: profile.ageLabel,
    guidelineRange: profile.guidelineRange
  };

  try {
    localStorage.setItem("nemurin-target-plan", JSON.stringify(targetPlan));
  } catch {
    // 無視
  }

  let advice = "";
  if (profile.ageGroup === "highschool") {
    advice =
      `厚労省のガイドでは中高生は<strong>${profile.guidelineRange}</strong>が理想とされているけど、` +
      `日本の高校生の平日平均は<strong>約6時間半</strong>で、部活や勉強があると毎日8時間はなかなか大変だよね。` +
      `だから本当は<strong>${formatHours(idealHours)}</strong>寝るのがベストだけど、忙しい平日は<strong>最低でも ${formatHours(minGoalHours)}</strong>寝られればしっかり合格ラインだよ！`;
  } else {
    advice =
      `厚労省ガイドの目安は<strong>${profile.guidelineRange}</strong>だよ。` +
      `本当は<strong>${formatHours(idealHours)}</strong>寝るのが理想だけど、忙しい日でも<strong>最低 ${formatHours(minGoalHours)}</strong>確保できればバッチリ！`;
  }

  if (debt >= 1.0) {
    advice += " 休日に3時間以上寝だめしているときは、平日の寝る時間を15分だけでも早めると月曜がすごくラクになるよ。";
  }

  aiResultBox.hidden = false;
  aiResultBox.innerHTML =
    `<p class="ai-result-title">📊 ${profile.ageLabel}向け・現実的な2段階プラン</p>` +
    `<div class="plan-grid">` +
      `<div class="plan-box">` +
        `<span class="plan-label">🌟 本来の理想時間</span>` +
        `<span class="plan-hours">${formatHours(idealHours)}</span>` +
        `<span class="plan-sub">達成で +35 XP</span>` +
      `</div>` +
      `<div class="plan-box minimum">` +
        `<span class="plan-label">🛡️ 最低でも寝よう！</span>` +
        `<span class="plan-hours">${formatHours(minGoalHours)}</span>` +
        `<span class="plan-sub">達成で +25 XP</span>` +
      `</div>` +
    `</div>` +
    `<p class="ai-advice-text">${advice}</p>` +
    `<p class="ai-rule-note">※ <strong>${formatHours(minGoalHours)}以上</strong>寝ればしっかりプラス評価！それより少し短くても（${formatHours(Math.max(4, minGoalHours - 1))}まで）+10 XP もらえるよ。</p>`;

  startAiButton.textContent = "もう一度AI診断をする";
  render();
}

startAiButton.addEventListener("click", () => {
  currentQuestionIndex = 0;
  aiAnswers = [];
  aiResultBox.hidden = true;
  aiChatBox.hidden = false;
  showAiQuestion(0);
});

// ==========================================
// 🐱 ねこりん「びよーん！」＆タップアクション（メイン＆プレビュー共通）
// ==========================================
let isPointerDown = false;
let isDragging = false;
let startX = 0;
let startY = 0;
let currentX = 0;
let currentY = 0;
let velX = 0;
let velY = 0;
let springFrameId = null;
let currentImage = null;
let activeContainer = null;

const tapReactions = [
  "ぴょんっ！なでてくれてありがとう〜！💕",
  "わっ！くすぐったいよ〜！✨",
  "ぷにぷに〜！今日もいい夢見ようね♪",
  "やっほー！ねこりんは元気いっぱいだよ！🐾"
];

const backTapReactions = [
  "わっ！後ろからつつかないで〜！😳",
  "しっぽはデリケートなんだよ〜！🐾",
  "ふりむきねこりん！背中もかわいいでしょ？✨",
  "くすぐったいよ〜！後ろからハグ？💕"
];

function stopSpringAnimation() {
  if (springFrameId !== null) {
    cancelAnimationFrame(springFrameId);
    springFrameId = null;
  }
}

function resetPhysicsState() {
  stopSpringAnimation();
  currentX = 0;
  currentY = 0;
  isPointerDown = false;
  isDragging = false;
  currentImage = null;
  activeContainer = null;
}

function applyStretchTransform(image, x, y) {
  const dist = Math.hypot(x, y);
  if (dist < 0.5) {
    image.style.transform = `translate(${x}px, ${y}px)`;
    return;
  }

  const angle = Math.atan2(y, x);
  const stretch = 1 + Math.min(0.45, dist * 0.0055);
  const squash = 1 / Math.sqrt(stretch);

  image.style.transform =
    `translate(${x}px, ${y}px) rotate(${angle}rad) scale(${stretch}, ${squash}) rotate(${-angle}rad)`;
}

function playTapAnimation(image, isPreviewTarget) {
  stopSpringAnimation();
  currentX = 0;
  currentY = 0;
  image.style.transform = "";
  image.classList.remove("tap-bounce", "motion-flip", "motion-hop", "motion-pet", "motion-spin", "motion-doze", "springing", "dragging");
  void image.offsetWidth;
  image.classList.add("tap-bounce");

  if (isPreviewTarget) {
    const list = viewMode === "back" ? backTapReactions : tapReactions;
    previewSpeech.textContent = list[Math.floor(Math.random() * list.length)];
    return;
  }

  if (sleepStartTime) {
    showTemporarySpeech("むにゃ…おやすみ中だよ〜 💤", 2000);
  } else {
    const randomLine = tapReactions[Math.floor(Math.random() * tapReactions.length)];
    showTemporarySpeech(randomLine, 2200);
  }
}

function startSpringReturn(image) {
  stopSpringAnimation();
  image.classList.remove("dragging", "tap-bounce");
  image.classList.add("springing");

  velX = 0;
  velY = 0;
  const stiffness = 0.22;
  const damping = 0.74;

  function step() {
    const forceX = -currentX * stiffness;
    const forceY = -currentY * stiffness;

    velX = (velX + forceX) * damping;
    velY = (velY + forceY) * damping;

    currentX += velX;
    currentY += velY;

    const speed = Math.hypot(velX, velY);
    const dist = Math.hypot(currentX, currentY);

    if (dist < 0.35 && speed < 0.35) {
      currentX = 0;
      currentY = 0;
      image.style.transform = "";
      image.classList.remove("springing");
      springFrameId = null;
      return;
    }

    const refX = dist > 2 ? currentX : velX * 3;
    const refY = dist > 2 ? currentY : velY * 3;
    const refDist = Math.hypot(refX, refY);

    if (refDist >= 0.5) {
      const angle = Math.atan2(refY, refX);
      const stretch = 1 + Math.min(0.4, refDist * 0.0055);
      const squash = 1 / Math.sqrt(stretch);
      image.style.transform =
        `translate(${currentX}px, ${currentY}px) rotate(${angle}rad) scale(${stretch}, ${squash}) rotate(${-angle}rad)`;
    } else {
      image.style.transform = `translate(${currentX}px, ${currentY}px)`;
    }

    springFrameId = requestAnimationFrame(step);
  }

  springFrameId = requestAnimationFrame(step);
}

function attachInteractivePhysics(container, isPreviewTarget) {
  container.addEventListener("pointerdown", (event) => {
    const image = container.querySelector(".pet-image");
    if (!image) return;

    stopSpringAnimation();
    activeContainer = container;
    currentImage = image;
    isPointerDown = true;
    isDragging = false;
    startX = event.clientX - currentX;
    startY = event.clientY - currentY;

    if (container.setPointerCapture) {
      container.setPointerCapture(event.pointerId);
    }
  });

  container.addEventListener("pointermove", (event) => {
    if (!isPointerDown || !currentImage || activeContainer !== container) return;

    const rawDx = event.clientX - startX;
    const rawDy = event.clientY - startY;

    if (!isDragging && Math.hypot(rawDx, rawDy) > 6) {
      isDragging = true;
      currentImage.classList.remove("tap-bounce", "motion-flip", "motion-hop", "motion-pet", "motion-spin", "motion-doze", "springing");
      currentImage.classList.add("dragging");
    }

    if (!isDragging) return;

    const maxPull = isPreviewTarget ? 105 : 80;
    const dist = Math.hypot(rawDx, rawDy);
    const resistedDist = maxPull * Math.tanh(dist / 120);
    const ratio = dist > 0 ? resistedDist / dist : 0;

    currentX = rawDx * ratio;
    currentY = rawDy * ratio;

    applyStretchTransform(currentImage, currentX, currentY);
  });

  const finish = (event) => {
    if (!isPointerDown || activeContainer !== container) return;
    isPointerDown = false;

    if (event && container.hasPointerCapture && container.hasPointerCapture(event.pointerId)) {
      container.releasePointerCapture(event.pointerId);
    }

    if (!currentImage) return;
    const image = currentImage;
    currentImage = null;
    activeContainer = null;

    if (isDragging) {
      isDragging = false;
      startSpringReturn(image);
    } else {
      playTapAnimation(image, isPreviewTarget);
    }
  };

  container.addEventListener("pointerup", finish);
  container.addEventListener("pointercancel", finish);
}

attachInteractivePhysics(pet, false);
attachInteractivePhysics(previewPet, true);

render();
