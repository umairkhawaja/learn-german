// ── Satzbau: rebuild the sentence from its scrambled words ────
// Sentences come from public/data/satzbau.json (scripts/build-exercises.mjs):
// the app's own German — English examples and short real sentences from the
// UD German PUD treebank. The original sentence is the only answer key.
//
// German allows some reordering (a time phrase can move to the front), so
// a different order is marked wrong but can be counted as right with one
// tap after comparing it to the original — the grade is written only when
// you move on, so that choice is yours.
import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { COLORS } from "../config/theme";
import { loadJson } from "../data/db";
import { keyOf, applyAnswer, isMastered, isResting } from "../engine/progress";
import { shuffle } from "../engine/quiz";
import { Button, Empty, Loading, Panel, RoundBar, SpeakBtn, Summary, useKeys } from "./ui";
import { ChipRow, weakFirst, ROUND } from "./drillKit";

const CAT_ID = "satzbau";

const TYPES = [
  { value: "hauptsatz", label: "Main clause", tags: ["hauptsatz"] },
  { value: "frage", label: "Question", tags: ["w-frage", "ja-nein-frage"] },
  { value: "nebensatz", label: "Subordinate clause", tags: ["nebensatz"] },
  { value: "relativsatz", label: "Relative clause", tags: ["relativsatz"] },
  { value: "satzklammer", label: "Verb bracket", tags: ["satzklammer"] },
];

// The rule a sentence type follows — shown after each answer.
const RULES = {
  hauptsatz: "Aussagesatz: das konjugierte Verb steht auf Position 2. Davor steht genau ein Satzglied — steht dort nicht das Subjekt (z. B. eine Zeitangabe), folgt das Subjekt direkt nach dem Verb.",
  "w-frage": "W-Frage: W-Wort auf Position 1, konjugiertes Verb auf Position 2, dann das Subjekt.",
  "ja-nein-frage": "Ja/Nein-Frage: das konjugierte Verb steht ganz vorn, das Subjekt direkt danach.",
  nebensatz: "Nebensatz (weil, dass, wenn, ob …): das konjugierte Verb steht am Ende. Steht der Nebensatz vorn, beginnt der Hauptsatz danach mit seinem Verb.",
  relativsatz: "Relativsatz: nach dem Komma das Relativpronomen (der, die, das …), das konjugierte Verb am Ende.",
  satzklammer: "Satzklammer: Hilfs- oder Modalverb auf Position 2, Partizip, Infinitiv oder abgetrennte Vorsilbe ganz am Ende.",
};

let saved = null;

