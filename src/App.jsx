/* ============================================================
   LEARN GERMAN: modular CEFR vocabulary trainer
   ------------------------------------------------------------
   HOW TO EXTEND (no engine changes needed):
   • Add words   → edit public/data/{nouns,verbs,adj,gram,phrases,other}.json,
                   then run `npm run data:check`.
   • Add a level → one row in src/config/levels.js.
   • Add a category → one descriptor in src/config/categories.jsx and a
                   public/data/<key>.json file.

   This file is composition only: it owns the progress map, the current view
   and the level filter. Logic lives in engine/, looks in styles.css and
   components/ui.jsx, colours in config/theme.js.
   ============================================================ */
import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { COLORS, FONT, FONT_DE } from "./config/theme";
import { CATEGORIES } from "./config/categories";
import { LEVEL_CODES } from "./config/levels";
import { PRACTICE, VIEW_IDS, sectionOf } from "./config/views";
import { loadDB } from "./data/db";
import { storage } from "./storage";
import { loadProgress, saveProgress, clearProgress, keyOf } from "./engine/progress";
import { reviewCounts } from "./engine/quiz";
import { loadActivity, saveActivity, addAnswers, loadGoal, saveGoal, DEFAULT_GOAL } from "./engine/activity";
import { useDriveSync } from "./engine/useDriveSync";
import { useCloudSync } from "./engine/useCloudSync";
import * as drive from "./driveSync";
import { Header, BottomNav } from "./components/Header";
import { LevelSwitcher } from "./components/LevelSwitcher";
import { Segmented, Loading } from "./components/ui";
import { CardsView } from "./components/CardsView";
import { QuizView } from "./components/QuizView";
import { ChunksView } from "./components/ChunksView";
import { DrillsView } from "./components/DrillsView";
import { BrowseView } from "./components/BrowseView";
import { CheatsheetView } from "./components/CheatsheetView";
import { StatsView } from "./components/StatsView";
import { NotesView } from "./NotesView";

// The storage keys keep their old "dm-" prefix: renaming them would orphan
// everyone's saved progress.
const PREFS_KEY = "dm-app-prefs-v1";
const CSS_VARS = {
  ...Object.fromEntries(Object.entries(COLORS).map(([k, v]) => [`--${k}`, v])),
  "--font-de": FONT_DE,
};

