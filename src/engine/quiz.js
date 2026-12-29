// ── Quiz engine: question building + session selection ────────
import { keyOf, isMastered, isStarted, isDue, isResting, needsRefresh } from "./progress";
import { lvlOf } from "../config/levels";

export const SESSION_LEN = 10;

// True when a data field is usable as a quiz answer. Entries use "" or "–"
// for forms that don't exist (countries have no article/plural, some
// adjectives have no comparative/opposite) — a mode must skip those items
// or it builds questions whose correct answer isn't among the options.
export function hasField(v) {
  return v != null && !["", "–", "—", "-"].includes(String(v).trim());
}

export function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// `skip(it)` drops a candidate that would also be a right answer: in EN → DE
// "cup" is both die Tasse and der Becher, and offering one as the wrong
// answer to the other marks a correct choice as a mistake. `given` are
// wrong options already built from the word itself (engine/formDistractors);
// the pool only tops them up to n.
export function distractors(pool, correct, accessor, n = 3, skip = null, given = []) {
  const get = typeof accessor === "function" ? accessor : (x) => x[accessor];
  const seen = new Set([correct, ...given]);
  const out = [...given].slice(0, n);
  if (out.length >= n) return out;
  for (const it of shuffle(pool)) {
    if (skip && skip(it)) continue;
    const v = get(it);
    if (v && !seen.has(v) && hasField(v)) {
      seen.add(v);
      out.push(v);
      if (out.length >= n) break;
    }
  }
  return out;
}

// Two entries mean the same thing when they share an English gloss, ignoring
// case, notes in brackets and a leading "to ". Whole-string equality missed
// "to decide" against "to decide / resolve", so a right answer could be
// offered as a wrong one.
const glosses = (it) => String(it?.e || "").toLowerCase().replace(/\([^)]*\)/g, " ")
  .split(/[/,;]/).map((g) => g.replace(/^\s*to\s+/, "").replace(/\s+/g, " ").trim()).filter(Boolean);
export const sameMeaning = (a) => {
  const mine = new Set(glosses(a));
  return (b) => b !== a && glosses(b).some((g) => mine.has(g));
};

// `promptLang` marks which language the prompt itself is in. The card sets
// lang= from it, so a screen reader and the browser's own text handling do not
// read an English prompt with German pronunciation in the EN → DE modes.
export function mcq(prompt, sub, answer, options, promptLang = "de") {
  return {
    prompt,
    sub,
    answer,
    promptLang,
    options: shuffle([...new Set([answer, ...options])]).filter(Boolean),
  };
}

// ── Typed answers ─────────────────────────────────────────────
// ae/oe/ue/ss are accepted for ä/ö/ü/ß, and capitals are not graded.
const fold = (t) => String(t).toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue")
  .replace(/ß/g, "ss").replace(/[.!?…,]/g, "").replace(/\s+/g, " ").trim();
function editDistance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++)
      next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}
const ARTICLE = /^(der|die|das)\s+/;
// → { ok, hint }. `accept` holds every German word with the same meaning.
export function checkTyped(given, answer, accept = [answer]) {
  const g = fold(given);
  if (!g) return { ok: false, hint: null };
  if (accept.some((a) => fold(a) === g)) return { ok: true, hint: null };
  const target = fold(answer);
  if (ARTICLE.test(target) && g.replace(ARTICLE, "") === target.replace(ARTICLE, ""))
    return { ok: false, hint: `Right word, but the article is “${answer.split(" ")[0]}”.` };
  if (target.length > 4 && editDistance(g, target) === 1)
    return { ok: false, hint: "One letter off. Check the spelling." };
  return { ok: false, hint: null };
}

// ── The working batch ─────────────────────────────────────────
// `pool` already excludes mastered items. Words due for review come first,
// then new ones fill the batch. Words answered correctly are resting until
// their interval has passed and do not hold a place, so new words arrive at
// the pace reviews leave room for. When everything started is resting and
// nothing new is left, the batch is the resting words, soonest first.
export const CHUNK_SIZE = 10;

