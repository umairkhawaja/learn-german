// ── Category registry (the word-type extension core) ──────────
// To add a category: push ONE descriptor here. Declare its data
// `key` (→ public/data/<key>.json), colour, catOf() for sub-grouping,
// german() for TTS, a detail renderer, and its quiz modes[]. The
// quiz/browse/stats engine is generic and needs no further edits.
// Each mode carries an eligible(it) guard: items lacking the quizzed
// field (empty or "–") are excluded from that mode's pool, so the
// engine never builds a question whose answer isn't in the options.
//
// Schemas (compact keys, kept from the original data):
//   noun {w,a,e,c,p,ex,n}   verb {w,e,t,p2,hs,pr,pt,pk}
//   adj  {w,e,c,cmp,sup,opp,ex}   gram {w,e,wt,st,ce,ex,mh}
import { COLORS } from "./theme";
import { mcq, distractors, hasField, sameMeaning } from "../engine/quiz";
import { isPluralOnly, pluralFormOf } from "../engine/nounForms";
import { pluralDistractors, participleDistractors, presentDistractors, gradeDistractors } from "../engine/formDistractors";
import {
  NounDetail, VerbTable, AdjDetail, GramDetail, PhraseDetail, OtherDetail,
} from "../components/detail";

// `hideAudio`: hearing the word would give the answer away, so the speaker
// button only appears once the question is answered.
const spoiler = (q) => ({ ...q, hideAudio: true });

// Hear it, pick the meaning.
const LISTEN = {
  id: "listen", label: "Listening", eligible: (it) => hasField(it.e),
  build: (it, p) => ({ ...mcq("", "Listen. What does it mean?", it.e, distractors(p, it.e, "e", 3, sameMeaning(it))), kind: "listen" }),
};
// Recall the German and type it. Any entry with the same meaning counts.
const typed = (sub, eligible = () => true) => ({
  id: "type", label: "Type it", eligible: (it) => hasField(it.e) && eligible(it),
  build: (it, p) => ({
    kind: "type", prompt: it.e, promptLang: "en", sub, answer: it.w, hideAudio: true,
    accept: [it.w, ...p.filter(sameMeaning(it)).map((x) => x.w)],
  }),
});

