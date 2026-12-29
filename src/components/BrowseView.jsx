// ── Words: the whole bank, searchable and filterable ──────────
import { useState, useMemo, useEffect, useDeferredValue } from "react";
import { COLORS } from "../config/theme";
import { lvlOf } from "../config/levels";
import { subcatsOf } from "../config/categories";
import { keyOf, isMastered, isDue, isStarted, toggleSkip } from "../engine/progress";
import { isWeak, mostUsefulFirst } from "../engine/quiz";
import { CategorySwitcher } from "./LevelSwitcher";
import { Button, Empty, ExampleLine, Headword, LevelTag, MasterBtn, SpeakBtn, Stars, Tag, genderStripe } from "./ui";
import { isPluralOnly } from "../engine/nounForms";

// Matches are counted in full but mounted a page at a time.
const PAGE = 60;
const STATUS = [
  { id: "all", label: "Any status" },
  { id: "core", label: "Exam words", match: (p, it) => !!it.core },
  { id: "new", label: "Not started", match: (p) => !isStarted(p) && !isMastered(p) },
  { id: "learning", label: "Learning", match: (p) => isStarted(p) && !isMastered(p) },
  { id: "weak", label: "Weak", match: isWeak },
  { id: "mastered", label: "Mastered", match: isMastered },
];

const SORTS = [{ id: "useful", label: "Most useful first" }, { id: "az", label: "A to Z" }];
const usage = (fr) => (fr >= 5 ? "Very common" : fr >= 4 ? "Common" : "Less common");

// "strasse" and "straße", "kuche" and "Küche" find the same word.
const fold = (s) => s.toLowerCase().replace(/ß/g, "ss").normalize("NFD").replace(/[\u0300-\u036f]/g, "");

