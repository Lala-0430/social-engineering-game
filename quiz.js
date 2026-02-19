// quiz.js
// Multi-question engine with spaced re-asking of incorrect items until cleared.
// - Each question has a category (shown by UI).
// - On correct: question is cleared and removed from the queue.
// - On incorrect or time up: question is re-enqueued 2–4 items later.
// - When all unique items are cleared, onGameEnd fires CLEAR.

const ROUND_DURATION_MS = 45_000; // 30 secs per question
const TICK_MS = 100;

export async function createQuiz(hooks) {
  const res = await fetch("./src/data/questions.json");
  const rawPool = await res.json();

  // Attach internal ids
  const pool = rawPool.map((q, idx) => ({ ...q, _id: idx }));
  const total = pool.length;

  let clearedSet = new Set();         // set of _id cleared
  let queue = shuffle(pool.map((q) => q._id)); // ids queue
  let currentId = null;

  let timerId = null;
  let roundDeadline = 0;

  // Initial status
  hooks.onInit?.({ total, cleared: 0 });

  function start() {
    clearedSet = new Set();
    queue = shuffle(pool.map((q) => q._id));
    hooks.onStatus?.({ cleared: clearedSet.size, total });
    next();
  }

  function next() {
    if (clearedSet.size >= total) {
      hooks.onGameEnd?.({ total });
      return;
    }

    // Skip already cleared ids if present
    while (queue.length && clearedSet.has(queue[0])) queue.shift();
    if (!queue.length) {
      // Re-seed with remaining (should be rare)
      queue = shuffle(pool.filter((q) => !clearedSet.has(q._id)).map((q) => q._id));
    }

    currentId = queue.shift();
    const q = pool.find((x) => x._id === currentId);
    hooks.onQuestion?.(toView(q));
    runTimer();
  }

  function runTimer() {
    clearInterval(timerId);
    roundDeadline = Date.now() + ROUND_DURATION_MS;
    hooks.onTick?.(1);
    timerId = setInterval(() => {
      const remain = roundDeadline - Date.now();
      const ratio = Math.max(0, remain / ROUND_DURATION_MS);
      hooks.onTick?.(ratio);
      if (remain <= 0) {
        clearInterval(timerId);
        grade(false);
      }
    }, TICK_MS);
  }

  function answer(key) {
    clearInterval(timerId);
    const q = pool.find((x) => x._id === currentId);
    const ok = isCorrect(q, key);
    grade(ok, q);
  }

  function grade(correct, q = pool.find((x) => x._id === currentId)) {
    if (correct) {
      clearedSet.add(q._id);
      hooks.onFeedback?.({ correct: true, explain: q.explain });
    } else {
      hooks.onFeedback?.({ correct: false, explain: q.explain });
      // Re-enqueue this id a bit later (2–4 items after the tail)
      const offset = Math.min(queue.length, 2 + Math.floor(Math.random() * 3)); // 2..4
      queue.splice(queue.length - offset, 0, q._id);
    }

    hooks.onStatus?.({ cleared: clearedSet.size, total });
    hooks.onRoundEnd?.();
    setTimeout(next, 900);
  }

  return { start, answer };
}

/* ---------- helpers ---------- */

function toView(q) {
  if (q.type === "TF") {
    return {
      type: "TF",
      category: q.category ?? "General",
      subtitle: q.subtitle ?? "Is this true or false?",
      prompt: q.prompt,
      choices: [
        { key: "TRUE", label: "True" },
        { key: "FALSE", label: "False" }
      ]
    };
  }
  // MCQ
  return {
    type: "MCQ",
    category: q.category ?? "General",
    subtitle: q.subtitle ?? "Example",
    prompt: q.prompt,
    choices: [
      { key: "A", label: q.choices[0] },
      { key: "B", label: q.choices[1] },
      { key: "C", label: q.choices[2] },
      { key: "D", label: q.choices[3] }
    ]
  };
}

function isCorrect(q, key) {
  if (q.type === "TF") {
    const expected = q.answer === true ? "TRUE" : "FALSE";
    return expected === String(key).toUpperCase();
  }
  const map = { A: 0, B: 1, C: 2, D: 3 };
  return map[String(key).toUpperCase()] === q.answer;
}

function shuffle(arr) {
  return [...arr].sort(() => Math.random() - 0.5);
}