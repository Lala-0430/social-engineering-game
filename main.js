// main.js
import { createQuiz } from "./quiz.js";

/* ---------- DOM refs ---------- */
const timerBar = document.getElementById("timerBar");

/* Start screen */
const startScreen = document.getElementById("startScreen");
const charButtons = Array.from(document.querySelectorAll(".char"));
const startBtn = document.getElementById("startBtn");
const lastStatusEl = document.getElementById("lastStatus");

/* Game screen */
const gameScreen = document.getElementById("gameScreen");
const categoryBadge = document.getElementById("categoryBadge");
const subtitleText = document.getElementById("subtitleText");
const promptText = document.getElementById("promptText");
const choicesEl = document.getElementById("choices");
const feedbackEl = document.getElementById("feedback");

/* Track */
const trackProgress = document.getElementById("trackProgress");
const trackRunner = document.getElementById("trackRunner");
const trackText = document.getElementById("trackText");

/* CLEAR overlay */
const clearOverlay = document.getElementById("clearOverlay");
const againBtn = document.getElementById("againBtn");

/* ---------- Safety at boot ---------- */
console.log("boot: main.js loaded");
hideOverlay();     // オーバーレイを確実に隠す（class + attribute）
showStartScreen(); // 念のため Start 画面へ

/* ---------- Character selection state ---------- */
let selectedChar = null; // { id, color }

/* Restore previous selection if any */
const saved = loadSelectedChar();
if (saved) {
  setSelectedChar(saved);
  enableStart();
}

/* Character click -> select & enable start */
charButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    const id = btn.dataset.id;
    const color = btn.dataset.color;
    setSelectedChar({ id, color });
    enableStart();
  });
});

/* Start button -> switch to game and run until CLEAR */
startBtn.addEventListener("click", () => {
  if (!selectedChar) {
    startBtn.animate(
      [
        { transform: "translateX(0)" },
        { transform: "translateX(-4px)" },
        { transform: "translateX(4px)" },
        { transform: "translateX(0)" }
      ],
      { duration: 200 }
    );
    return;
  }
  hideOverlay();
  showGameScreen();
  feedbackEl.textContent = "";
  renderTimer(1);
  quiz.start();
});

/* Back to start after CLEAR */
againBtn.addEventListener("click", () => {
  hideOverlay();
  showStartScreen();
});

/* ---------- Quiz engine + UI hooks ---------- */
let quiz;
let currentChoiceButtons = [];
let touchStartX = null;
let totalUnique = 0;
let clearedCount = 0;

async function boot() {
  quiz = await createQuiz({
    onInit: ({ total, cleared }) => {
      totalUnique = total;
      clearedCount = cleared ?? 0;
      updateTrack();
    },
    onQuestion: renderQuestion,
    onTick: renderTimer,
    onFeedback: renderFeedback,
    onStatus: ({ cleared, total }) => {
      totalUnique = total;
      clearedCount = cleared;
      updateTrack();
    },
    onRoundEnd: lockChoices,
    onGameEnd: showClear
  });
}
boot();

/* ---------- Screen helpers ---------- */
function showStartScreen() {
  startScreen.classList.remove("hidden");
  gameScreen.classList.add("hidden");
}
function showGameScreen() {
  startScreen.classList.add("hidden");
  gameScreen.classList.remove("hidden");
}

/* CLEAR overlay helpers (class + attribute 両方で制御) */
function hideOverlay() {
  clearOverlay.classList.add("hidden");
  clearOverlay.setAttribute("hidden", "true");
}
function showOverlay() {
  clearOverlay.classList.remove("hidden");
  clearOverlay.removeAttribute("hidden");
}

/* ---------- Timer bar ---------- */
function renderTimer(ratio) {
  timerBar.style.width = `${Math.max(0, Math.min(1, ratio)) * 100}%`;
}

/* ---------- Question/choices rendering ---------- */
function renderQuestion(view) {
  categoryBadge.textContent = view.category?.toUpperCase?.() ?? "GENERAL";
  subtitleText.textContent = view.subtitle ?? "";
  promptText.textContent = view.prompt ?? "";

  choicesEl.innerHTML = "";
  currentChoiceButtons = view.choices.map((c) => {
    const btn = document.createElement("button");
    btn.className = `choice ${cssClassForKey(c.key)}`;
    btn.textContent = labelForKey(c.key, c.label);
    btn.addEventListener("click", () => quiz.answer(c.key));
    choicesEl.appendChild(btn);
    return btn;
  });
  unlockChoices();
  renderTimer(1);
}

