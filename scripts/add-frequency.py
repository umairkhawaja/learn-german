"""Write how often each word is used (`fr`) into the word bank.

  pip install wordfreq
  python3 scripts/add-frequency.py

`fr` is a Zipf value: 6 = about once per 1,000 words, 5 = once per 10,000,
4 = once per 100,000, 3 = once per million. It comes from the `wordfreq` package
(subtitles, news, books, web, Wikipedia). All forms of a word count together:
Haus + Häuser + Hauses, gehen + geht + ging + gegangen, gut + gute + guten …
engine/quiz.js combines it with exam relevance and level (see `usefulness`).
Run it again after adding words; the validator reports entries without it.
"""
import json, math, re, pathlib
from wordfreq import word_frequency

DATA = pathlib.Path(__file__).resolve().parent.parent / "public/data"
ART = re.compile(r"^(der|die|das|sich)\s+")
# Forms that are far more common as another word. Counting them would put
# "meinen" (my) on the verb meinen, or "arm" on der Arm.
FOREIGN = {
    "verbs": {"meine", "meinen", "seid", "weiße", "weißen", "sind", "ist", "würde", "bin"},
}

def tokens(s):
    return re.findall(r"[a-zäöüß]+(?:-[a-zäöüß]+)*", s.lower())

def freq(w):
    return word_frequency(w, "de")

def forms(cat, it):
    w = ART.sub("", it["w"].strip())
    if cat == "nouns":
        out = {w, ART.sub("", it.get("p") or "")}
        if it.get("a") in ("der", "das"):
            out |= {w + "s", w + "es"}
        if (it.get("p") or "").endswith(("e", "er", "el")):
            out.add(ART.sub("", it["p"]) + "n")
        return out
    if cat == "verbs":
        out = {w, it.get("p2") or "", *(it.get("pr") or {}).values()}
        pt = it.get("pt")
        out |= set(pt.values()) if isinstance(pt, dict) else {pt or ""}
        return out - (FOREIGN["verbs"] if w != "sein" else set())
    if cat == "adj":
        stem = w[:-2] + "l" if w.endswith("el") else w
        return {w} | {stem + e for e in ("e", "er", "en", "es", "em")}
    return None

# The counts ignore capitals, so "waren" (were) also counts for die Ware, and
# "liebe" (dear, I love) for die Liebe. A form that another word type also
# uses is counted at a quarter.
def zipf(cat, it, shared=frozenset()):
    fs = forms(cat, it)
    if fs is not None:
        total = sum(freq(f.lower()) * (0.25 if f.lower() in shared else 1)
                    for f in fs if f and " " not in f and f not in ("–", "—", "-"))
        if total:
            return math.log10(total) + 9
    # Expressions and fixed phrases are as rare as their rarest word.
    first = re.sub(r"\([^)]*\)|…|\.\.\.", " ", it["w"].split(",")[0].split("/")[0])
    fr = [freq(t) for t in tokens(first)]
    return math.log10(max(min(fr), 1e-9)) + 9 if fr else 0

CATS = ("nouns", "verbs", "adj", "gram", "other", "phrases")
bank = {c: json.loads((DATA / f"{c}.json").read_text()) for c in CATS}
used = {c: {f.lower() for it in bank[c] for f in forms(c, it) if f} for c in ("nouns", "verbs", "adj")}
small = {t for c in ("gram", "other") for it in bank[c] for t in tokens(it["w"])}
SHARED = {
    "nouns": used["verbs"] | used["adj"] | small | {"bitte"},
    "verbs": {ART.sub("", it["w"]).lower() for it in bank["nouns"]} - {it["w"] for it in bank["verbs"]},
}

for cat in CATS:
    f = DATA / f"{cat}.json"
    items = bank[cat]
    for it in items:
        it["fr"] = max(1.0, round(zipf(cat, it, SHARED.get(cat, frozenset())), 1))
    f.write_text(json.dumps(items, ensure_ascii=False, indent=1) + "\n")
    low = [it["w"] for it in items if it["fr"] < 1.5]
    print(cat, len(items), "without a usable count:", len(low), low[:12])
