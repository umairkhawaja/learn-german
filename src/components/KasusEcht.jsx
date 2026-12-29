// ── Echte Sätze: which case is the highlighted phrase? ────────
// Real sentences from the Universal Dependencies German PUD treebank.
// The answer key is the treebank's own case annotation, kept only where it
// agrees with the article's form in the declension tables — see
// scripts/build-exercises.mjs, which writes public/data/kasus-echt.json.
import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { COLORS } from "../config/theme";
import { loadJson } from "../data/db";
import { keyOf, applyAnswer } from "../engine/progress";
import { CASES, CASE_LABEL } from "../engine/kasus";
import { Button, Empty, Feedback, Loading, Option, RoundBar, SpeakBtn, Summary, optionState, useKeys } from "./ui";
import { ChipRow, weakFirst, ROUND } from "./drillKit";

const CAT_ID = "kasusecht";

let savedCases = null;

export function KasusEcht({ progress, write, recordAnswer }) {
  const [data, setData] = useState(null);
  const [cases, setCasesState] = useState(savedCases || [...CASES]);
  const setCases = (v) => { savedCases = v; setCasesState(v); };
  const progressRef = useRef(progress);
  progressRef.current = progress;

  const [error, setError] = useState(null);
  const load = useCallback(() => { setError(null); loadJson("kasus-echt").then(setData).catch((e) => setError(e.message)); }, []);
  useEffect(() => { load(); }, [load]);

  const pool = useMemo(() => (data?.items || []).filter((q) => cases.includes(q.case)), [data, cases]);

  const [queue, setQueue] = useState([]);
  const [idx, setIdx] = useState(0);
  const [chosen, setChosen] = useState(null);
  const [results, setResults] = useState([]);
  const [done, setDone] = useState(false);

  const restart = useCallback(() => {
    setQueue(weakFirst(pool, (q) => progressRef.current[keyOf(CAT_ID, { w: q.id })]).slice(0, ROUND));
    setIdx(0); setChosen(null); setResults([]); setDone(false);
  }, [pool]);

  useEffect(() => { restart(); /* eslint-disable-next-line */ }, [pool]);

  const q = queue[idx];

  const grade = (c) => {
    if (!q || chosen !== null) return;
    const ok = c === q.case;
    setChosen(c);
    setResults((r) => [...r, { q, ok }]);
    write(CAT_ID, { w: q.id }, (prev) => applyAnswer(prev, ok));
    recordAnswer(1);
  };
  const next = () => {
    if (chosen === null) return;
    if (idx + 1 >= queue.length) { setDone(true); return; }
    setIdx(idx + 1); setChosen(null);
  };
  useKeys((e) => {
    if (done) { if (e.key === "Enter") { restart(); return true; } return false; }
    if (chosen !== null) { if (["Enter", " ", "ArrowRight"].includes(e.key)) { next(); return true; } return false; }
    const n = parseInt(e.key, 10);
    if (n >= 1 && n <= 4) { grade(CASES[n - 1]); return true; }
    return false;
  });

  if (!data) return <Loading error={error} onRetry={load} />;

  const filters = <ChipRow label="Cases to ask about" value={cases} onChange={setCases} options={CASES.map((c) => ({ value: c, label: CASE_LABEL[c] }))} />;
  const credit = (
    <p className="note" style={{ marginTop: 18, fontSize: 12 }}>
      Real news and Wikipedia sentences, about B1 to C1. Sentences and case annotation: Universal Dependencies German PUD treebank, CC BY-SA 3.0.
    </p>
  );
  if (done) {
    const missed = results.filter((r) => !r.ok);
    return (
      <div>{filters}
        <Summary score={results.length - missed.length} total={results.length}
          missed={missed.map(({ q: m }) => ({ key: m.id, main: m.phrase, sub: `${CASE_LABEL[m.case]}. ${m.why}` }))}>
          <Button kind="primary" block onClick={restart}>Next round</Button>
        </Summary>
      </div>
    );
  }
  if (!q) return <div>{filters}<Empty title="No sentences for this choice">Add another case above.</Empty></div>;

  const [a, b] = q.span;
  // Punctuation glued to the phrase's last word stays outside the mark.
  const [, marked, trail] = q.tok.slice(a, b).join(" ").match(/^(.*?)([,.;:?!]*)$/);
  const before = q.tok.slice(0, a).join(" ");
  const after = q.tok.slice(b).join(" ");
  const answered = chosen !== null;

  return (
    <div>
      {filters}
      <RoundBar done={idx} total={queue.length} />
      <div className="card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
          <span className="note">Which case is the marked phrase in?</span>
          <SpeakBtn text={q.tok.join(" ")} />
        </div>
        <p lang="de" style={{ fontSize: 19, lineHeight: 1.6, margin: "8px 0 0" }}>
          {before}{before && " "}
          <mark style={{ background: "none", color: COLORS.accent, fontWeight: 700, borderBottom: `2px solid ${COLORS.accent}` }}>{marked}</mark>
          {trail}{after && " "}{after}
        </p>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 12 }}>
        {CASES.map((c, i) => <Option key={c} index={i} state={optionState(chosen, c, q.case)} onClick={() => grade(c)}>{CASE_LABEL[c]}</Option>)}
      </div>
      {answered && (
        <Feedback>
          <div style={{ fontWeight: 700, color: chosen === q.case ? COLORS.successText : COLORS.dangerText }}>
            {chosen === q.case ? "Right" : "Not quite"}: {CASE_LABEL[q.case]}
          </div>
          <div className="note" style={{ marginTop: 6 }}>{q.why}</div>
          <div className="note" style={{ marginTop: 8 }}>{q.en}</div>
        </Feedback>
      )}
      {answered && <div className="grade"><Button kind="primary" onClick={next}>{idx + 1 >= queue.length ? "Finish round" : "Continue"}</Button></div>}
      {credit}
    </div>
  );
}
