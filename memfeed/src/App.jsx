
import React, { useEffect, useMemo, useState } from "react";

// MVP: one-file React prototype
// - Feed-style cards (tap/arrow to move)
// - Micro-quiz (3 options)
// - Lightweight spaced repetition (due scheduling)
// - LocalStorage persistence
// - Tailwind styling
// Note: This is a front-end only demo. No backend required.

// --- Demo dataset ---
const DEMO_WORDS = [
  {
    id: "w1",
    en: "occur",
    tr: "происходить",
    ipa: "/əˈkɜːr/",
    topic: "general",
    example: "Strange things can occur in old houses.",
  },
  {
    id: "w2",
    en: "approach",
    tr: "подход, приближаться",
    ipa: "/əˈprəʊtʃ/",
    topic: "general",
    example: "We need a different approach to teaching.",
  },
  {
    id: "w3",
    en: "reliable",
    tr: "надёжный",
    ipa: "/rɪˈlaɪəbl/",
    topic: "work",
    example: "He is a reliable colleague.",
  },
  {
    id: "w4",
    en: "concise",
    tr: "краткий",
    ipa: "/kənˈsaɪs/",
    topic: "work",
    example: "Give a concise summary of the report.",
  },
  {
    id: "w5",
    en: "adjust",
    tr: "настраивать, регулировать",
    ipa: "/əˈdʒʌst/",
    topic: "tech",
    example: "Adjust the settings to reduce noise.",
  },
];

// Helpers
const now = () => Date.now();
const dayMs = 24 * 60 * 60 * 1000;
const shuffle = (arr) => [...arr].sort(() => Math.random() - 0.5);

// Simple TTS helper using Web Speech API
function speak(text, lang = "en-US") {
  try {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  } catch (e) {
    console.warn("TTS not supported", e);
  }
}