export const CATEGORIES = [
  {
    id: "nouns", label: "Nouns", color: COLORS.accent, key: "nouns",
    catOf: (x) => x.c,
    german: (x) => x.w,
    detail: (it) => <NounDetail it={it} />,
    modes: [
      { id: "translation", label: "Translation", eligible: (it) => hasField(it.e), build: (it, p) => mcq(it.w, "What does this mean?", it.e, distractors(p, it.e, "e", 3, sameMeaning(it))) },
      // A plural-only noun (die Eltern) has no gender to ask about.
      { id: "article", label: "Article", eligible: (it) => ["der", "die", "das"].includes(it.a) && !isPluralOnly(it), build: (it) => spoiler({ prompt: it.w.replace(/^(der|die|das)\s+/i, ""), sub: "der, die or das?", answer: it.a, options: ["der", "die", "das"] }) },
      // `p` doubles as a note ("(kein Plural)", "(immer Plural)"), which is
      // not a plural to quiz. The wrong options are wrong plurals of the same
      // noun (die Tischen, die Tischer), not other nouns' plurals.
      { id: "plural", label: "Plural", eligible: (it) => !!pluralFormOf(it), build: (it, p) => mcq(it.w, "What is the plural form?", it.p.trim(), distractors(p, it.p.trim(), (x) => pluralFormOf(x) && x.p.trim(), 3, null, pluralDistractors(it))) },
      { id: "german", label: "EN → DE", eligible: (it) => hasField(it.w), build: (it, p) => spoiler(mcq(it.e, "German noun (with article)?", it.w, distractors(p, it.w, "w", 3, sameMeaning(it)), "en")) },
      LISTEN,
      typed("Type the noun with its article", (it) => ["der", "die", "das"].includes(it.a)),
    ],
  },
  {
    id: "verbs", label: "Verbs", color: COLORS.accent, key: "verbs",
    catOf: (x) => ({ irr: "Irregular", mix: "Mixed", reg: "Regular" })[x.t] || x.t,
    german: (x) => x.w,
    detail: (it) => <VerbTable v={it} />,
    modes: [
      { id: "translation", label: "Translation", eligible: (it) => hasField(it.e), build: (it, p) => mcq(it.w, "What does this mean?", it.e, distractors(p, it.e, "e", 3, sameMeaning(it))) },
      { id: "partizip2", label: "Partizip II", eligible: (it) => hasField(it.p2), build: (it, p) => mcq(it.w, "What is the Partizip II?", it.p2, distractors(p, it.p2, "p2", 3, null, participleDistractors(it))) },
      { id: "haben_sein", label: "haben / sein", eligible: (it) => ["haben", "sein"].includes(it.hs), build: (it) => ({ prompt: it.w, sub: "Perfekt with haben or sein?", answer: it.hs, options: ["haben", "sein"] }) },
      { id: "present_er", label: "Präsens (er)", eligible: (it) => !!it.pr && hasField(it.pr.er), build: (it, p) => mcq(it.w, "er/sie/es form (Präsens)?", it.pr.er, distractors(p, it.pr.er, (x) => x.pr && x.pr.er, 3, null, presentDistractors(it))) },
      LISTEN,
      typed("Type the infinitive"),
    ],
  },
  {
    id: "adj", label: "Adjectives", color: COLORS.accent, key: "adj",
    catOf: (x) => x.c,
    german: (x) => x.w,
    detail: (it) => <AdjDetail it={it} />,
    modes: [
      { id: "translation", label: "Translation", eligible: (it) => hasField(it.e), build: (it, p) => mcq(it.w, "What does this mean?", it.e, distractors(p, it.e, "e", 3, sameMeaning(it))) },
      { id: "comparative", label: "Comparative", eligible: (it) => hasField(it.cmp), build: (it, p) => mcq(it.w, "Comparative form?", it.cmp, distractors(p, it.cmp, "cmp", 3, null, gradeDistractors(it, "cmp"))) },
      { id: "superlative", label: "Superlative", eligible: (it) => hasField(it.sup), build: (it, p) => mcq(it.w, "Superlative form?", it.sup, distractors(p, it.sup, "sup", 3, null, gradeDistractors(it, "sup"))) },
      { id: "opposite", label: "Opposite", eligible: (it) => hasField(it.opp), build: (it, p) => mcq(it.w, "What is the opposite?", it.opp, distractors(p, it.opp, "opp")) },
      LISTEN,
      typed("Type the German word"),
    ],
  },
  {
    id: "gram", label: "Grammar", color: COLORS.accent, key: "gram",
    catOf: (x) => x.wt,
    german: (x) => x.w.replace(/\s*\(.*?\)\s*/g, "").trim(),
    detail: (it) => <GramDetail it={it} />,
    modes: [
      { id: "translation", label: "Translation", eligible: (it) => hasField(it.e), build: (it, p) => mcq(it.w, "What does this mean?", it.e, distractors(p, it.e, "e", 3, sameMeaning(it))) },
      { id: "type", label: "Word Type", eligible: (it) => hasField(it.wt), build: (it, p) => mcq(it.w, "What type of word is this?", it.wt, distractors(p, it.wt, "wt")) },
      { id: "subtype", label: "Subtype", eligible: (it) => hasField(it.st), build: (it, p) => mcq(it.w, "Its grammatical subtype?", it.st, distractors(p, it.st, "st")) },
      { id: "case", label: "Case Effect", eligible: (it) => hasField(it.ce), build: (it, p) => mcq(it.w, "What does it do to case/word order?", it.ce, distractors(p, it.ce, "ce")) },
    ],
  },
  {
    id: "phrases", label: "Phrases", color: COLORS.accent, key: "phrases",
    catOf: (x) => x.c,
    german: (x) => x.w,
    detail: (it) => <PhraseDetail it={it} />,
    modes: [
      { id: "translation", label: "Translation", eligible: (it) => hasField(it.e), build: (it, p) => mcq(it.w, "What does this phrase mean?", it.e, distractors(p, it.e, "e", 3, sameMeaning(it))) },
      { id: "german", label: "EN → DE", eligible: (it) => hasField(it.w), build: (it, p) => spoiler(mcq(it.e, "Say this in German", it.w, distractors(p, it.w, "w", 3, sameMeaning(it)), "en")) },
      LISTEN,
    ],
  },
  {
    id: "other", label: "Other", color: COLORS.accent, key: "other",
    catOf: (x) => x.c,
    german: (x) => x.w,
    detail: (it) => <OtherDetail it={it} />,
    modes: [
      { id: "translation", label: "Translation", eligible: (it) => hasField(it.e), build: (it, p) => mcq(it.w, "What does this word mean?", it.e, distractors(p, it.e, "e", 3, sameMeaning(it))) },
      { id: "german", label: "EN → DE", eligible: (it) => hasField(it.w), build: (it, p) => spoiler(mcq(it.e, "Say this in German", it.w, distractors(p, it.w, "w", 3, sameMeaning(it)), "en")) },
    ],
  },
];

export const CATEGORY_KEYS = CATEGORIES.map((c) => c.key);

export function subcatsOf(cat, pool) {
  return [...new Set(pool.map(cat.catOf))].filter(Boolean).sort();
}