export function BrowseView({ cat, activeCat, setActiveCat, progress, write, levelFilter, db }) {
  const [search, setSearch] = useState("");
  const query = useDeferredValue(fold(search.trim()));
  const [topic, setTopic] = useState("All");
  const [status, setStatus] = useState("all");
  const [sort, setSort] = useState("useful");
  const [expanded, setExpanded] = useState(null);
  const [limit, setLimit] = useState(PAGE);

  const pool = useMemo(() => mostUsefulFirst(db[cat.key].filter((x) => levelFilter === "All" || lvlOf(x) === levelFilter))
    .map((it) => ({ it, hay: fold([it.w, it.f, it.p, it.p2, it.e, it.n].filter(Boolean).join(" ")), head: fold(it.w.replace(/^(der|die|das|sich) /, "")) })),
  [cat, levelFilter, db]);
  const topics = useMemo(() => subcatsOf(cat, pool.map((x) => x.it)), [cat, pool]);
  useEffect(() => { if (topic !== "All" && !topics.includes(topic)) setTopic("All"); }, [topics, topic]);

  const filtered = useMemo(() => {
    const match = STATUS.find((s) => s.id === status)?.match;
    const list = pool.filter(({ it, hay }) => (topic === "All" || cat.catOf(it) === topic)
      && (!match || match(progress[keyOf(cat.id, it)], it)) && (!query || hay.includes(query)));
    if (sort === "az") list.sort((a, b) => a.head.localeCompare(b.head, "de"));
    // Words that start with what you typed come before words that mention it.
    if (query) list.sort((a, b) => b.head.startsWith(query) - a.head.startsWith(query));
    return list.map((x) => x.it);
  }, [pool, query, topic, status, sort, cat, progress]);
  useEffect(() => { setLimit(PAGE); }, [query, topic, status, sort, cat, levelFilter]);

  return (
    <div>
      <CategorySwitcher activeCat={activeCat} setActiveCat={setActiveCat} />
      <input className="field" value={search} onChange={(e) => setSearch(e.target.value)} type="search"
        aria-label="Search German or English" placeholder="Search German or English" style={{ width: "100%", minHeight: 46 }} />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, margin: "8px 0 10px" }}>
        <select className="field" aria-label="Topic" value={topic} onChange={(e) => setTopic(e.target.value)}>
          <option value="All">All topics</option>
          {topics.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select className="field" aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
          {STATUS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
      </div>
      <div className="row" style={{ justifyContent: "space-between", flexWrap: "nowrap", marginBottom: 8 }}>
        <span className="note" role="status">{filtered.length.toLocaleString()} {filtered.length === 1 ? "word" : "words"}</span>
        <select className="field" aria-label="Order" value={sort} onChange={(e) => setSort(e.target.value)} style={{ width: "auto" }}>
          {SORTS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
      </div>

      <div style={{ borderRadius: 14, overflow: "hidden", border: filtered.length ? `1px solid ${COLORS.border}` : "none" }}>
        {filtered.slice(0, limit).map((it, i) => {
          const k = keyOf(cat.id, it);
          const p = progress[k];
          const mastered = isMastered(p);
          const open = expanded === k;
          const noun = cat.id === "nouns";
          return (
            <div key={k} style={{ background: COLORS.surface, borderTop: i ? `1px solid ${COLORS.border}` : "none", boxShadow: noun ? `inset 4px 0 0 ${genderStripe(it, isPluralOnly(it)) || "transparent"}` : undefined }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 10px 6px 0" }}>
                <button type="button" aria-expanded={open} onClick={() => setExpanded(open ? null : k)}
                  style={{ flex: 1, minWidth: 0, background: "none", border: 0, color: "inherit", textAlign: "left", cursor: "pointer", padding: "8px 0 8px 16px", overflowWrap: "anywhere" }}>
                  <span lang="de" className="de" style={{ fontSize: 19, color: COLORS.txtStrong, marginRight: 8 }}>
                    {noun ? <Headword text={it.w} pluralOnly={isPluralOnly(it)} /> : it.w}
                  </span>
                  {levelFilter === "All" && <LevelTag>{lvlOf(it)}</LevelTag>}
                  <span className="note" style={{ display: "block", marginTop: 1 }}>{it.e}</span>
                </button>
                {isStarted(p) && !mastered && <Stars p={p} />}
                <MasterBtn isSkipped={mastered} onToggle={() => write(cat.id, it, mastered && !p.skip
                  // Mastered by practice: "practise again" puts it back at 3★.
                  ? (q) => ({ ...q, mastery: 3, due: Date.now() }) : toggleSkip)} />
                <SpeakBtn text={cat.german(it)} />
              </div>
              {open && (
                <div className="dm-reveal" style={{ padding: "0 16px 16px" }}>
                  {typeof it.ex === "string" && <ExampleLine text={it.ex} />}
                  {cat.detail(it)}
                  <div className="row" style={{ marginTop: 12 }}>
                    {it.fr && <Tag title="How often Germans use this word in subtitles, news, books and on the web">{usage(it.fr)}</Tag>}
                    {it.dnl && <Tag title="Die neue Linie 1 (Klett): first book of the course that teaches this word">Linie 1 {it.dnl}</Tag>}
                    {it.core && <Tag title="Marked in the course as required vocabulary for the exam">Exam word</Tag>}
                    {isStarted(p) && <Tag>{p.correct} of {p.total} right</Tag>}
                    {isStarted(p) && !mastered && <Tag>{isDue(p) ? "Due now" : `Next review ${new Date(p.due).toLocaleDateString()}`}</Tag>}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
      {filtered.length > limit && <Button block style={{ marginTop: 10 }} onClick={() => setLimit((n) => n + PAGE * 4)}>Show more ({(filtered.length - limit).toLocaleString()} left)</Button>}
      {!filtered.length && <Empty title={search.trim() ? `No match for “${search.trim()}”` : "No words with this status"}>
        {search.trim() ? "Check the word type and level above, or search for the English word." : "Choose another status, topic or level."}</Empty>}
    </div>
  );
}