function cssClassForKey(key) {
  const k = String(key).toUpperCase();
  if (k === "TRUE") return "true";
  if (k === "FALSE") return "false";
  return k.toLowerCase(); // a/b/c/d
}
function labelForKey(key, label) {
  const k = String(key).toUpperCase();
  if (k === "TRUE" || k === "FALSE") return k;
  return `${k}. ${label}`; // e.g., "A. ..."
}

/* ---------- Feedback ---------- */
function renderFeedback({ correct, explain }) {
  feedbackEl.className = `feedback ${correct ? "ok" : "err"}`;
  feedbackEl.textContent = correct ? "Correct!" : `Incorrect: ${explain}`;
}

/* ---------- Lock/unlock ---------- */
function lockChoices() {
  currentChoiceButtons.forEach((b) => (b.disabled = true));
}
function unlockChoices() {
  currentChoiceButtons.forEach((b) => (b.disabled = false));
}

/* ---------- Track (runner) ---------- */
function updateTrack() {
  const ratio = totalUnique > 0 ? clearedCount / totalUnique : 0;
  const pct = Math.max(0, Math.min(1, ratio)) * 100;
  trackProgress.style.width = `${pct}%`;
  trackRunner.style.left = `${pct}%`;
  trackText.textContent = `${clearedCount} / ${totalUnique} cleared`;
}

/* ---------- CLEAR overlay ---------- */
function showClear({ total }) {
  try { localStorage.setItem("last:cleared", String(total)); } catch {}
  lastStatusEl.textContent = `Last: ${total} / ${total} cleared`;
  showOverlay();
  showStartScreen();
}

/* ---------- Keyboard & swipe navigation (game screen only) ---------- */
let focusedIndex = 0;
document.addEventListener("keydown", (e) => {
  if (gameScreen.classList.contains("hidden")) return;
  if (!currentChoiceButtons.length) return;
  if (["ArrowLeft", "a", "A"].includes(e.key)) {
    focusedIndex = Math.max(0, focusedIndex - 1);
    highlightFocus();
  } else if (["ArrowRight", "d", "D"].includes(e.key)) {
    focusedIndex = Math.min(currentChoiceButtons.length - 1, focusedIndex + 1);
    highlightFocus();
  } else if (["Enter", " "].includes(e.key)) {
    currentChoiceButtons[focusedIndex].click();
  }
});
function highlightFocus() {
  currentChoiceButtons.forEach((b, i) => (b.style.outline = i === focusedIndex ? "3px solid #fff" : "none"));
}
document.addEventListener("touchstart", (e) => {
  if (gameScreen.classList.contains("hidden")) return;
  touchStartX = e.changedTouches[0].clientX;
});
document.addEventListener("touchend", (e) => {
  if (gameScreen.classList.contains("hidden")) return;
  if (!currentChoiceButtons.length || touchStartX == null) return;
  const dx = e.changedTouches[0].clientX - touchStartX;
  if (Math.abs(dx) < 24) return;
  focusedIndex += dx > 0 ? 1 : -1;
  focusedIndex = Math.max(0, Math.min(currentChoiceButtons.length - 1, focusedIndex));
  highlightFocus();
  touchStartX = null;
});

/* ---------- Character selection helpers ---------- */
function setSelectedChar({ id, color }) {
  selectedChar = { id, color };
  charButtons.forEach((b) => b.classList.toggle("selected", b.dataset.id === id));
  document.documentElement.style.setProperty("--player-color", color);
  try {
    localStorage.setItem("player:id", id);
    localStorage.setItem("player:color", color);
  } catch {}
}
function loadSelectedChar() {
  try {
    const id = localStorage.getItem("player:id");
    const color = localStorage.getItem("player:color");
    if (id && color) return { id, color };
  } catch {}
  return null;
}
function enableStart() {
  startBtn.disabled = false;
}