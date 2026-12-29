// ── Quiz view: one word type at a time, in any of its modes ───
import { useState, useMemo, useCallback, useRef, useEffect } from "react";
import { lvlOf } from "../config/levels";
import { CATEGORIES, subcatsOf } from "../config/categories";
import { keyOf, isMastered } from "../engine/progress";
import { pickSession, splitPool, isWeak, SESSION_LEN } from "../engine/quiz";
import { QuizRunner } from "./QuizRunner";
import { Empty, Segmented } from "./ui";

export function QuizView({ cat, activeCat, setActiveCat, progress, write, levelFilter, db, recordAnswer }) {
  const [mode, setMode] = useState(cat.modes[0].id);
  const [topic, setTopic] = useState("All");
  const [focusWeak, setFocusWeak] = useState(false);
  const [queue, setQueue] = useState([]);
  const progressRef = useRef(progress);
  progressRef.current = progress;
  const modeDef = cat.modes.find((m) => m.id === mode) || cat.modes[0];

  const levelPool = useMemo(
    () => db[cat.key].filter((x) => levelFilter === "All" || lvlOf(x) === levelFilter),
    [cat, levelFilter, db]
  );
  const usable = useMemo(
    () => levelPool.filter((x) => (!modeDef.eligible || modeDef.eligible(x)) && (topic === "All" || cat.catOf(x) === topic)),
    [levelPool, modeDef, topic, cat]
  );
  const poolOf = useCallback((p) => usable.filter((x) => !isMastered(p[keyOf(cat.id, x)])), [usable, cat.id]);
  const pool = useMemo(() => poolOf(progress), [poolOf, progress]);
  const { due, fresh, resting } = useMemo(() => splitPool(pool, progress, cat.id), [pool, progress, cat.id]);
  const weakCount = useMemo(() => pool.filter((x) => isWeak(progress[keyOf(cat.id, x)])).length, [pool, progress, cat.id]);

  // Wrong answers come from every word of the level the mode can use, mastered
  // or not; from the topic while it has enough words.
  const optionPool = useMemo(() => (usable.length >= 8 ? usable
    : levelPool.filter((x) => !modeDef.eligible || modeDef.eligible(x))), [usable, levelPool, modeDef]);

  const ask = useCallback((items) => setQueue(items.map((item) => {
    const rebuild = () => modeDef.build(item, optionPool);
    return { item, cat, question: rebuild(), rebuild };
  })), [cat, modeDef, optionPool]);
  const start = useCallback(
    (weak = focusWeak) => ask(pickSession(poolOf(progressRef.current), progressRef.current, cat.id, weak)),
    [ask, poolOf, cat.id, focusWeak]
  );

  // A topic often does not exist at another level.
  const topics = useMemo(() => subcatsOf(cat, levelPool), [cat, levelPool]);
  useEffect(() => { if (topic !== "All" && !topics.includes(topic)) setTopic("All"); }, [topics, topic]);
  useEffect(() => { start(); /* eslint-disable-next-line */ }, [modeDef, topic, cat, levelFilter, focusWeak]);

  const controls = (
    <div>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", gap: 8, marginBottom: 8 }}>
        <select className="field" aria-label="Word type" value={activeCat} onChange={(e) => setActiveCat(Number(e.target.value))}>
          {CATEGORIES.map((c, i) => <option key={c.id} value={i}>{c.label}</option>)}
        </select>
        <select className="field" aria-label="Topic" value={topic} onChange={(e) => setTopic(e.target.value)}>
          <option value="All">All topics</option>
          {topics.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>
      <Segmented soft scroll label="Question type" value={modeDef.id} onChange={setMode} options={cat.modes.map((m) => ({ value: m.id, label: m.label }))} />
      <div className="row" style={{ marginTop: 10, justifyContent: "space-between", flexWrap: "nowrap" }}>
        <span className="note">{due.length} due, {fresh.length.toLocaleString()} new, most useful first{resting.length > 0 && `, ${resting.length} resting`}</span>
        {(weakCount > 0 || focusWeak) && (
          <button type="button" className="chip" aria-pressed={focusWeak} onClick={() => setFocusWeak(!focusWeak)}>Weak words ({weakCount})</button>
        )}
      </div>
    </div>
  );

  return (
    <QuizRunner queue={queue} progress={progress} write={write} recordAnswer={recordAnswer} controls={controls}
      onRestart={() => start()} onPractise={(items) => ask(items.slice(0, SESSION_LEN))}
      empty={usable.length > 0
        ? <Empty title="Everything here is mastered">Try another question type, topic or level.</Empty>
        : <Empty title="No words for this choice">Choose another topic or level.</Empty>} />
  );
}