// How much a word is worth learning now. `fr` is how often Germans use it
// (Zipf scale: one point is ten times as often; scripts/add-frequency.py).
// Required exam words, course words and earlier levels get a head start, so
// two equally common words come in the order the course needs them.
const LEVEL_BONUS = { A1: 0.9, A2: 0.6, B1: 0.3 };
export const usefulness = (it) => (it.fr || 0) + (it.core ? 0.6 : 0) + (it.dnl ? 0.4 : 0) + (LEVEL_BONUS[lvlOf(it)] || 0);
export const mostUsefulFirst = (items, get = (x) => x) => items.map((x, i) => [usefulness(get(x)), i, x])
  .sort((a, b) => b[0] - a[0] || a[1] - b[1]).map((x) => x[2]);

export function splitPool(pool, progress, catId, now = Date.now()) {
  const due = [], fresh = [], resting = [];
  for (const it of pool) {
    const p = progress[keyOf(catId, it)];
    (!isStarted(p) ? fresh : isResting(p, now) ? resting : due).push(it);
  }
  return { due: mostUsefulFirst(due), fresh: mostUsefulFirst(fresh), resting };
}

export function pickChunk(pool, progress, catId, chunkSize = CHUNK_SIZE, now = Date.now()) {
  const { due, fresh, resting } = splitPool(pool, progress, catId, now);
  const batch = [...due, ...fresh].slice(0, chunkSize);
  if (batch.length) return batch;
  const dueAt = (it) => progress[keyOf(catId, it)]?.due || 0;
  return resting.sort((a, b) => dueAt(a) - dueAt(b)).slice(0, chunkSize);
}

// A word you have met and keep getting wrong.
export const isWeak = (p) => !!p && p.total >= 2 && p.correct / p.total < 0.7 && !isMastered(p);

// ── Single-category session, scoped to the working batch ───────
export function pickSession(pool, progress, catId, focusWeak) {
  const weak = focusWeak ? pool.filter((it) => isWeak(progress[keyOf(catId, it)])) : [];
  const candidates = weak.length ? mostUsefulFirst(weak).slice(0, SESSION_LEN * 2) : pickChunk(pool, progress, catId);
  return weightedSample(candidates.map((it) => {
    const p = progress[keyOf(catId, it)];
    return { it, w: 6 - (p?.mastery || 0) + (p?.total ? 0 : 3) };
  }), SESSION_LEN);
}

// Started-but-not-mastered words across every category at this level, and how
// many of them are due today.
export function reviewCounts(db, categories, progress, levelFilter, now = Date.now()) {
  let backlog = 0, due = 0;
  for (const cat of categories) {
    for (const it of db[cat.key] || []) {
      if (levelFilter !== "All" && lvlOf(it) !== levelFilter) continue;
      const p = progress[keyOf(cat.id, it)];
      if (!isStarted(p) || isMastered(p)) continue;
      backlog++;
      if (isDue(p, now)) due++;
    }
  }
  return { backlog, due };
}

// Weighted sampling without replacement (shared by both pickers).
function weightedSample(weighted, count) {
  const out = [];
  const used = new Set();
  const n = Math.min(count, weighted.length);
  let guard = 0;
  while (out.length < n && guard < 4000) {
    guard++;
    const total = weighted.reduce((s, x, i) => (used.has(i) ? s : s + x.w), 0);
    if (total <= 0) break;
    let r = Math.random() * total;
    for (let i = 0; i < weighted.length; i++) {
      if (used.has(i)) continue;
      r -= weighted[i].w;
      if (r <= 0) {
        used.add(i);
        out.push(weighted[i].it);
        break;
      }
    }
  }
  return out;
}

// ── Mixed deck: one level-wide, category-balanced flashcard deck ──
// The chunked pickers above walk the data file in order, so a session
// scoped to a single category always starts at the top of that file —
// with 2 200+ nouns against ~150 grammar entries, practice collapses
// onto the first page of nouns and never reaches the rest of the level.
//
// pickMixedDeck fixes both halves of that bias:
//   • it draws from every selected category at once, in a *weighted*
//     round-robin (MIXED_CATEGORY_WEIGHTS), so each word type is
//     represented however lopsided the data is — with nouns and verbs
//     carrying the deck and grammar-type details only sprinkled in;
//   • within a category it goes through the *whole* level pool by review
//     state and then by usefulness, never by position in the file.
// The result is a fixed-size deck — default 40 — of the words worth most
// at the chosen level (or at every level, when "All" is active).
export const MIXED_DECK_SIZE = 40;

