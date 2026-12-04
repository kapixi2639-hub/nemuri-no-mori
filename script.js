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

// PWA（Service Worker）の登録
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // ローカル開発時などで登録できない場合は無視
    });
  });
}

// オリジナルキャラクター
const stages = [
  { image: "111.png", name: "ねこりん" },
  { image: "222.png", name: "ねこりん" },
  { image: "333.png", name: "ねこりん" },
  { image: "444.png", name: "ねこりん" },
  { image: "555.png", name: "ねこりん" },
  { image: "666.png", name: "ねこりん" },
  { image: "777.png", name: "ねこりん" },
  { image: "888.png", name: "ねこりん" }
];

let records = [];
let targetSleepHours = null;
let sleepStartTime = null; // 「これから寝る！」を押した時刻（"HH:MM"）
let speechResetTimer = null;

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
  const savedTarget = localStorage.getItem("nemurin-target-sleep");
  if (savedTarget !== null && !Number.isNaN(Number(savedTarget))) {
    targetSleepHours = Number(savedTarget);
  }
} catch {
  targetSleepHours = null;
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

  // おやすみ中UIの切り替え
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

// 1分ごとに時間帯テーマを自動チェック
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

  // おやすみ状態を解除
  sleepStartTime = null;
  try {
    localStorage.removeItem("nemurin-sleep-start");
  } catch {
    // 無視
  }

  updateSleepPreview();
  updateEnvironmentAndSpeech();

  // すぐに押して0分などの場合は手動確認を促す
  if (hours < 0.05) {
    message.classList.add("warning");
    message.textContent = `おはよう！（${bedtimeInput.value} → ${nowStr}）時間が短すぎるため、下のフォームで時刻を調整して記録してね。`;
    return;
  }

  // そのまま記録を実行！
  recordSleepEntry(bedtimeInput.value, wakeTimeInput.value);
});

// ==========================================
// 睡眠計算・保存・表示処理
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
  if (targetSleepHours === null) {
    return { xpDelta: 20, status: "normal" };
  }
  const diff = hours - targetSleepHours;
  if (diff <= -2) {
    return { xpDelta: -15, status: "minus" };
  } else if (diff >= 0) {
    return { xpDelta: 30, status: "bonus" };
  } else {
    return { xpDelta: 20, status: "normal" };
  }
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

  const { xpDelta, status } = evaluateSleepXp(hours);
  previewXp.classList.toggle("minus", status === "minus");
  previewXp.textContent = xpDelta >= 0 ? `+${xpDelta} XP 予定` : `${xpDelta} XP 予定`;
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

function triggerEvolutionEffect() {
  petCard.classList.remove("evolving-glow");
  evolveFlash.classList.remove("active");
  evolveParticles.replaceChildren();

  void petCard.offsetWidth;
  petCard.classList.add("evolving-glow");
  evolveFlash.classList.add("active");

  const icons = ["✨", "⭐", "💫", "🌟", "✨", "⭐", "💫", "🌟", "✨", "⭐"];
  icons.forEach((icon, i) => {
    const span = document.createElement("span");
    span.className = "sparkle";
    span.textContent = icon;

    const angle = (Math.PI * 2 * i) / icons.length + (Math.random() * 0.3 - 0.15);
    const distance = 75 + Math.random() * 45;
    const tx = Math.cos(angle) * distance;
    const ty = Math.sin(angle) * distance;

    span.style.setProperty("--tx", `${tx.toFixed(1)}px`);
    span.style.setProperty("--ty", `${ty.toFixed(1)}px`);
    span.style.animationDelay = `${(i * 0.03).toFixed(2)}s`;

    evolveParticles.appendChild(span);
  });

  setTimeout(() => {
    pet.classList.remove("pet-evolve");
    petCard.classList.remove("evolving-glow");
    evolveFlash.classList.remove("active");
    evolveParticles.replaceChildren();
  }, 1400);
}

