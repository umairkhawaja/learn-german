// ── One flashcard: front, back, and the two grading buttons ───
// Shared by Cards and Chunks. `word` is the German side as it should render,
// `german` the text to speak.
import { Button, ExampleLine, MasterBtn, SpeakBtn, Stars, genderStripe } from "./ui";
import { isPluralOnly } from "../engine/nounForms";

export function Flashcard({ item, word, german, flipped, revealed, isNoun, progress, meta, onReveal, onGrade, onMaster, children }) {
  const Word = <p lang="de" className="de card-word">{word}</p>;
  const Meaning = <p className="card-word" style={{ fontSize: 24, fontWeight: 700 }}>{item.e}</p>;
  // With the English side first, the stripe would give the article away.
  const stripe = isNoun && (!flipped || revealed) ? genderStripe(item, isPluralOnly(item)) : undefined;

  return (
    <>
      <div className="card card-flash" style={{ "--stripe": stripe, cursor: revealed ? "default" : "pointer" }} onClick={() => !revealed && onReveal()}>
        <div className="card-meta">{meta}</div>
        <div className="card-face">
          {flipped ? Meaning : Word}
          {!flipped && <SpeakBtn text={german} />}
        </div>
        {revealed && (
          <div className="dm-reveal card-back" style={{ marginTop: 0 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
              {flipped ? Word : <p style={{ fontSize: 20, fontWeight: 600, margin: 0, minWidth: 0, overflowWrap: "anywhere" }}>{item.e}</p>}
              {flipped && <SpeakBtn text={german} />}
            </div>
            {typeof item.ex === "string" && <ExampleLine text={item.ex} style={{ marginTop: 12 }} />}
            {children}
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 16 }}>
              <Stars p={progress} />
              <MasterBtn isSkipped={!!progress?.skip} onToggle={onMaster} />
            </div>
          </div>
        )}
      </div>
      <div className="grade">
        {revealed ? <>
          <Button kind="quiet" onClick={() => onGrade(false)}>Again</Button>
          <Button kind="primary" onClick={() => onGrade(true)}>Knew it</Button>
        </> : <Button kind="primary" onClick={onReveal}>{flipped ? "Show German" : "Show meaning"}</Button>}
      </div>
      <div className="dm-kbd-tip">Space shows the answer, then 1 for again and 2 for knew it</div>
    </>
  );
}
