// ── QuizRunner: one round of questions in any mode ────────────
// Takes a queue of { item, cat, question } and owns answering, the keyboard,
// the write-back and the summary. A question is multiple choice by default;
// `kind: "listen"` hides the word and plays it, `kind: "type"` asks for it to
// be typed. A missed word is asked once more at the end of the round; the
// score counts first tries.
import { useState, useEffect, useRef } from "react";
import { COLORS } from "../config/theme";
import { keyOf, applyAnswer, toggleSkip } from "../engine/progress";
import { checkTyped } from "../engine/quiz";
import { speak } from "../speak";
import { Button, Empty, ExampleLine, Feedback, Icon, Option, RoundBar, SpeakBtn, Stars, Summary, genderStripe, optionState, useKeys } from "./ui";
import { isPluralOnly } from "../engine/nounForms";

export function QuizRunner({ queue: initial, progress, write, controls, empty, onRestart, onPractise, recordAnswer }) {
  const [queue, setQueue] = useState(initial);
  const [idx, setIdx] = useState(0);
  const [chosen, setChosen] = useState(null);
  const [verdict, setVerdict] = useState(null); // { ok, hint }
  const [typed, setTyped] = useState("");
  const [streak, setStreak] = useState(0);
  const [results, setResults] = useState([]);
  const [done, setDone] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    setQueue(initial); setIdx(0); setChosen(null); setVerdict(null); setTyped(""); setStreak(0); setResults([]); setDone(false);
  }, [initial]);

  const entry = queue[idx];
  const q = entry?.question;

  useEffect(() => { if (q?.kind === "type" && chosen === null) inputRef.current?.focus(); }, [q, chosen]);

  const answer = (given) => {
    if (chosen !== null || !entry) return;
    const v = q.kind === "type" ? checkTyped(given, q.answer, q.accept) : { ok: given === q.answer, hint: null };
    setChosen(given); setVerdict(v);
    setStreak((s) => (v.ok ? s + 1 : 0));
    if (!entry.again) {
      setResults((r) => [...r, { item: entry.item, cat: entry.cat, ok: v.ok }]);
      if (!v.ok) setQueue((list) => [...list, { ...entry, again: true, question: entry.rebuild ? entry.rebuild() : q }]);
    }
    write(entry.cat.id, entry.item, (prev) => applyAnswer(prev, v.ok));
    recordAnswer(1);
  };

  const advance = () => {
    if (chosen === null) return;
    if (idx + 1 >= queue.length) { setDone(true); return; }
    setIdx(idx + 1); setChosen(null); setVerdict(null); setTyped("");
  };

  useKeys((e) => {
    if (done) { if (e.key === "Enter") { onRestart(); return true; } return false; }
    if (!q) return false;
    if (chosen !== null) {
      if (["Enter", "ArrowRight", " "].includes(e.key)) { advance(); return true; }
      return false;
    }
    const n = parseInt(e.key, 10);
    if (q.options && n >= 1 && n <= q.options.length) { answer(q.options[n - 1]); return true; }
    return false;
  });

  if (done) {
    const missed = results.filter((r) => !r.ok);
    return (
      <div>{controls}
        <div style={{ marginTop: 14 }}>
          <Summary score={results.length - missed.length} total={results.length}
            missed={missed.map(({ item, cat }) => ({ key: item.w, main: item.w, sub: item.e, speak: cat.german(item) }))}>
            <Button kind="primary" block onClick={onRestart}>Next round</Button>
            {missed.length > 0 && (
              <Button block onClick={() => onPractise(missed.map((m) => m.item))}>
                Practise the {missed.length === 1 ? "missed word" : `${missed.length} missed words`}
              </Button>
            )}
          </Summary>
        </div>
      </div>
    );
  }

  if (!entry) return <div>{controls}<div style={{ marginTop: 14 }}>{empty || <Empty title="No words match">Choose another topic or level.</Empty>}</div></div>;

  const { item, cat } = entry;
  const p = progress[keyOf(cat.id, item)];
  const answered = chosen !== null;
  const oneCol = q.options && (q.options.some((o) => String(o).length > 18) || q.options.length !== 4);
  const stripe = cat.id === "nouns" && (answered || !q.hideAudio) && q.kind !== "listen" ? genderStripe(item, isPluralOnly(item)) : undefined;

  return (
    <div>
      {controls}
      <RoundBar done={idx} total={queue.length} streak={streak} />

      <div className="card" style={{ "--stripe": stripe }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, minHeight: 40 }}>
          <span className="note">{q.sub}</span>
          {(answered || (!q.hideAudio && q.kind !== "listen")) && <SpeakBtn text={cat.german(item)} />}
        </div>
        {q.kind === "listen" && !answered ? (
          <Button block onClick={() => speak(cat.german(item))} style={{ marginTop: 8, minHeight: 72 }}><Icon name="sound" size={26} />Play the word</Button>
        ) : (
          <p lang={q.kind === "listen" ? "de" : q.promptLang || "de"} className={q.promptLang === "en" && q.kind !== "listen" ? "card-word" : "de card-word"}
            style={{ marginTop: 6, ...(q.promptLang === "en" && q.kind !== "listen" ? { fontSize: 26, fontWeight: 700 } : {}) }}>
            {q.kind === "listen" ? item.w : q.prompt}
          </p>
        )}
      </div>

      {q.kind === "type" ? (!answered && (
        <form onSubmit={(e) => { e.preventDefault(); if (typed.trim()) answer(typed); }} style={{ marginTop: 12, display: "grid", gap: 8 }}>
          <input ref={inputRef} className="field" value={typed} onChange={(e) => setTyped(e.target.value)} lang="de"
            autoCapitalize="off" autoCorrect="off" autoComplete="off" spellCheck={false} aria-label="Your answer" style={{ minHeight: 50, fontSize: 18 }} />
          <div className="row" style={{ flexWrap: "nowrap" }}>
            {["ä", "ö", "ü", "ß"].map((c) => (
              <Button key={c} small aria-label={`Insert ${c}`} style={{ minWidth: 44, minHeight: 44, fontSize: 17 }}
                onClick={() => { setTyped((t) => t + c); inputRef.current?.focus(); }}>{c}</Button>
            ))}
            <Button type="submit" kind="primary" disabled={!typed.trim()} style={{ flex: 1 }}>Check</Button>
          </div>
          <Button kind="text" onClick={() => answer("")}>I don’t know</Button>
        </form>
      )) : (
        <div style={{ display: "grid", gridTemplateColumns: oneCol ? "1fr" : "1fr 1fr", gap: 8, marginTop: 12 }}>
          {q.options.map((opt, i) => (
            <Option key={opt} index={i} state={optionState(chosen, opt, q.answer)} onClick={() => answer(opt)}>{opt}</Option>
          ))}
        </div>
      )}

      {answered && (
        <Feedback stripe={stripe}>
            <div style={{ fontWeight: 700, color: verdict.ok ? COLORS.successText : COLORS.dangerText }}>
              {verdict.ok ? "Right" : verdict.hint || "Not quite"}
            </div>
            {(!verdict.ok || q.kind === "type") && (
              <div style={{ marginTop: 4, fontSize: 20 }} className="de" lang="de">{q.answer}</div>
            )}
            {typeof item.ex === "string" && <ExampleLine text={item.ex} style={{ marginTop: 10 }} />}
            {cat.detail(item)}
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginTop: 14 }}>
              <Stars p={p} />
              <Button kind="text" onClick={() => write(cat.id, item, toggleSkip)} aria-pressed={!!p?.skip}>
                {p?.skip ? "Mastered. Practise it again" : "Mark as mastered"}
              </Button>
            </div>
        </Feedback>
      )}
      {answered && <div className="grade"><Button kind="primary" onClick={advance}>{idx + 1 >= queue.length ? "Finish round" : "Continue"}</Button></div>}
      {q.options && <div className="dm-kbd-tip">1 to {q.options.length} answers, Enter continues</div>}
    </div>
  );
}