export function SatzbauDrill({ progress, write, recordAnswer, levelFilter }) {
  const [data, setData] = useState(null);
  const [f, setF] = useState(saved || { src: ["app"], types: TYPES.map((t) => t.value) });
  const set = (patch) => setF((prev) => { const n = { ...prev, ...patch }; saved = n; return n; });
  const progressRef = useRef(progress);
  progressRef.current = progress;

  const [error, setError] = useState(null);
  const [open, setOpen] = useState(false);
  const load = useCallback(() => { setError(null); loadJson("satzbau").then(setData).catch((e) => setError(e.message)); }, []);
  useEffect(() => { load(); }, [load]);

  const pool = useMemo(() => {
    const tags = new Set(TYPES.filter((t) => f.types.includes(t.value)).flatMap((t) => t.tags));
    return (data?.items || []).filter((s) =>
      f.src.includes(s.src)
      && (s.src === "pud" || levelFilter === "All" || s.lvl === levelFilter)
      && s.tags.some((t) => tags.has(t))
      && !isMastered(progress[keyOf(CAT_ID, { w: s.de })])
    );
    // Mastery only changes the pool between rounds, not mid-round.
    /* eslint-disable-next-line */
  }, [data, f, levelFilter]);

  const [queue, setQueue] = useState([]);
  const [idx, setIdx] = useState(0);
  const [tiles, setTiles] = useState([]);   // [{ id, text }] in shuffled order
  const [placed, setPlaced] = useState([]); // tile ids in answer order
  const [checked, setChecked] = useState(null); // null | { ok }
  const [override, setOverride] = useState(false);
  const [results, setResults] = useState([]);
  const [done, setDone] = useState(false);

  const deal = useCallback((s) => {
    if (!s) return;
    const base = s.tok.map((text, id) => ({ id, text }));
    let order = shuffle(base);
    // Never hand out the answer already in order.
    for (let k = 0; k < 5 && order.every((t, i) => t.text === s.tok[i]); k++) order = shuffle(base);
    setTiles(order); setPlaced([]); setChecked(null); setOverride(false);
  }, []);

  const restart = useCallback(() => {
    // Sentences built correctly rest until their review is due, like words.
    const progOf = (s) => progressRef.current[keyOf(CAT_ID, { w: s.de })];
    const open = pool.filter((s) => !isMastered(progOf(s)) && !isResting(progOf(s)));
    const q = weakFirst(open.length ? open : pool, progOf).slice(0, ROUND);
    setQueue(q); setIdx(0); setResults([]); setDone(false);
    deal(q[0]);
  }, [pool, deal]);

  useEffect(() => { restart(); /* eslint-disable-next-line */ }, [pool]);

  const s = queue[idx];
  const answer = placed.map((id) => s?.tok[id]);

  const check = () => {
    if (!s || checked || placed.length !== s.tok.length) return;
    setChecked({ ok: answer.join(" ") === s.tok.join(" ") });
  };
  // Graded on moving on, so "my order is also correct" can still change it.
  const next = () => {
    if (!checked) return;
    const ok = checked.ok || override;
    write(CAT_ID, { w: s.de }, (prev) => applyAnswer(prev, ok));
    recordAnswer(1);
    setResults((r) => [...r, { s, ok }]);
    if (idx + 1 >= queue.length) { setDone(true); return; }
    setIdx(idx + 1);
    deal(queue[idx + 1]);
  };
  useKeys((e) => {
    if (done) { if (e.key === "Enter") { restart(); return true; } return false; }
    if (e.key === "Enter") { checked ? next() : check(); return true; }
    if (e.key === "Backspace" && !checked) { setPlaced((p) => p.slice(0, -1)); return true; }
    return false;
  });

  if (!data) return <Loading error={error} onRetry={load} />;

  const filters = (
    <>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <span className="note">{pool.length.toLocaleString()} sentences</span>
        <Button small aria-pressed={open} aria-expanded={open} onClick={() => setOpen(!open)}>Options</Button>
      </div>
      {open && (
        <Panel className="dm-reveal" style={{ marginTop: 10, paddingBottom: 4 }}>
          <ChipRow label="Sentences from" value={f.src} onChange={(v) => set({ src: v })}
            options={[{ value: "app", label: "The word bank" }, { value: "pud", label: "News and Wikipedia (B1+)" }]} />
          <ChipRow label="Sentence type" value={f.types} onChange={(v) => set({ types: v })} options={TYPES} />
        </Panel>
      )}
    </>
  );

  if (done) {
    const missed = results.filter((r) => !r.ok);
    return (
      <div>{filters}
        <div style={{ marginTop: 14 }}>
          <Summary score={results.length - missed.length} total={results.length}
            missed={missed.map(({ s: m }) => ({ key: m.de, main: m.de, sub: m.en, speak: m.de }))}>
            <Button kind="primary" block onClick={restart}>Next round</Button>
          </Summary>
        </div>
      </div>
    );
  }
  if (!s) return <div>{filters}<div style={{ marginTop: 14 }}><Empty title="No sentences for this choice">Choose another level or sentence type.</Empty></div></div>;

  const placedSet = new Set(placed);
  const full = placed.length === s.tok.length;
  const right = checked && (checked.ok || override);

  return (
    <div>
      {filters}
      <RoundBar done={idx} total={queue.length} />
      <div className="card">
        <div className="note">Build this sentence in German</div>
        <p style={{ fontSize: 19, fontWeight: 600, margin: "6px 0 0", lineHeight: 1.4, color: COLORS.txtStrong }}>{s.en}</p>
        <div role="group" aria-label="Your sentence" style={{
          marginTop: 16, minHeight: 62, padding: 8, borderRadius: 12, background: COLORS.surfaceDeep, display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center",
          border: `1.5px solid ${checked ? (right ? COLORS.success : COLORS.danger) : COLORS.borderSoft}`,
        }}>
          {!placed.length && <span className="note" style={{ padding: "0 6px" }}>Tap the words in order</span>}
          {placed.map((id, i) => (
            <Tile key={id} disabled={!!checked} onClick={() => setPlaced((p) => p.filter((x) => x !== id))}
              tone={!checked ? null : checked.ok || s.tok[id] === s.tok[i] ? "good" : "bad"}>{s.tok[id]}</Tile>
          ))}
          {full && <span style={{ fontSize: 18, fontWeight: 700 }}>{s.end}</span>}
        </div>
        {!checked && (
          <div style={{ marginTop: 12, display: "flex", flexWrap: "wrap", gap: 6, minHeight: 44 }}>
            {tiles.filter((t) => !placedSet.has(t.id)).map((t) => <Tile key={t.id} onClick={() => setPlaced((p) => [...p, t.id])}>{t.text}</Tile>)}
          </div>
        )}
        {checked && (
          <div className="dm-reveal card-back" role="status" aria-live="polite">
            <div style={{ fontWeight: 700, color: right ? COLORS.successText : COLORS.dangerText }}>
              {checked.ok ? "Right" : override ? "Counted as right" : "The original has another order"}
            </div>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginTop: 6 }}>
              <span lang="de" style={{ fontSize: 17, color: COLORS.txtStrong, fontWeight: 600, lineHeight: 1.45 }}>{s.de}</span>
              <SpeakBtn text={s.de} />
            </div>
            {s.tags.filter((t) => RULES[t]).map((t) => <div key={t} className="note" style={{ marginTop: 8 }}>{RULES[t]}</div>)}
            {!checked.ok && <Button small style={{ marginTop: 12 }} onClick={() => setOverride(!override)}>{override ? "Count it as wrong after all" : "My order is also correct"}</Button>}
          </div>
        )}
      </div>
      <div className="grade">
        {checked ? <Button kind="primary" onClick={next}>{idx + 1 >= queue.length ? "Finish round" : "Continue"}</Button> : <>
          <Button onClick={() => setPlaced([])} disabled={!placed.length} style={{ flex: "0 0 auto" }}>Clear</Button>
          <Button kind="primary" onClick={check} disabled={!full}>Check</Button>
        </>}
      </div>
      {f.src.includes("pud") && <p className="note" style={{ marginTop: 14, fontSize: 12 }}>News and Wikipedia sentences: Universal Dependencies German PUD treebank, CC BY-SA 3.0.</p>}
    </div>
  );
}

function Tile({ children, onClick, tone, disabled }) {
  const look = { good: [COLORS.successBg, COLORS.success, COLORS.successText], bad: [COLORS.dangerBg, COLORS.danger, COLORS.dangerText] }[tone]
    || [COLORS.surfaceAlt, COLORS.borderSoft, COLORS.txtStrong];
  return (
    <button type="button" lang="de" onClick={onClick} disabled={disabled} className="de"
      style={{ background: look[0], border: `1.5px solid ${look[1]}`, color: look[2], borderRadius: 9, padding: "6px 12px", minHeight: 44, fontSize: 18, cursor: disabled ? "default" : "pointer" }}>
      {children}
    </button>
  );
}
