// ── Shared pieces of the three drills (see DrillsView) ────────
export const ROUND = 10;

// Multi-select chip row. At least one chip always stays on: an empty selection
// would leave the drill with nothing to build.
export function ChipRow({ label, options, value, onChange, single }) {
  const toggle = (v) => {
    if (single) return onChange([v]);
    const has = value.includes(v);
    if (has && value.length === 1) return;
    onChange(has ? value.filter((x) => x !== v) : [...value, v]);
  };
  return (
    <div role="group" aria-label={label} style={{ marginBottom: 12 }}>
      <div className="note" style={{ marginBottom: 6 }}>{label}</div>
      <div className="row" style={{ gap: 6 }}>
        {options.map((o) => (
          <button key={o.value} type="button" className="chip" aria-pressed={value.includes(o.value)} onClick={() => toggle(o.value)}>{o.label}</button>
        ))}
      </div>
    </div>
  );
}

// Order for a round: unseen and weak items first, with some chance in it, so a
// round never walks the data file top-down.
export function weakFirst(items, progOf) {
  return items.map((it) => {
    const p = progOf(it);
    return { it, w: (6 - (p?.mastery || 0) + (p?.total ? 0 : 3)) * (0.5 + Math.random()) };
  }).sort((a, b) => b.w - a.w).map((x) => x.it);
}
