// ── Chunks view: whole phrases, learned as units ──────────────
// Redemittel, Nomen-Verb-Verbindungen, verb + preposition patterns and idioms.
// Data: public/data/chunks.json, [{ w, e, ex, c, lvl }], A2 upwards; A1
// phrases live in the word categories. Progress uses the shared engine under
// the category id "chunks", so it syncs with everything else. Deliberately not
// in config/categories.jsx: chunks get cards, not the word quiz.
import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { keyOf, applyAnswer, isMastered, toggleSkip } from "../engine/progress";
import { shuffle, pickChunk, splitPool } from "../engine/quiz";
import { Button, Empty, LevelTag, Loading, RoundBar, SpeakBtn, Summary, splitExample, useKeys, UsageNote } from "./ui";
import { Flashcard } from "./Flashcard";
import { loadJson } from "../data/db";

export const CHUNK_CAT_ID = "chunks";

export function ChunksView({ progress, write, recordAnswer, levelFilter, setLevelFilter }) {
  const [all, setAll] = useState(null);
  const [error, setError] = useState(null);
  const [topic, setTopic] = useState("All");
  const [queue, setQueue] = useState([]);
  const [idx, setIdx] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const [results, setResults] = useState([]);
  const [done, setDone] = useState(false);
  const progressRef = useRef(progress);
  progressRef.current = progress;

  const load = useCallback(() => { setError(null); loadJson("chunks").then(setAll).catch((e) => setError(e.message)); }, []);
  useEffect(() => { load(); }, [load]);

  const inLevel = useMemo(() => (all || []).filter((x) => levelFilter === "All" || x.lvl === levelFilter), [all, levelFilter]);
  const topics = useMemo(() => [...new Set(inLevel.map((x) => x.c))].filter(Boolean).sort(), [inLevel]);
  useEffect(() => { if (all && topic !== "All" && !topics.includes(topic)) setTopic("All"); }, [all, topic, topics]);
  const scope = useMemo(() => inLevel.filter((x) => topic === "All" || x.c === topic), [inLevel, topic]);
  const poolOf = useCallback((p) => scope.filter((x) => !isMastered(p[keyOf(CHUNK_CAT_ID, x)])), [scope]);
  const pool = useMemo(() => poolOf(progress), [poolOf, progress]);
  const { due, fresh, resting } = useMemo(() => splitPool(pool, progress, CHUNK_CAT_ID), [pool, progress]);

  const start = useCallback(() => {
    setQueue(shuffle(pickChunk(poolOf(progressRef.current), progressRef.current, CHUNK_CAT_ID)));
    setIdx(0); setRevealed(false); setResults([]); setDone(false);
  }, [poolOf]);
  useEffect(() => { start(); }, [start]);

  const advance = (length) => { if (idx + 1 >= length) setDone(true); else { setIdx(idx + 1); setRevealed(false); } };
  const grade = (ok) => {
    const it = queue[idx];
    if (!it || !revealed) return;
    write(CHUNK_CAT_ID, it, (prev) => applyAnswer(prev, ok));
    recordAnswer(1);
    const seen = queue.slice(0, idx).filter((x) => x === it).length;
    if (!seen) setResults((r) => [...r, { it, ok }]);
    const next = !ok && seen < 3 ? [...queue, it] : queue;
    if (next !== queue) setQueue(next);
    advance(next.length);
  };

  useKeys((e) => {
    if (done) { if (e.key === "Enter") { start(); return true; } return false; }
    if (!queue.length) return false;
    if (!revealed) { if (e.key === " " || e.key === "Enter") { setRevealed(true); return true; } return false; }
    if (e.key === "1" || e.key === "2") { grade(e.key === "2"); return true; }
    return false;
  });

  if (!all) return <Loading error={error} onRetry={load} />;

  const controls = (
    <div>
      <div className="row">
        <select className="field" aria-label="Topic" value={topic} onChange={(e) => setTopic(e.target.value)} style={{ flex: "1 1 160px" }}>
          <option value="All">All topics</option>
          {topics.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <button type="button" className="chip" aria-pressed={flipped} onClick={() => setFlipped(!flipped)}>English first</button>
      </div>
      <div className="note" style={{ marginTop: 10 }}>
        {due.length} due, {fresh.length} new{resting.length > 0 && `, ${resting.length} resting`}, {scope.length - pool.length} of {scope.length} mastered
      </div>
    </div>
  );

  let body;
  if (!inLevel.length) {
    body = <Empty title="Chunks start at A2" action={<Button kind="primary" onClick={() => setLevelFilter("A2")}>Show A2 chunks</Button>}>
      Short {levelFilter} phrases are in the quiz, under Phrases.</Empty>;
  } else if (!pool.length) {
    body = <Empty title="All chunks here are mastered">Choose another level or topic.</Empty>;
  } else if (done || !queue.length) {
    body = (
      <Summary score={results.filter((r) => r.ok).length} total={results.length}
        missed={results.filter((r) => !r.ok).map(({ it }) => ({ key: it.w, main: it.w, sub: it.e, speak: it.w }))}>
        <Button kind="primary" block onClick={start}>Next round</Button>
      </Summary>
    );
  } else {
    const it = queue[idx];
    body = (
      <>
        <RoundBar done={idx} total={queue.length} />
        <Flashcard item={it} word={it.w} german={it.w} flipped={flipped} revealed={revealed} progress={progress[keyOf(CHUNK_CAT_ID, it)]}
          meta={<><span className="note">{it.c}</span><LevelTag>{it.lvl}</LevelTag></>}
          onReveal={() => setRevealed(true)} onGrade={grade}
          onMaster={() => { write(CHUNK_CAT_ID, it, toggleSkip); advance(queue.length); }}>
          <UsageNote text={it.n} />
          {it.ex && <div className="row" style={{ marginTop: 10 }}><SpeakBtn text={splitExample(it.ex).de} /><span className="note">Hear the example</span></div>}
        </Flashcard>
      </>
    );
  }
  return <div>{controls}<div style={{ marginTop: 14 }}>{body}</div></div>;
}
