// ── Frame: header (title, today, sections) and the phone tab bar ─
import { COLORS } from "../config/theme";
import { SECTIONS } from "../config/views";
import { answeredToday, streakOf } from "../engine/activity";
import { Bar, Icon } from "./ui";

export function Header({ section, setSection, dueCount, activity, goal }) {
  const done = answeredToday(activity);
  const streak = streakOf(activity);
  return (
    <header className="app-header">
      <div className="app-header-in">
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <h1 className="app-title">Learn German</h1>
          <Bar value={goal ? (done / goal) * 100 : 0} label={`Today: ${done} of ${goal} cards`} />
          <span className="note" style={{ whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums", color: done >= goal ? COLORS.accent : COLORS.mute }}>
            {done >= goal ? `${done} today, goal met` : `${done} of ${goal} today`}
          </span>
          {streak > 1 && <span className="badge" title="Days in a row with practice">{streak} days</span>}
        </div>
        <nav className="dm-top-tabs" aria-label="Sections">
          {SECTIONS.map((s) => (
            <button key={s.id} type="button" onClick={() => setSection(s.id)} aria-current={section === s.id ? "page" : undefined}>
              <Icon name={s.icon} size={18} />{s.label}
              {s.id === "practice" && dueCount > 0 && <span className="badge" title={`${dueCount} words due for review`}>{dueCount}</span>}
            </button>
          ))}
        </nav>
      </div>
    </header>
  );
}

export function BottomNav({ section, setSection, dueCount }) {
  return (
    <nav className="dm-bottom-nav" aria-label="Sections">
      {SECTIONS.map((s) => {
        const badge = s.id === "practice" ? dueCount : 0;
        return (
          <button key={s.id} type="button" onClick={() => setSection(s.id)} aria-current={section === s.id ? "page" : undefined}
            aria-label={badge ? `${s.label}, ${badge} words due` : s.label}>
            <Icon name={s.icon} size={22} />{s.label}
            {badge > 0 && <span className="badge" aria-hidden="true">{badge > 99 ? "99+" : badge}</span>}
          </button>
        );
      })}
    </nav>
  );
}