function loadProgress() {
  try {
    const raw = localStorage.getItem("mvp_srs_progress_v1");
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}
function saveProgress(p) {
  localStorage.setItem("mvp_srs_progress_v1", JSON.stringify(p));
}

// Each word state: {box: 1..5, dueAt: timestamp, correctStreak: number, seen: number}
function nextInterval(box) {
  // very simple Leitner-like schedule
  switch (box) {
    case 1: return 0.5 * dayMs;     // 12h
    case 2: return 1 * dayMs;       // 1d
    case 3: return 3 * dayMs;       // 3d
    case 4: return 7 * dayMs;       // 1w
    case 5: return 21 * dayMs;      // 3w
    default: return 0.5 * dayMs;
  }
}

function initStateForWord(w) {
  return { box: 1, dueAt: now(), correctStreak: 0, seen: 0 };
}

function ensureAllWords(progress) {
  const copy = { ...progress };
  for (const w of DEMO_WORDS) {
    if (!copy[w.id]) copy[w.id] = initStateForWord(w);
  }
  return copy;
}

function optionsFor(word, all, n = 3) {
  const wrongs = shuffle(all.filter((x) => x.id !== word.id)).slice(0, n - 1);
  return shuffle([word, ...wrongs]).map((x) => ({ id: x.id, label: x.tr }));
}

function DueBadge({ dueAt }) {
  const overdue = dueAt <= now();
  return (
    <span className={`text-xs px-2 py-0.5 rounded-full ml-2 ${overdue ? "bg-red-100 text-red-700" : "bg-slate-100 text-slate-600"}`}>
      {overdue ? "повторить" : "позже"}
    </span>
  );
}

export default function App() {
  const [progress, setProgress] = useState(() => ensureAllWords(loadProgress()));
  const [feedIndex, setFeedIndex] = useState(0);
  const [selected, setSelected] = useState(null);
  const [reveal, setReveal] = useState(false);
  const [streak, setStreak] = useState(() => Number(localStorage.getItem("mvp_streak")) || 0);
  const [lastDay, setLastDay] = useState(() => localStorage.getItem("mvp_last_day") || "");

  // Streak logic (simple daily opener)
  useEffect(() => {
    const today = new Date().toISOString().slice(0, 10);
    if (lastDay !== today) {
      const newStreak = lastDay ? streak + 1 : 1;
      setStreak(newStreak);
      setLastDay(today);
      localStorage.setItem("mvp_streak", String(newStreak));
      localStorage.setItem("mvp_last_day", today);
    }
  }, []);

  useEffect(() => {
    saveProgress(progress);
  }, [progress]);

  const wordsSorted = useMemo(() => {
    // Sort by due first, then by fewest seen
    return [...DEMO_WORDS].sort((a, b) => {
      const pa = progress[a.id];
      const pb = progress[b.id];
      if (pa.dueAt !== pb.dueAt) return pa.dueAt - pb.dueAt;
      return pa.seen - pb.seen;
    });
  }, [progress]);

  const current = wordsSorted[feedIndex % wordsSorted.length];
  const p = progress[current.id];
  const opts = useMemo(() => optionsFor(current, DEMO_WORDS, 3), [current]);

  function answer(optId) {
    if (reveal) return;
    setSelected(optId);
    const isCorrect = optId === current.id;

    setProgress((prev) => {
      const prevState = prev[current.id];
      const box = Math.max(1, Math.min(5, prevState.box + (isCorrect ? 1 : -1)));
      const cs = Math.max(0, prevState.correctStreak + (isCorrect ? 1 : -1));
      const dueAt = now() + nextInterval(box);
      return {
        ...prev,
        [current.id]: {
          box,
          correctStreak: cs,
          seen: prevState.seen + 1,
          dueAt,
        },
      };
    });

    setReveal(true);
  }

  function nextCard() {
    setReveal(false);
    setSelected(null);
    setFeedIndex((i) => (i + 1) % wordsSorted.length);
  }

  function prevCard() {
    setReveal(false);
    setSelected(null);
    setFeedIndex((i) => (i - 1 + wordsSorted.length) % wordsSorted.length);
  }

  const correct = selected === current.id;

  return (
    <div className="min-h-screen bg-white text-slate-900 flex flex-col items-center p-4">
      {/* Header */}
      <div className="w-full max-w-md flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <span className="text-xl font-bold">MemFeed</span>
          <span className="text-xs text-slate-500">MVP</span>
        </div>
        <div className="text-sm text-slate-600">streak: <b>{streak}🔥</b></div>
      </div>

      {/* Progress bar (how many due) */}
      <DueSummary progress={progress} />

      {/* Card */}
      <div className="w-full max-w-md relative">
        <div className="rounded-2xl shadow-lg p-4 bg-gradient-to-b from-slate-50 to-white border border-slate-200">
          <div className="flex items-center justify-between mb-2">
            <div className="text-xs uppercase tracking-wide text-slate-500">#{feedIndex + 1} · {current.topic}
              <DueBadge dueAt={p.dueAt} />
            </div>
            <div className="text-xs text-slate-500">box {p.box}</div>
          </div>

          {/* "Meme" header */}
          <div className="rounded-xl overflow-hidden h-40 bg-slate-200 mb-3 flex items-center justify-center">
            <div className="text-center px-3">
              <div className="text-3xl font-extrabold mb-1">{current.en}</div>
              <div className="text-sm text-slate-600">{current.ipa}</div>
            </div>
          </div>

          {/* Example sentence */}
          <div className="text-sm text-slate-700 mb-2 italic">{current.example}</div>

          {/* Audio (TTS) */}
          <div className="flex items-center gap-2 mb-3">
            <button onClick={() => speak(current.en, "en-US")} className="px-3 py-1.5 rounded-lg border border-slate-300" title="Произнести слово по-английски">🔊 EN</button>
            <button onClick={() => speak(current.example, "en-US")} className="px-3 py-1.5 rounded-lg border border-slate-300" title="Произнести пример по-английски">🔊 ex</button>
            <button onClick={() => speak(current.tr, "ru-RU")} className="px-3 py-1.5 rounded-lg border border-slate-300" title="Произнести перевод по-русски">🔊 RU</button>
          </div>

          {/* Quiz */}
          <div className="grid grid-cols-1 gap-2">
            {opts.map((o) => {
              const isPick = selected === o.id;
              const isCorrect = reveal && o.id === current.id;
              const isWrongPick = reveal && isPick && !isCorrect;
              return (
                <button
                  key={o.id}
                  onClick={() => answer(o.id)}
                  className={[
                    "w-full text-left px-3 py-2 rounded-xl border transition",
                    isCorrect ? "bg-green-50 border-green-300" :
                    isWrongPick ? "bg-red-50 border-red-300" :
                    isPick ? "bg-slate-100 border-slate-300" :
                    "bg-white border-slate-200 hover:border-slate-300",
                  ].join(" ")}
                >
                  <div className="text-[15px]">{o.label}</div>
                </button>
              );
            })}
          </div>

          {/* Reveal + Next */}
          <div className="mt-3 flex items-center justify-between">
            <div className="text-sm text-slate-600">
              {reveal ? (correct ? "Верно!" : `Нужно: ${current.tr}`) : "Выбери перевод"}
            </div>
            <div className="flex gap-2">
              <button onClick={prevCard} className="px-3 py-1.5 rounded-lg border border-slate-300">←</button>
              <button onClick={nextCard} className="px-3 py-1.5 rounded-lg border border-slate-300">→</button>
            </div>
          </div>
        </div>

        {/* bottom helper */}
        <div className="text-center text-xs text-slate-500 mt-2">Свайпай карточки, сессии по 1–3 минуты</div>
      </div>

      {/* Footer actions */}
      <div className="w-full max-w-md mt-4 flex gap-2">
        <button
          onClick={() => {
            const cleared = ensureAllWords({});
            setProgress(cleared);
          }}
          className="flex-1 px-3 py-2 rounded-xl border border-slate-300"
        >Сбросить прогресс</button>
        <button
          onClick={() => {
            // mark all due now for quick drills
            setProgress((prev) => {
              const copy = { ...prev };
              Object.keys(copy).forEach((id) => (copy[id].dueAt = now()));
              return copy;
            });
          }}
          className="flex-1 px-3 py-2 rounded-xl border border-slate-300"
        >Сделать всё «должно»</button>
      </div>

      {/* Roadmap box */}
      <div className="w-full max-w-md mt-6 p-4 rounded-2xl border border-slate-200 bg-white">
        <div className="text-sm font-semibold mb-2">Что добавить дальше</div>
        <ul className="list-disc pl-5 text-sm text-slate-700 space-y-1">
          <li>Звук: озвучка слова и примера, проверка произношения (ASR позже)</li>
          <li>Категории (Travel, Work, IELTS, TikTok slang)</li>
          <li>UGC: свои слова/мем-шаблоны</li>
          <li>PWA: иконка на рабочий стол, офлайн-повторы</li>
          <li>Аккаунт и синхронизация (Supabase/Firebase)</li>
        </ul>
      </div>
    </div>
  );
}

function DueSummary({ progress }) {
  const entries = Object.entries(progress);
  const due = entries.filter(([, s]) => s.dueAt <= now()).length;
  const total = entries.length;
  const pct = total ? Math.round((due / total) * 100) : 0;
  return (
    <div className="w-full max-w-md mb-3">
      <div className="flex items-center justify-between text-xs text-slate-600 mb-1">
        <div>готово к повтору: <b>{due}</b> из {total}</div>
        <div>{pct}%</div>
      </div>
      <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
        <div className="h-2 bg-slate-800" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
