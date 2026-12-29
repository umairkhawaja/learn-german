// ── Cards: the default practice mode ──────────────────────────
// A flashcard deck drawn across nouns, verbs, adjectives and grammar at once
// (engine/quiz.pickMixedDeck): due words first, then new ones with the
// essential words ahead, so a deck spans the level instead of walking one data
// file from the top. Cards write into the shared progress map under each
// word's own category id, so practice here counts in Quiz, Words and Progress.
//
// A card marked "Again" comes back later in the same deck until it is known
// once; the score counts first tries only. The deck in play is saved, so
// leaving for another tab and coming back resumes on the same card.
import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { lvlOf } from "../config/levels";
import { CATEGORIES } from "../config/categories";
import { keyOf, applyAnswer, isDue, toggleSkip } from "../engine/progress";
import { pickMixedDeck, mixedPool, MIXED_DECK_SIZE, MIXED_CATEGORY_IDS } from "../engine/quiz";
import { storage } from "../storage";
import { Button, Segmented, Panel, RoundBar, Summary, Empty, LevelTag, Headword, useKeys } from "./ui";
import { Flashcard } from "./Flashcard";
import { isPluralOnly } from "../engine/nounForms";

const DECK_SIZES = [20, 40, 60];
const PREFS_KEY = "dm-mixed-prefs-v1";
const SESSION_KEY = "dm-mixed-session-v1";
const MODES = [
  { value: "mix", label: "Review and new" },
  { value: "due", label: "Due only" },
  { value: "refresh", label: "Refresh mastered", title: "Mastered words you have not seen for a while" },
];

// ── Deck session persistence ──────────────────────────────────
// Switching tabs unmounts this view, so without this the deck would be
// rebuilt from card 1 every time you looked at Stats or the Spickzettel
// and came back. The live session is mirrored into a module-level cache
// (instant restore on a tab switch) and into storage (restore after a
// reload or an app restart), keyed by the scope it was drawn for — a
// different level, deck size or category set is a different deck, so
// changing any of those still deals a fresh one.
let sessionCache = null;

const scopeOf = (levelFilter, size, catIds, mode) =>
  `${levelFilter}|${size}|${mode}|${[...catIds].sort().join(",")}`;

// Sessions store { catId, w } refs, not the item objects themselves —
// the objects come back from the freshly fetched db on the next load.
const packEntry = ({ item, cat, again }) => ({ c: cat.id, w: item.w, ...(again ? { again } : {}) });

function snapshot(scope, deck, idx, revealed, results, done) {
  return {
    scope,
    idx, revealed, done,
    deck: deck.map(packEntry),
    results: results.map((r) => ({ ...packEntry(r), ok: r.ok })),
  };
}

// Turn a stored session back into live { item, cat } entries. Returns
// null if anything no longer resolves (the data file changed under it),
// in which case the caller just deals a new deck.
function rehydrate(saved, db) {
  if (!saved || !Array.isArray(saved.deck) || saved.deck.length === 0) return null;
  const index = new Map();
  for (const cat of CATEGORIES) {
    const byWord = new Map((db[cat.key] || []).map((it) => [it.w, it]));
    index.set(cat.id, { cat, byWord });
  }
  const unpack = (ref) => {
    const bucket = index.get(ref.c);
    const item = bucket && bucket.byWord.get(ref.w);
    return item ? { item, cat: bucket.cat, again: ref.again } : null;
  };
  const deck = saved.deck.map(unpack);
  if (deck.some((e) => !e)) return null;
  const results = (saved.results || [])
    .map((r) => { const e = unpack(r); return e && { ...e, ok: !!r.ok }; })
    .filter(Boolean);
  return {
    deck,
    results,
    idx: Math.min(Math.max(saved.idx | 0, 0), deck.length - 1),
    revealed: !!saved.revealed,
    done: !!saved.done,
  };
}

