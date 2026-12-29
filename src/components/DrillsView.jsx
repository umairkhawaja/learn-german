// ── Drills view: cases and word order ─────────────────────────
//   • Case endings: article + adjective + noun through every case, gender,
//     number and determiner. Every answer is computed by engine/kasus.
//   • Spot the case: name the case of a phrase in a real sentence from the
//     Universal Dependencies German PUD treebank.
//   • Word order: rebuild a sentence from its scrambled words.
// All three write into the shared progress map (kasus:*, kasusecht:*,
// satzbau:*), so they sync and back up with everything else.
import { useState } from "react";
import { KasusDrill } from "./KasusDrill";
import { KasusEcht } from "./KasusEcht";
import { SatzbauDrill } from "./SatzbauDrill";
import { Segmented } from "./ui";

const TABS = [
  { value: "kasus", label: "Case endings" },
  { value: "echt", label: "Spot the case" },
  { value: "satz", label: "Word order" },
];

// Remembered across tab switches (the view unmounts), not across reloads.
let lastTab = "kasus";

export function DrillsView({ db, ...shared }) {
  const [tab, setTabState] = useState(lastTab);
  const setTab = (t) => { lastTab = t; setTabState(t); };
  return (
    <div>
      <Segmented soft label="Drill" options={TABS} value={tab} onChange={setTab} style={{ marginBottom: 12 }} />
      {tab === "kasus" && <KasusDrill db={db} {...shared} />}
      {tab === "echt" && <KasusEcht {...shared} />}
      {tab === "satz" && <SatzbauDrill {...shared} />}
    </div>
  );
}