// The view is in the address (#/quiz), so the phone's back gesture moves
// between views instead of leaving the app, and a view can be linked.
const viewFromHash = () => {
  const id = window.location.hash.replace(/^#\//, "");
  return VIEW_IDS.includes(id) ? id : "cards";
};
function useView() {
  const [view, set] = useState(viewFromHash);
  useEffect(() => {
    const on = () => { set(viewFromHash()); window.scrollTo(0, 0); };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return [view, useCallback((id) => { window.location.hash = `/${id}`; }, [])];
}

export default function LearnGerman() {
  const [db, setDb] = useState(null);
  const [dbError, setDbError] = useState(null);
  const [view, setView] = useView();
  const [lastPractice, setLastPractice] = useState("cards");
  const [activeCat, setActiveCat] = useState(0);
  const [levelFilter, setLevelState] = useState("All");
  const [prefsLoaded, setPrefsLoaded] = useState(false);

  // ── Progress: one map, one way to write it ──
  // The ref is the current truth; state follows for rendering. Writing through
  // the ref means two answers in the same tick, or an answer during a sync,
  // cannot overwrite each other.
  const [progress, setProgressState] = useState({});
  const [progressLoaded, setProgressLoaded] = useState(false);
  const progressRef = useRef(progress);
  const replaceProgress = useCallback((next) => {
    progressRef.current = next;
    setProgressState(next);
    return saveProgress(next);
  }, []);
  const write = useCallback((catId, item, updater) => {
    const k = keyOf(catId, item);
    replaceProgress({ ...progressRef.current, [k]: updater(progressRef.current[k]) });
  }, [replaceProgress]);

  const [activity, setActivity] = useState({ days: {} });
  const activityRef = useRef(activity);
  const [goal, setGoal] = useState(DEFAULT_GOAL);
  const recordAnswer = useCallback((n = 1) => {
    activityRef.current = addAnswers(activityRef.current, n);
    setActivity(activityRef.current);
    saveActivity(activityRef.current);
  }, []);
  const changeGoal = useCallback((g) => { setGoal(g); saveGoal(g); }, []);

  const fetchDB = useCallback(() => {
    setDbError(null);
    loadDB().then(setDb).catch((e) => setDbError(e.message || String(e)));
  }, []);
  useEffect(() => { fetchDB(); }, [fetchDB]);
  useEffect(() => {
    loadProgress().then((p) => { progressRef.current = p; setProgressState(p); setProgressLoaded(true); });
    loadActivity().then((a) => { activityRef.current = a; setActivity(a); });
    loadGoal().then(setGoal);
    storage.get(PREFS_KEY).then((r) => {
      const level = r && JSON.parse(r.value).level;
      if (level === "All" || LEVEL_CODES.includes(level)) setLevelState(level);
    }).catch(() => { }).finally(() => setPrefsLoaded(true));
    try { window.speechSynthesis.getVoices(); } catch { }
  }, []);
  const setLevelFilter = useCallback((level) => {
    setLevelState(level);
    storage.set(PREFS_KEY, JSON.stringify({ level })).catch(() => { });
  }, []);
  useEffect(() => { if (sectionOf(view) === "practice") setLastPractice(view); }, [view]);

  const cloud = useCloudSync(progressRef, replaceProgress, progressLoaded);
  const driveSync = useDriveSync(progressRef, replaceProgress, progressLoaded);

  // Clears this device and the synced copies; otherwise the next launch would
  // merge the old progress straight back in.
  const resetAll = useCallback(async () => {
    await cloud.clearCloud();
    if (driveSync.driveStatus.connected) await drive.pushProgress({}, { interactive: false });
    await clearProgress();
    progressRef.current = {};
    setProgressState({});
  }, [cloud.clearCloud, driveSync.driveStatus.connected]);

  const { due } = useMemo(
    () => (db ? reviewCounts(db, CATEGORIES, progress, levelFilter) : { due: 0 }),
    [db, progress, levelFilter]
  );

  const section = sectionOf(view);
  const cat = CATEGORIES[activeCat];
  const shared = { progress, write, recordAnswer, levelFilter };
  const goSection = (id) => setView(id === "practice" ? lastPractice : id);
  const ready = db && progressLoaded && prefsLoaded;

  return (
    <div style={{ ...CSS_VARS, minHeight: "100vh", background: COLORS.bg, color: COLORS.txt, fontFamily: FONT }}>
      <Header section={section} setSection={goSection} dueCount={due} activity={activity} goal={goal} />

      {view === "grammar" ? <CheatsheetView /> : (
        <main className="app-main" style={view === "notes" ? { maxWidth: 1080 } : undefined}>
          {section === "practice" && (
            <Segmented label="Practice mode" options={PRACTICE} value={view} onChange={setView} style={{ marginBottom: 8 }} />
          )}
          {["practice", "words", "stats"].includes(section) && db && (
            <LevelSwitcher db={db} levelFilter={levelFilter} setLevelFilter={setLevelFilter} />
          )}

          {view === "notes" ? <NotesView />
            : !ready ? <Loading error={dbError} onRetry={fetchDB} />
            : view === "cards" ? <CardsView db={db} {...shared} />
            : view === "quiz" ? <QuizView key={cat.id} cat={cat} activeCat={activeCat} setActiveCat={setActiveCat} db={db} {...shared} />
            : view === "chunks" ? <ChunksView {...shared} setLevelFilter={setLevelFilter} />
            : view === "drills" ? <DrillsView db={db} {...shared} />
            : view === "words" ? <BrowseView key={cat.id} cat={cat} activeCat={activeCat} setActiveCat={setActiveCat} db={db} {...shared} />
            : <StatsView db={db} progress={progress} levelFilter={levelFilter} replaceProgress={replaceProgress}
                activity={activity} goal={goal} setGoal={changeGoal} dueCount={due}
                cloud={cloud} driveSync={driveSync} resetAll={resetAll} />}
        </main>
      )}

      <BottomNav section={section} setSection={goSection} dueCount={due} />
    </div>
  );
}
