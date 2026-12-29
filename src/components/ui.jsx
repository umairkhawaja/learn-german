// ── Shared UI ─────────────────────────────────────────────────
// Every view is built from these, so a button, a progress bar or a finished
// round looks and behaves the same wherever it appears. Looks live in
// styles.css; colours in config/theme.js.
import { useEffect, useRef } from "react";
import { COLORS, MUTE, FAINT } from "../config/theme";
import { speak } from "../speak";

// ── Icons: one stroke set instead of a mix of emoji ───────────
const PATHS = {
  practice: "M4 7h11v13H4zM8 7V4h12v13h-5",
  words: "M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5 20 20",
  grammar: "M4 5h16v14H4zM4 10h16M10 10v9",
  notes: "M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h5",
  stats: "M5 20v-7M12 20V4M19 20v-11",
  sound: "M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11",
  check: "M5 12.5 10 17.5 19.5 7",
  cross: "M6 6l12 12M18 6 6 18",
  chevron: "M9 5l7 7-7 7",
  menu: "M4 7h16M4 12h16M4 17h16",
};
export function Icon({ name, size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "0 0 auto" }}>
      <path d={PATHS[name]} />
    </svg>
  );
}

// The practice views bind bare number and letter keys on `window`. Without
// this guard, typing "1" into a search box answers the question behind it.
export function isTypingTarget(el) {
  if (!el) return false;
  return ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName) || el.isContentEditable === true;
}

// Window-level shortcuts for a practice view. `handler(e)` returns true when it
// used the key. A held key fires once: auto-repeat used to run through cards.
export function useKeys(handler, { inFields = false } = {}) {
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => {
    const onKey = (e) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      if (!inFields && isTypingTarget(e.target)) return;
      if (ref.current(e)) e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [inFields]);
}

// ── Controls ──────────────────────────────────────────────────
export function Button({ kind = "quiet", block, small, className = "", ...rest }) {
  return <button type="button" className={`btn btn-${kind}${block ? " btn-block" : ""}${small ? " btn-small" : ""} ${className}`} {...rest} />;
}

export function Segmented({ label, options, value, onChange, soft, scroll, style }) {
  return (
    <div role="group" aria-label={label} className={`seg${soft ? " seg-soft" : ""}${scroll ? " seg-scroll" : ""}`} style={style}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={value === o.value} title={o.title} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export const Panel = ({ children, className = "", ...rest }) => <div className={`panel ${className}`} {...rest}>{children}</div>;

export function Bar({ value, seen, label }) {
  const pct = (v) => `${Math.max(0, Math.min(100, v || 0))}%`;
  return (
    <div className="bar" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value || 0)}>
      {seen != null && <i className="soft" style={{ width: pct(seen) }} />}
      <i style={{ width: pct(value) }} />
    </div>
  );
}

// ── Practice round ────────────────────────────────────────────
export function RoundBar({ done, total, streak = 0 }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, margin: "14px 0 12px" }}>
      <Bar value={total ? (done / total) * 100 : 0} label="Round progress" />
      <span className="note" style={{ fontVariantNumeric: "tabular-nums" }}>{Math.min(done + 1, total)} of {total}</span>
      {streak > 2 && <span className="note" style={{ color: COLORS.accent, fontWeight: 700 }}>{streak} in a row</span>}
    </div>
  );
}

// One multiple-choice answer. `state`: null | "good" | "bad" | "off".
export function Option({ index, state, lang, children, onClick }) {
  return (
    <button type="button" className={`opt ${state === "good" || state === "bad" ? state : ""}`} disabled={state != null} onClick={onClick}>
      <span style={{ minWidth: 0 }}><kbd>{index + 1}</kbd><span lang={lang}>{children}</span></span>
      {state === "good" && <Icon name="check" />}
      {state === "bad" && <Icon name="cross" />}
    </button>
  );
}
export const optionState = (chosen, opt, answer) =>
  chosen === null ? null : opt === answer ? "good" : opt === chosen ? "bad" : "off";

// What appears once a question is answered. Scrolls just far enough that the
// verdict and the explanation clear the Continue button on a small phone,
// while the question and your choice stay in sight.
export function Feedback({ stripe, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const r = ref.current?.getBoundingClientRect();
    const hidden = r ? Math.min(r.bottom, r.top + 170) - (window.innerHeight - 140) : 0;
    if (hidden > 0) window.scrollBy(0, hidden);
    return () => window.scrollTo(0, 0);
  }, []);
  return (
    <div ref={ref} className="dm-reveal card" role="status" aria-live="polite"
      style={{ "--stripe": stripe, marginTop: 12, paddingTop: 18, paddingBottom: 18 }}>
      {children}
    </div>
  );
}

