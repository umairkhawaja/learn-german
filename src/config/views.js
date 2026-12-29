// ── Sections and practice modes ───────────────────────────────
// Five sections fit a phone's tab bar at a readable size. Everything you
// *practise* with lives under Practice, one switch apart.
export const SECTIONS = [
  { id: "practice", label: "Practice", icon: "practice" },
  { id: "words", label: "Words", icon: "words" },
  { id: "grammar", label: "Grammar", icon: "grammar" },
  { id: "notes", label: "Notes", icon: "notes" },
  { id: "stats", label: "Progress", icon: "stats" },
];
export const PRACTICE = [
  { value: "cards", label: "Cards", title: "Flashcards across all word types" },
  { value: "quiz", label: "Quiz", title: "Choose, listen or type, one word type at a time" },
  { value: "chunks", label: "Chunks", title: "Whole phrases" },
  { value: "drills", label: "Drills", title: "Cases and word order" },
];
const PRACTICE_IDS = PRACTICE.map((p) => p.value);
export const VIEW_IDS = [...PRACTICE_IDS, ...SECTIONS.slice(1).map((s) => s.id)];
export const sectionOf = (view) => (PRACTICE_IDS.includes(view) ? "practice" : view);