// The four word types the mixed deck ships with. Phrases and Other can
// be switched on in the view; these are the defaults.
export const MIXED_CATEGORY_IDS = ["nouns", "verbs", "adj", "gram"];

// How many cards a category contributes per round-robin pass. Nouns and
// verbs carry the language — they are what you actually need to speak —
// so they get the largest share; adjectives sit in the middle; grammar,
// phrases and "other" are the smaller details and only need a sprinkle.
// A default deck of 40 across the four default categories lands at
// roughly 13 nouns / 13 verbs / 9 adjectives / 5 grammar.
export const MIXED_CATEGORY_WEIGHTS = {
  nouns: 3, verbs: 3, adj: 2, gram: 1, phrases: 1, other: 1,
};

export const mixedWeightOf = (catId) => MIXED_CATEGORY_WEIGHTS[catId] || 1;

// Draw order: due for review, then new words, then words that are still
// resting (answering those early earns nothing). Inside each tier the most
// useful words come first, so a deck always holds the words worth most.
function drawTier(p, now) {
  if (isDue(p, now)) return 0;
  return isStarted(p) ? 2 : 1;
}

// Everything practisable right now: unmastered, in the chosen level and
// in one of the chosen categories. Returned as { item, cat } entries.
export function mixedPool(db, categories, progress, levelFilter, catIds = MIXED_CATEGORY_IDS, refresh = false) {
  const out = [];
  for (const cat of categories) {
    if (!catIds.includes(cat.id)) continue;
    for (const it of db[cat.key] || []) {
      if (levelFilter !== "All" && lvlOf(it) !== levelFilter) continue;
      const p = progress[keyOf(cat.id, it)];
      if (refresh ? !needsRefresh(p) : isMastered(p)) continue;
      out.push({ item: it, cat });
    }
  }
  return out;
}

// `dueOnly` restricts the deck to words whose review is actually due — the
// deck a spaced-repetition app should offer first thing in the morning. Without
// it, due words are only *preferred* (tier 0 below) and get diluted by new
// ones, so a review you owe can sit unseen behind forty fresh words.
export function pickMixedDeck(
  db, categories, progress, levelFilter,
  { size = MIXED_DECK_SIZE, catIds = MIXED_CATEGORY_IDS, dueOnly = false, refresh = false } = {}
) {
  const now = Date.now();

  // One priority queue per category (see drawTier), each tier in order
  // of usefulness rather than file order; the finished deck is shuffled. `refresh`
  // deals mastered words whose long interval has passed instead.
  const queues = [];
  for (const cat of categories) {
    if (!catIds.includes(cat.id)) continue;
    const tiers = [[], [], []];
    for (const it of db[cat.key] || []) {
      if (levelFilter !== "All" && lvlOf(it) !== levelFilter) continue;
      const p = progress[keyOf(cat.id, it)];
      if (refresh ? !needsRefresh(p, now) : isMastered(p)) continue;
      const tier = drawTier(p, now);
      if (dueOnly && tier !== 0) continue;
      tiers[tier].push({ item: it, cat });
    }
    const items = tiers.flatMap((t) => mostUsefulFirst(t, (x) => x.item));
    if (items.length) queues.push({ items, weight: mixedWeightOf(cat.id), cursor: 0 });
  }
  if (queues.length === 0) return [];

  // Weighted round-robin: each pass takes `weight` cards from every
  // category before any category gets its next turn, so the deck lands
  // on the MIXED_CATEGORY_WEIGHTS ratio. Categories that run dry simply
  // drop out — a small category never caps the deck, it just stops
  // contributing, and the rest take up its slack.
  const deck = [];
  let took = true;
  while (deck.length < size && took) {
    took = false;
    for (const q of queues) {
      for (let k = 0; k < q.weight && q.cursor < q.items.length && deck.length < size; k++) {
        deck.push(q.items[q.cursor++]);
        took = true;
      }
      if (deck.length >= size) break;
    }
  }
  return shuffle(deck);
}
