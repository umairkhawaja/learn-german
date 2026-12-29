import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { applyAnswer, isMastered, isResting, isDue, mergeEntry, migrateKeys, needsRefresh } from "./progress";
import { pickChunk, pickMixedDeck, checkTyped, sameMeaning, usefulness, splitPool } from "./quiz";
import { CATEGORIES } from "../config/categories";

const DAY = 86400000, T = Date.UTC(2026, 0, 1);
const read = (k) => JSON.parse(readFileSync(new URL(`../../public/data/${k}.json`, import.meta.url)));
const db = Object.fromEntries(CATEGORIES.map((c) => [c.key, read(c.key)]));

describe("spacing", () => {
  it("does not master a word in one evening", () => {
    let p;
    for (let i = 0; i < 10; i++) p = applyAnswer(p, true, T + i * 1000);
    expect(p.mastery).toBe(1);
    expect(p.total).toBe(10);
    expect(isResting(p, T + 20000)).toBe(true);
  });
  it("masters it over 1, 3 and 7 days", () => {
    let p = applyAnswer(undefined, true, T), t = T;
    for (const d of [1, 3, 7]) p = applyAnswer(p, true, (t += d * DAY));
    expect(isMastered(p)).toBe(true);
    expect(needsRefresh(p, t + 15 * DAY)).toBe(false);
    expect(needsRefresh(p, t + 17 * DAY)).toBe(true);
  });
  it("makes a wrong answer due at once and re-earnable", () => {
    let p = applyAnswer({ mastery: 2, correct: 2, total: 2, due: T + DAY }, false, T);
    expect(p.mastery).toBe(1);
    expect(isDue(p, T)).toBe(true);
    p = applyAnswer(p, true, T + 1);
    expect(p.mastery).toBe(2);
  });
});

describe("batches", () => {
  const pool = [{ w: "a" }, { w: "b" }, { w: "c", core: 1 }, { w: "d" }];
  const rest = { mastery: 1, total: 1, correct: 1, due: T + DAY }, due = { ...rest, due: T - 1 };
  it("puts due first, then essential new words, and leaves resting words out", () => {
    expect(pickChunk(pool, { "x:a": rest, "x:d": due }, "x", 10, T).map((x) => x.w)).toEqual(["d", "c", "b"]);
  });
  it("falls back to resting words when nothing else is left", () => {
    expect(pickChunk([pool[0]], { "x:a": rest }, "x", 10, T).map((x) => x.w)).toEqual(["a"]);
  });
  it("deals a full mixed deck without duplicates or mastered words", () => {
    const w = db.nouns[0].w;
    const deck = pickMixedDeck(db, CATEGORIES, { [`nouns:${w}`]: { skip: true, mastery: 0, total: 0, correct: 0 } }, "All");
    expect(deck).toHaveLength(40);
    expect(new Set(deck.map((d) => d.cat.id + d.item.w)).size).toBe(40);
    expect(deck.some((d) => d.item.w === w)).toBe(false);
  });
  it("teaches the most used words first, in the quiz and in the cards", () => {
    const words = [{ w: "rare", fr: 2 }, { w: "daily", fr: 6 }, { w: "exam", fr: 5.6, core: 1 }];
    expect(splitPool(words, {}, "x", T).fresh.map((x) => x.w)).toEqual(["exam", "daily", "rare"]);
    for (const id of ["nouns", "verbs"]) {
      const cat = CATEGORIES.find((c) => c.id === id);
      const deck = pickMixedDeck(db, CATEGORIES, {}, "A1", { size: 20, catIds: [id] }).map((d) => d.item);
      const rest = db[cat.key].filter((x) => x.lvl === "A1" && !deck.includes(x));
      expect(Math.min(...deck.map(usefulness))).toBeGreaterThanOrEqual(Math.max(...rest.map(usefulness)));
    }
  });
  it("puts the most useful reviews first when more are due than fit", () => {
    const words = [{ w: "a", fr: 3 }, { w: "b", fr: 6 }, { w: "c", fr: 5 }];
    const p = Object.fromEntries(words.map((x) => [`x:${x.w}`, due]));
    expect(pickChunk(words, p, "x", 2, T).map((x) => x.w)).toEqual(["b", "c"]);
  });
});

describe("typed answers", () => {
  it("accepts umlaut spellings and ignores capitals", () => {
    expect(checkTyped("die kueche", "die Küche").ok).toBe(true);
    expect(checkTyped("gross", "groß").ok).toBe(true);
  });
  it("names the wrong article and a near miss", () => {
    expect(checkTyped("der Küche", "die Küche").hint).toMatch(/article/);
    expect(checkTyped("die Küchr", "die Küche").hint).toMatch(/One letter/);
  });
  it("treats overlapping glosses as the same meaning", () => {
    expect(sameMeaning({ e: "to decide" })({ e: "to decide / resolve" })).toBe(true);
    expect(sameMeaning({ e: "to decide" })({ e: "to discuss" })).toBe(false);
  });
});

describe("every quiz mode builds a fair question from the real word bank", () => {
  for (const cat of CATEGORIES) for (const mode of cat.modes)
    it(`${cat.id} / ${mode.id}`, () => {
      const pool = db[cat.key].filter(mode.eligible);
      expect(pool.length).toBeGreaterThan(5);
      for (const x of pool) {
        const q = mode.build(x, pool);
        expect(q.answer, x.w).toBeTruthy();
        if (q.kind === "type") { expect(checkTyped(x.w, q.answer, q.accept).ok, x.w).toBe(true); continue; }
        expect(q.options, x.w).toContain(q.answer);
        expect(new Set(q.options).size, x.w).toBe(q.options.length);
        expect(q.options.length, x.w).toBeGreaterThan(1);
      }
    }, 60000);
});

describe("sync merge", () => {
  it("keeps the side with more attempts, and the later mastered flag", () => {
    const m = mergeEntry({ mastery: 1, total: 5, correct: 3, skip: true, skipAt: 1 }, { mastery: 3, total: 4, correct: 4, skipAt: 2 });
    expect(m.total).toBe(5);
    expect(m.skip).toBeUndefined();
  });
  it("moves progress of folded feminine forms onto the masculine card", () => {
    const out = migrateKeys({ "nouns:die Lehrerin": { mastery: 2, total: 3, correct: 3 } });
    expect(out["nouns:der Lehrer"].mastery).toBe(2);
    expect(out["nouns:die Lehrerin"]).toBeUndefined();
  });
});
