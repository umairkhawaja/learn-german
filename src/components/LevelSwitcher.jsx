// ── Level and word-type switches, shared by every view ────────
import { useMemo } from "react";
import { levelMeta, levelsPresent } from "../config/levels";
import { CATEGORIES } from "../config/categories";
import { Segmented } from "./ui";

export function LevelSwitcher({ db, levelFilter, setLevelFilter }) {
  const options = useMemo(() => [
    ...levelsPresent(CATEGORIES.flatMap((c) => db[c.key])).map((code) => ({ value: code, label: code, title: levelMeta(code).label })),
    { value: "All", label: "All" },
  ], [db]);
  return <Segmented soft label="Level" options={options} value={levelFilter} onChange={setLevelFilter} style={{ marginBottom: 14 }} />;
}

export function CategorySwitcher({ activeCat, setActiveCat }) {
  return (
    <Segmented soft scroll label="Word type" value={activeCat} onChange={setActiveCat} style={{ marginBottom: 10 }}
      options={CATEGORIES.map((c, i) => ({ value: i, label: c.label }))} />
  );
}
