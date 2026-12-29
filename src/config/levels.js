// ── Level registry (the level-extension core) ─────────────────
// To add a CEFR level: add ONE row here and tag data entries with
// `lvl:"B1"`. The level switcher, counts, filters and stats pick it
// up automatically. Levels with no data stay hidden.
export const LEVELS = [
  { code: "A1", label: "Beginner" },
  { code: "A2", label: "Elementary" },
  { code: "B1", label: "Intermediate" },
  { code: "B2", label: "Upper intermediate" },
  { code: "C1", label: "Advanced" },
];

export const LEVEL_CODES = LEVELS.map((l) => l.code);

// lvl = current field; lv = legacy field; null/absent → A1.
export const lvlOf = (item) => item.lvl || item.lv || "A1";

export const levelMeta = (code) => LEVELS.find((l) => l.code === code) || { code, label: code };

// Which levels have at least one entry in the given pool, in registry order.
export function levelsPresent(pool) {
  return LEVEL_CODES.filter((code) => pool.some((x) => lvlOf(x) === code));
}
