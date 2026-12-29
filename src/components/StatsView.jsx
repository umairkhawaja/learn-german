// ── Progress view: practice days, mastery, backup, reset ──────
import { useState, useEffect } from "react";
import { COLORS } from "../config/theme";
import { lvlOf, levelsPresent } from "../config/levels";
import { CATEGORIES } from "../config/categories";
import { keyOf, isMastered, isStarted } from "../engine/progress";
import { Bar, Button, Panel, Segmented } from "./ui";
import { CHUNK_CAT_ID } from "./ChunksView";
import { BackupPanel } from "./BackupPanel";
import { loadJson } from "../data/db";
import { answeredToday, streakOf, recentDays, GOAL_CHOICES } from "../engine/activity";

function tally(entries, progress) {
  const t = { total: 0, seen: 0, mastered: 0, correct: 0, answered: 0 };
  for (const [catId, it] of entries) {
    const p = progress[keyOf(catId, it)];
    t.total++;
    if (isStarted(p)) { t.seen++; t.correct += p.correct; t.answered += p.total; }
    if (isMastered(p)) t.mastered++;
  }
  return t;
}
const pct = (a, b) => (b ? (a / b) * 100 : 0);

function PracticePanel({ activity, goal, setGoal, dueCount }) {
  const streak = streakOf(activity);
  const days = recentDays(activity, 14);
  const best = Math.max(goal, ...days.map((d) => d.count));
  const total = days.reduce((a, d) => a + d.count, 0);
  return (
    <Panel>
      <h2 className="h">Daily practice</h2>
      <p className="note" style={{ margin: "4px 0 0" }}>
        {answeredToday(activity)} cards today, {total.toLocaleString()} in the last 14 days.
        {streak > 1 ? ` ${streak} days in a row.` : ""}{dueCount > 0 ? ` ${dueCount.toLocaleString()} words are due for review.` : ""}
      </p>
      <div role="img" aria-label={`Cards per day over the last 14 days, ${total} in total`}
        style={{ position: "relative", display: "flex", alignItems: "flex-end", gap: 4, height: 72, marginTop: 14 }}>
        <span aria-hidden="true" style={{ position: "absolute", left: 0, right: 0, bottom: `${pct(goal, best)}%`, borderTop: `1px dashed ${COLORS.borderSoft}` }} />
        {days.map(({ key, count }) => (
          <div key={key} title={`${key}: ${count} cards`} style={{
            flex: 1, height: `${Math.max(count ? 6 : 3, pct(count, best))}%`, borderRadius: 3,
            background: !count ? COLORS.border : COLORS.accent, opacity: count && count < goal ? 0.5 : 1,
          }} />
        ))}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 4 }} className="note"><span>14 days ago</span><span>Today</span></div>
      <div className="row" style={{ marginTop: 14, justifyContent: "space-between" }}>
        <span className="note">Cards per day</span>
        <Segmented soft label="Cards per day" value={goal} onChange={setGoal} options={GOAL_CHOICES.map((g) => ({ value: g, label: g }))} />
      </div>
      <p className="note" style={{ margin: "10px 0 0" }}>Days are counted on this device. Word progress syncs.</p>
    </Panel>
  );
}

function MasteryRow({ label, t }) {
  return (
    <div style={{ padding: "10px 0" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, marginBottom: 6 }}>
        <span style={{ fontWeight: 600, color: COLORS.txtStrong }}>{label}</span>
        <span className="note" style={{ fontVariantNumeric: "tabular-nums" }}>
          {t.mastered.toLocaleString()} of {t.total.toLocaleString()}{t.answered > 0 && `, ${Math.round(pct(t.correct, t.answered))}% right`}
        </span>
      </div>
      <Bar value={pct(t.mastered, t.total)} seen={pct(Math.max(t.seen, t.mastered), t.total)} label={`${label}: ${t.mastered} of ${t.total} mastered`} />
    </div>
  );
}

export function StatsView({ db, progress, levelFilter, replaceProgress, activity, goal, setGoal, dueCount, cloud, driveSync, resetAll }) {
  const [chunks, setChunks] = useState([]);
  const [confirm, setConfirm] = useState(false);
  const [resetState, setResetState] = useState(null);
  useEffect(() => { loadJson("chunks").then(setChunks).catch(() => { }); }, []);

  const inLevel = (x) => levelFilter === "All" || lvlOf(x) === levelFilter;
  const entries = CATEGORIES.flatMap((c) => db[c.key].map((it) => [c.id, it]));
  const levels = levelsPresent(entries.map((e) => e[1]));
  const all = tally(entries.filter((e) => inLevel(e[1])), progress);
  const chunkEntries = chunks.filter(inLevel).map((it) => [CHUNK_CAT_ID, it]);

  const reset = async () => {
    setResetState("busy");
    try { await resetAll(); setConfirm(false); setResetState(null); }
    catch { setResetState("The synced copy could not be cleared, so nothing was erased. Check your connection and try again."); }
  };

  return (
    <div className="stack">
      <PracticePanel activity={activity} goal={goal} setGoal={setGoal} dueCount={dueCount} />
      <Panel>
        <h2 className="h">Mastered {levelFilter === "All" ? "words" : `${levelFilter} words`}</h2>
        <p className="note" style={{ margin: "4px 0 6px" }}>
          {all.mastered.toLocaleString()} mastered and {Math.max(0, all.seen - all.mastered).toLocaleString()} in progress out of {all.total.toLocaleString()}.
          A word is mastered after right answers on four separate days over about two weeks.
        </p>
        {levelFilter === "All" && levels.map((code) => <MasteryRow key={code} label={code} t={tally(entries.filter((e) => lvlOf(e[1]) === code), progress)} />)}
      </Panel>
      <Panel>
        <h2 className="h">By word type</h2>
        {CATEGORIES.map((c) => <MasteryRow key={c.id} label={c.label} t={tally(entries.filter((e) => e[0] === c.id && inLevel(e[1])), progress)} />)}
        {chunkEntries.length > 0 && <MasteryRow label="Chunks" t={tally(chunkEntries, progress)} />}
      </Panel>

      <BackupPanel progress={progress} replaceProgress={replaceProgress} cloud={cloud} driveSync={driveSync} />

      <div style={{ textAlign: "center" }}>
        {!confirm ? <Button kind="text" onClick={() => setConfirm(true)}>Reset all progress</Button> : (
          <Panel>
            <p style={{ margin: "0 0 12px" }}>Erase your progress on this device and in cloud sync? This cannot be undone, so export a backup first if you are unsure.</p>
            {resetState && resetState !== "busy" && <p style={{ color: COLORS.dangerText }}>{resetState}</p>}
            <div className="row" style={{ justifyContent: "center" }}>
              <Button onClick={() => setConfirm(false)}>Keep my progress</Button>
              <Button kind="danger" disabled={resetState === "busy"} onClick={reset}>Erase progress</Button>
            </div>
          </Panel>
        )}
      </div>
    </div>
  );
}