function render(showEvolution = false) {
  stopSpringAnimation();
  currentX = 0;
  currentY = 0;
  isPointerDown = false;
  isDragging = false;
  currentImage = null;

  updateEnvironmentAndSpeech();

  const totalXP = calculateTotalXP(records);
  const level = getLevel(totalXP);
  const currentXP = level === 8 ? 100 : totalXP % 100;

  document.getElementById("level").textContent = `Lv.${level}`;
  document.getElementById("xpText").textContent = `${currentXP} / 100 XP`;
  document.getElementById("xpBar").style.width = `${currentXP}%`;

  const badge = document.getElementById("targetSleepBadge");
  if (targetSleepHours !== null) {
    badge.textContent = `目標：${formatHours(targetSleepHours)}`;
  } else {
    badge.textContent = "目標：未設定";
  }

  const stageIndex = Math.min(level - 1, stages.length - 1);
  const stage = stages[stageIndex];

  const petName = document.getElementById("petName");
  const petMood = document.getElementById("petMood");

  const img = document.createElement("img");
  img.src = stage.image;
  img.alt = stage.name;
  img.draggable = false;
  img.className = "pet-image";

  img.addEventListener("error", () => {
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

  if (status === "minus") {
    isWarning = true;
    feedbackText =
      `${formatHours(hours)}を記録したよ。目標（${formatHours(targetSleepHours)}）より2時間以上短かったため、` +
      `ねこりんの元気が少し減っちゃった…（-15 XP）`;
  } else if (status === "bonus") {
    feedbackText =
      `${formatHours(hours)}を記録したよ！目標クリア！ねこりんに +30 XP 届いたよ！`;
  } else {
    feedbackText =
      `${formatHours(hours)}を記録したよ！ねこりんに +20 XP 届いたよ！`;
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
    if (status === "bonus") {
      showTemporarySpeech("ぐっすり眠れたね！目標達成すごいよ〜！🎉", 3200);
    } else if (status === "minus") {
      showTemporarySpeech("ちょっと睡眠不足かも…今夜はゆっくり休もうね💤", 3200);
    } else {
      showTemporarySpeech("記録ありがとう！今日も一緒にがんばろうね✨", 3000);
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
// 🤖 睡眠診断AI（対話型アシスタント）
// ==========================================
const aiQuestions = [
  {
    text: "Q1. あなたの年齢（ライフステージ）に一番近いものはどれかな？",
    options: [
      { label: "中学生・高校生（成長期）", baseHours: 8.5 },
      { label: "大学生・専門学生", baseHours: 8.0 },
      { label: "社会人・大人", baseHours: 7.5 }
    ]
  },
  {
    text: "Q2. 普段、朝起きたときの気分はどう？",
    options: [
      { label: "スッキリ起きられる！", adjust: 0 },
      { label: "少し眠いけどなんとか起きられる", adjust: 0.5 },
      { label: "すごく眠くて起きるのがつらい…", adjust: 1.0 }
    ]
  },
  {
    text: "Q3. 休日は平日よりどれくらい長く寝ちゃう？",
    options: [
      { label: "平日とほぼ同じ（差は1時間以内）", adjust: 0 },
      { label: "1〜2時間くらい長く寝る", adjust: 0.5 },
      { label: "3時間以上長く寝ってしまう（寝だめ）", adjust: 1.0 }
    ]
  },
  {
    text: "Q4. 日中（授業中や仕事中）に強い眠気を感じることはある？",
    options: [
      { label: "ほとんどない", adjust: 0 },
      { label: "昼食後などにたまにある", adjust: 0.25 },
      { label: "毎日かなり眠くなる", adjust: 0.75 }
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

  const base = aiAnswers[0].baseHours;
  const extra = aiAnswers.slice(1).reduce((sum, ans) => sum + (ans.adjust || 0), 0);
  const rawHours = base + extra;
  const recommended = Math.min(10, Math.max(6.5, Math.round(rawHours * 2) / 2));

  targetSleepHours = recommended;
  try {
    localStorage.setItem("nemurin-target-sleep", String(recommended));
  } catch {
    // 無視
  }

  const minAllowed = Math.max(4, recommended - 2);

  let advice = "";
  if (extra >= 1.5) {
    advice = "普段少し睡眠不足（睡眠負債）がたまっているみたい！まずは寝る時間を30分早めることから意識してみよう。";
  } else if (extra >= 0.5) {
    advice = "まずまずのリズムだけど、あと少し睡眠を足すと日中の集中力がぐっと上がるよ！";
  } else {
    advice = "すごく理想的な睡眠リズムがとれているね！このペースをキープしよう。";
  }

  aiResultBox.hidden = false;
  aiResultBox.innerHTML =
    `<strong>✨ AI診断結果：あなたの目標は「${formatHours(recommended)}」</strong><br>` +
    `${advice}<br>` +
    `※ これから<strong>${formatHours(minAllowed)}以下</strong>（目標から-2時間）だとねこりんのXPが減り、それより多く寝るとXPが増えるよ！`;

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
// 🐱 ねこりん「びよーん！」＆タップ「ぴょん！」アクション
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

const tapReactions = [
  "ぴょんっ！なでてくれてありがとう〜！💕",
  "わっ！くすぐったいよ〜！✨",
  "ぷにぷに〜！今日もいい夢見ようね♪",
  "やっほー！ねこりんは元気いっぱいだよ！🐾"
];

function stopSpringAnimation() {
  if (springFrameId !== null) {
    cancelAnimationFrame(springFrameId);
    springFrameId = null;
  }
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

function playTapAnimation(image) {
  stopSpringAnimation();
  currentX = 0;
  currentY = 0;
  image.style.transform = "";
  image.classList.remove("tap-bounce", "springing", "dragging");
  void image.offsetWidth;
  image.classList.add("tap-bounce");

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

pet.addEventListener("pointerdown", (event) => {
  const image = pet.querySelector(".pet-image");
  if (!image) return;

  stopSpringAnimation();
  currentImage = image;
  isPointerDown = true;
  isDragging = false;
  startX = event.clientX - currentX;
  startY = event.clientY - currentY;

  if (pet.setPointerCapture) {
    pet.setPointerCapture(event.pointerId);
  }
});

pet.addEventListener("pointermove", (event) => {
  if (!isPointerDown || !currentImage) return;

  const rawDx = event.clientX - startX;
  const rawDy = event.clientY - startY;

  if (!isDragging && Math.hypot(rawDx, rawDy) > 6) {
    isDragging = true;
    currentImage.classList.remove("tap-bounce", "springing");
    currentImage.classList.add("dragging");
  }

  if (!isDragging) return;

  const maxPull = 80;
  const dist = Math.hypot(rawDx, rawDy);
  const resistedDist = maxPull * Math.tanh(dist / 110);
  const ratio = dist > 0 ? resistedDist / dist : 0;

  currentX = rawDx * ratio;
  currentY = rawDy * ratio;

  applyStretchTransform(currentImage, currentX, currentY);
});

function finishTouch(event) {
  if (!isPointerDown) return;
  isPointerDown = false;

  if (event && pet.hasPointerCapture && pet.hasPointerCapture(event.pointerId)) {
    pet.releasePointerCapture(event.pointerId);
  }

  if (!currentImage) return;
  const image = currentImage;
  currentImage = null;

  if (isDragging) {
    isDragging = false;
    startSpringReturn(image);
  } else {
    playTapAnimation(image);
  }
}

pet.addEventListener("pointerup", finishTouch);
pet.addEventListener("pointercancel", finishTouch);

render();