export function CardsView({ db, progress, write, levelFilter, recordAnswer }) {
  const [catIds, setCatIds] = useState(MIXED_CATEGORY_IDS);
  const [size, setSize] = useState(MIXED_DECK_SIZE);
  const [flipped, setFlipped] = useState(false); // true → English side first
  const [mode, setMode] = useState("mix");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [prefsLoaded, setPrefsLoaded] = useState(false);

  const [deck, setDeck] = useState([]);          // [{ item, cat, again? }]
  const [idx, setIdx] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [results, setResults] = useState([]);    // first tries: [{ item, cat, ok }]
  const [done, setDone] = useState(false);

  const progressRef = useRef(progress);
  progressRef.current = progress;
  // The session waiting to be restored, read once during boot and consumed by
  // the deck effect.
  const pendingSession = useRef(null);
  // Size of the deck last applied. The persist effect runs in the same commit
  // as the one that applies a deck, when `deck` still holds the old value; this
  // tells "really empty" from "mid-restore".
  const appliedLen = useRef(-1);

  useEffect(() => {
    let alive = true;
    const parse = (r) => { try { return r && r.value ? JSON.parse(r.value) : null; } catch { return null; } };
    const readPrefs = storage.get(PREFS_KEY).then((r) => {
      const p = parse(r);
      if (!alive || !p) return;
      const ids = (p.catIds || []).filter((id) => CATEGORIES.some((c) => c.id === id));
      if (ids.length) setCatIds(ids);
      if (DECK_SIZES.includes(p.size)) setSize(p.size);
      if (typeof p.flipped === "boolean") setFlipped(p.flipped);
      if (MODES.some((m) => m.value === p.mode)) setMode(p.mode);
    }).catch(() => { });
    const readSession = sessionCache
      ? Promise.resolve(sessionCache)
      : storage.get(SESSION_KEY).then(parse).catch(() => null);
    Promise.all([readPrefs, readSession]).then(([, saved]) => {
      if (!alive) return;
      pendingSession.current = saved;
      setPrefsLoaded(true);
    });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (!prefsLoaded) return;
    storage.set(PREFS_KEY, JSON.stringify({ catIds, size, flipped, mode })).catch(() => { });
  }, [prefsLoaded, catIds, size, flipped, mode]);

  const pool = useMemo(
    () => mixedPool(db, CATEGORIES, progress, levelFilter, catIds, mode === "refresh"),
    [db, progress, levelFilter, catIds, mode]
  );
  const dueCount = useMemo(
    () => pool.filter(({ item, cat }) => isDue(progress[keyOf(cat.id, item)])).length,
    [pool, progress]
  );

  const scope = scopeOf(levelFilter, size, catIds, mode);

  const newDeck = useCallback(() => {
    const next = pickMixedDeck(db, CATEGORIES, progressRef.current, levelFilter,
      { size, catIds, dueOnly: mode === "due", refresh: mode === "refresh" });
    appliedLen.current = next.length;
    setDeck(next);
    setIdx(0); setRevealed(false); setResults([]); setDone(false);
  }, [db, levelFilter, size, catIds, mode]);

  // Restore the deck you were on, or deal one. A new level, size, mode or set
  // of word types always means a fresh deck.
  useEffect(() => {
    if (!prefsLoaded) return;
    const saved = pendingSession.current;
    pendingSession.current = null;
    const live = saved && saved.scope === scope ? rehydrate(saved, db) : null;
    if (!live) { newDeck(); return; }
    appliedLen.current = live.deck.length;
    setDeck(live.deck); setIdx(live.idx); setRevealed(live.revealed);
    setResults(live.results); setDone(live.done);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefsLoaded, scope, db]);

  useEffect(() => {
    if (!prefsLoaded) return;
    if (deck.length === 0) {
      if (appliedLen.current === 0) { sessionCache = null; storage.delete(SESSION_KEY).catch(() => { }); }
      return;
    }
    sessionCache = snapshot(scope, deck, idx, revealed, results, done);
    storage.set(SESSION_KEY, JSON.stringify(sessionCache)).catch(() => { });
  }, [prefsLoaded, scope, deck, idx, revealed, results, done]);

  const advance = (length) => {
    if (idx + 1 >= length) setDone(true);
    else { setIdx(idx + 1); setRevealed(false); }
  };

  const grade = (ok) => {
    const entry = deck[idx];
    if (!entry || !revealed) return;
    write(entry.cat.id, entry.item, (prev) => applyAnswer(prev, ok));
    recordAnswer(1);
    if (!entry.again) setResults((r) => [...r, { item: entry.item, cat: entry.cat, ok }]);
    // Seen again after a few other cards, at most three times in one deck.
    const again = (entry.again || 0) + 1;
    let next = deck;
    if (!ok && again <= 3) {
      next = [...deck];
      next.splice(Math.min(idx + 6, next.length), 0, { item: entry.item, cat: entry.cat, again });
      setDeck(next);
    }
    advance(next.length);
  };

  useKeys((e) => {
    if (done) { if (e.key === "Enter") { newDeck(); return true; } return false; }
    if (!deck.length) return false;
    if (!revealed) { if (e.key === " " || e.key === "Enter") { setRevealed(true); return true; } return false; }
    if (e.key === "1" || e.key === "2") { grade(e.key === "2"); return true; }
    return false;
  });

  const toggleCat = (id) => setCatIds((prev) => {
    const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
    return next.length ? next : prev; // a deck needs at least one source
  });

  const controls = (
    <>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <span className="note">
          {mode === "refresh"
            ? `${pool.length.toLocaleString()} mastered words ready to refresh`
            : `${dueCount.toLocaleString()} due for review, ${pool.length.toLocaleString()} still to master`}
        </span>
        <Button small aria-expanded={settingsOpen} aria-pressed={settingsOpen} onClick={() => setSettingsOpen(!settingsOpen)}>Deck options</Button>
      </div>
      {settingsOpen && (
        <Panel className="stack dm-reveal" style={{ marginTop: 10 }}>
          <Field label="What to practise"><Segmented soft scroll options={MODES} value={mode} onChange={setMode} label="What to practise" /></Field>
          <Field label="Word types">
            <div className="row">
              {CATEGORIES.map((c) => (
                <button key={c.id} type="button" className="chip" aria-pressed={catIds.includes(c.id)} onClick={() => toggleCat(c.id)}>{c.label}</button>
              ))}
            </div>
          </Field>
          <Field label="Side shown first">
            <Segmented soft label="Side shown first" value={flipped} onChange={setFlipped}
              options={[{ value: false, label: "German" }, { value: true, label: "English" }]} />
          </Field>
          <Field label="Cards per deck">
            <Segmented soft label="Cards per deck" value={size} onChange={setSize} options={DECK_SIZES.map((n) => ({ value: n, label: n }))} />
          </Field>
          <Button small onClick={() => { newDeck(); setSettingsOpen(false); }}>Deal a new deck</Button>
        </Panel>
      )}
    </>
  );

  if (deck.length === 0) {
    if (!prefsLoaded) return null;
    return (
      <div>{controls}
        <div style={{ marginTop: 14 }}>
          {mode === "mix"
            ? <Empty title="Everything here is mastered">Choose another level, or add a word type under Deck options.</Empty>
            : <Empty title={mode === "due" ? "No reviews due" : "Nothing to refresh yet"}
                action={<Button kind="primary" onClick={() => setMode("mix")}>Learn new words</Button>}>
                {mode === "due" ? "Your next reviews arrive when their waiting time is up." : "Mastered words come up here about two weeks after you last saw them."}
              </Empty>}
        </div>
      </div>
    );
  }

  if (done) {
    return (
      <div>{controls}
        <div style={{ marginTop: 14 }}>
          <Summary score={results.filter((r) => r.ok).length} total={results.length}
            missed={results.filter((r) => !r.ok).map(({ item, cat }) => ({ key: cat.id + item.w, main: item.w, sub: item.e, speak: cat.german(item) }))}>
            <Button kind="primary" block onClick={newDeck}>Next deck</Button>
          </Summary>
        </div>
      </div>
    );
  }

  const { item, cat } = deck[idx];
  const word = cat.id === "nouns" ? <Headword text={item.w} pluralOnly={isPluralOnly(item)} /> : item.w;
  return (
    <div>
      {controls}
      <RoundBar done={idx} total={deck.length} />
      <Flashcard item={item} word={word} german={cat.german(item)} flipped={flipped} revealed={revealed}
        isNoun={cat.id === "nouns"} progress={progress[keyOf(cat.id, item)]}
        meta={<><span className="note">{cat.label}</span><LevelTag>{lvlOf(item)}</LevelTag></>}
        onReveal={() => setRevealed(true)} onGrade={grade}
        onMaster={() => { write(cat.id, item, toggleSkip); advance(deck.length); }}>
        {cat.detail(item)}
      </Flashcard>
    </div>
  );
}

const Field = ({ label, children }) => (
  <div><div className="note" style={{ marginBottom: 6 }}>{label}</div>{children}</div>
);