// The end of every round: score, what went wrong, what to do next.
// `missed`: [{ key, main, sub, speak }].
export function Summary({ score, total, missed = [], children, note }) {
  return (
    <div className="dm-reveal">
      <Panel style={{ textAlign: "center", padding: "26px 18px" }}>
        <div className="de" style={{ fontSize: 46, lineHeight: 1, color: COLORS.txtStrong }}>{score} of {total}</div>
        <div className="note" style={{ marginTop: 8 }}>
          {total === 0 ? "Round finished." : score === total ? "Everything right." : "right on the first try"}
        </div>
        {note && <div className="note">{note}</div>}
      </Panel>
      {missed.length > 0 && (
        <Panel style={{ marginTop: 12 }}>
          <h2 className="h" style={{ marginBottom: 6 }}>To look at again</h2>
          {missed.map((m, i) => (
            <div key={m.key ?? i} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 0", borderTop: i ? `1px solid ${COLORS.border}` : "none" }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div lang="de" className="de" style={{ fontSize: 17, color: COLORS.txtStrong }}>{m.main}</div>
                <div className="note">{m.sub}</div>
              </div>
              {m.speak && <SpeakBtn text={m.speak} />}
            </div>
          ))}
        </Panel>
      )}
      <div style={{ display: "grid", gap: 8, marginTop: 12 }}>{children}</div>
    </div>
  );
}

export function Empty({ title, children, action }) {
  return (
    <Panel style={{ textAlign: "center", padding: "28px 20px" }}>
      <h2 className="h" style={{ fontSize: 18 }}>{title}</h2>
      {children && <p className="note" style={{ margin: "8px auto 0", maxWidth: 420 }}>{children}</p>}
      {action && <div style={{ marginTop: 16 }}>{action}</div>}
    </Panel>
  );
}

export function Loading({ error, onRetry }) {
  return error
    ? <Empty title="This list didn’t load" action={<Button kind="primary" onClick={onRetry}>Try again</Button>}>Check your connection. After it has loaded once it works offline.</Empty>
    : <div className="note" style={{ textAlign: "center", padding: 40 }}>Loading…</div>;
}

// ── Mastery ───────────────────────────────────────────────────
export function MasterBtn({ isSkipped, onToggle }) {
  const label = isSkipped ? "Marked as mastered. Press to practise it again" : "Mark as mastered and stop practising it";
  return (
    <button type="button" className="icon-btn" title={label} aria-label={label} aria-pressed={isSkipped}
      onClick={(e) => { e.stopPropagation(); onToggle(); }}>
      <Icon name="check" size={18} />
    </button>
  );
}
export function Stars({ p }) {
  const n = p?.mastery || 0;
  const label = !p?.total ? "New word" : `${Math.min(n, 4)} of 4 stars`;
  return (
    <span role="img" aria-label={label} title={label} style={{ display: "inline-flex", gap: 3 }}>
      {[0, 1, 2, 3].map((i) => (
        <i key={i} style={{ width: 14, height: 5, borderRadius: 3, background: i < n ? COLORS.accent : COLORS.borderSoft }} />
      ))}
    </span>
  );
}

// ── Audio ─────────────────────────────────────────────────────
export function SpeakBtn({ text }) {
  return (
    <button type="button" className="icon-btn" title="Listen" aria-label={`Listen: ${text}`}
      onClick={(e) => { e.stopPropagation(); speak(text); }}>
      <Icon name="sound" />
    </button>
  );
}

// ── Bilingual example ─────────────────────────────────────────
// Stored as "German sentence — English translation"; " — " is reserved as the
// separator, so split on the first one only.
export function splitExample(text) {
  const idx = String(text).indexOf(" — ");
  return idx >= 0 ? { de: text.slice(0, idx), en: text.slice(idx + 3) } : { de: text, en: null };
}
export function ExampleLine({ text, style }) {
  if (!text) return null;
  const { de, en } = splitExample(text);
  return (
    <div style={{ fontSize: 15, lineHeight: 1.45, ...style }}>
      <div lang="de" style={{ color: COLORS.txt }}>{de}</div>
      {en && <div style={{ color: MUTE, fontSize: 13.5, marginTop: 2 }}>{en}</div>}
    </div>
  );
}

// An English note about the word: when to use it, the trap it sets.
export function UsageNote({ text, style }) {
  if (!text) return null;
  return (
    <div style={{ marginTop: 10, fontSize: 13.5, color: MUTE, background: COLORS.surfaceAlt, borderRadius: 8, padding: "9px 12px", lineHeight: 1.5, ...style }}>
      {text}
    </div>
  );
}

// ── Gender ────────────────────────────────────────────────────
const ART_COLOR = { der: COLORS.derText, die: COLORS.dieText, das: COLORS.dasText };
const STRIPE = { der: COLORS.der, die: COLORS.die, das: COLORS.das };
export const genderStripe = (it, pluralOnly) => (pluralOnly ? COLORS.plural : STRIPE[it?.a]);
export function Headword({ text, pluralOnly = false }) {
  const m = /^(der|die|das)\s+(.*)$/i.exec(String(text));
  if (!m) return text;
  return <><span style={{ color: pluralOnly ? COLORS.plural : ART_COLOR[m[1].toLowerCase()] }}>{m[1]}</span> {m[2]}</>;
}

export function Tag({ children, color = MUTE, bg = COLORS.surfaceAlt, title }) {
  return <span title={title} style={{ background: bg, borderRadius: 6, padding: "3px 8px", fontSize: 12, color, fontWeight: 600 }}>{children}</span>;
}
export const LevelTag = ({ children }) => <span style={{ fontSize: 12, fontWeight: 700, color: FAINT }}>{children}</span>;
